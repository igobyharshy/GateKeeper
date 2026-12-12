package com.igobyharshy.gatekeeper.timer

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.FrameLayout
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ComposeView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.igobyharshy.gatekeeper.block.OverlayOwner
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import java.time.LocalDate
import kotlin.math.roundToInt

/**
 * The floating timer (F-002): a small accessibility overlay (no "display over other apps"
 * permission, no notification) showing today's time in the app in front, the phone's total, or
 * what is left of the app's allowance. Main thread only.
 *
 * Cheap by design: it ticks once a second only while it is on screen, reads the usage totals at
 * most every 30 s (and adds the seconds since), and stops entirely while the screen is off.
 */
class FloatingTimer(private val service: AccessibilityService, private val store: Store) {

    private val main = Handler(Looper.getMainLooper())
    private val wm = service.getSystemService(WindowManager::class.java)
    private val usage = UsageTracker(service)
    private val density = service.resources.displayMetrics.density

    private var settings by mutableStateOf(TimerPrefs.load(service))
    private var pkg: String? = null
    private var hiddenUntil = 0L
    private var screenOn = true
    private var fullscreen = false

    // The usage totals at [baseAt] (elapsed realtime); the in-front app's seconds since are added.
    private var base: Map<String, Long> = emptyMap()
    private var baseAt = 0L
    private var baseFor: String? = null

    private var view: View? = null
    private var owner: OverlayOwner? = null
    private var lp: WindowManager.LayoutParams? = null
    private var text by mutableStateOf("")
    private var spoken by mutableStateOf("")
    private var menuOpen by mutableStateOf(false)
    private var ticking = false
    private var receiverOn = false

    private val tick = object : Runnable {
        override fun run() {
            if (!ticking) return
            evaluate()
            if (ticking) main.postDelayed(this, 1000)
        }
    }
    private val closeMenu = Runnable { menuOpen = false }

    private val screen = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            screenOn = intent.action != Intent.ACTION_SCREEN_OFF
            evaluate()
        }
    }

    fun start() {
        TimerPrefs.onChange = { settings = TimerPrefs.load(service); evaluate() }
        screenOn = service.getSystemService(PowerManager::class.java)?.isInteractive != false
        evaluate()
    }

    fun stop() {
        TimerPrefs.onChange = null
        stopTicking()
        remove()
        if (receiverOn) { runCatching { service.unregisterReceiver(screen) }; receiverOn = false }
    }

    /** The app in front changed (a window-state event). */
    fun onForeground(p: String) {
        // Keyboards and the notification shade don't change which app is in front.
        if (InApp.appOf(p) == null && p != service.packageName && !p.contains("launcher")) return
        if (p != pkg) { pkg = p; menuOpen = false; baseFor = null }
        evaluate()
    }

    // ---------------------------------------------------------------------------------------------

    private fun situation(now: Long): TimerLogic.Situation {
        val p = pkg
        val day = LocalDate.now().dayOfWeek.value
        return TimerLogic.Situation(
            pkg = p,
            hasLimit = p != null && TimerLogic.allowanceFor(store.current.profiles, p, day, now) != null,
            now = now,
            hiddenUntil = hiddenUntil,
            keyboardOpen = keyboardOpen(),
            fullscreen = fullscreen,
            locked = service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true,
            screenOn = screenOn,
            notAnApp = p == null || p.startsWith(service.packageName) || InApp.appOf(p) == null,
        )
    }

    private fun keyboardOpen(): Boolean =
        runCatching { service.windows.any { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD } }.getOrDefault(false)

    /**
     * Shows or hides the timer from what is true now. Run on every change and once a second while it
     * is up. Hidden by the keyboard or fullscreen video, the window stays (invisible, untouchable) so
     * it notices when they go; for every other reason it is removed and nothing ticks.
     */
    private fun evaluate() {
        // Screen on/off is only listened to while the timer is on.
        if (settings.enabled && !receiverOn) {
            service.registerReceiver(screen, IntentFilter().apply { addAction(Intent.ACTION_SCREEN_OFF); addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_USER_PRESENT) })
            receiverOn = true
        } else if (!settings.enabled && receiverOn) {
            runCatching { service.unregisterReceiver(screen) }; receiverOn = false
        }
        if (!settings.enabled) { stopTicking(); remove(); return }
        val sit = situation(System.currentTimeMillis())
        if (!TimerLogic.visible(settings, sit.copy(keyboardOpen = false, fullscreen = false))) { stopTicking(); remove(); return }
        add()
        val show = TimerLogic.visible(settings, sit)
        setShown(show)
        if (show) refresh()
        startTicking()
    }

    private fun startTicking() { if (!ticking) { ticking = true; main.postDelayed(tick, 1000) } }
    private fun stopTicking() { ticking = false; main.removeCallbacks(tick) }

    /** The number, from the last usage read plus the seconds since (re-read every 30 s). */
    private fun refresh() {
        val p = pkg ?: return
        val nowWall = System.currentTimeMillis()
        val now = SystemClock.elapsedRealtime()
        if (baseFor != p || now - baseAt > REFRESH_MS) { base = usage.freshToday(nowWall); baseAt = now; baseFor = p }
        val since = now - baseAt
        val appMs = (base[p] ?: 0L) + since
        val totalMs = base.values.sum() + since
        val allowance = TimerLogic.allowanceFor(store.current.profiles, p, LocalDate.now().dayOfWeek.value, nowWall)
        val groupMs = allowance?.let { a -> a.pkgs.sumOf { base[it] ?: 0L } + (if (p in a.pkgs) since else 0L) } ?: 0L
        val ms = TimerLogic.valueMs(settings.mode, appMs, totalMs, allowance, groupMs)
        text = TimerLogic.format(ms, settings.format)
        val minutes = ms / 60_000
        spoken = when {
            settings.mode == TimerMode.COUNTDOWN && allowance != null -> "$minutes minutes left today"
            settings.mode == TimerMode.PHONE -> "$minutes minutes on the phone today"
            else -> "$minutes minutes in this app today"
        }
    }

    private fun setShown(show: Boolean) {
        val v = view ?: return
        val params = lp ?: return
        val flags = if (show) params.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
        else params.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        if (!show) menuOpen = false
        v.visibility = if (show) View.VISIBLE else View.INVISIBLE
        if (flags != params.flags) { params.flags = flags; runCatching { wm.updateViewLayout(v, params) } }
    }

    // The window ------------------------------------------------------------------------------------

    private fun add() {
        if (view != null) return
        ThemePrefs.load(service)
        val o = OverlayOwner().also { it.start() }
        val compose = ComposeView(service).apply {
            setContent {
                GatekeeperTheme {
                    FloatingTimerChip(
                        text = text, spoken = spoken,
                        opacity = settings.opacityPct / 100f, textScale = settings.textPct / 100f,
                        hideMinutes = settings.hideMinutes, menuOpen = menuOpen,
                        onTap = ::toggleMenu, onHideForAWhile = ::hideForAWhile, onHideInApp = ::hideInApp,
                        onDrag = ::drag, onDragEnd = ::savePosition,
                    )
                }
            }
        }
        val v = FrameLayout(service).apply {
            setViewTreeLifecycleOwner(o)
            setViewTreeSavedStateRegistryOwner(o)
            setViewTreeViewModelStoreOwner(o)
            addView(compose, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT))
        }
        // Fullscreen video hides the status bar: when it's gone, so is the timer.
        ViewCompat.setOnApplyWindowInsetsListener(v) { _, insets ->
            val full = !insets.isVisible(WindowInsetsCompat.Type.statusBars())
            if (full != fullscreen) { fullscreen = full; main.post { evaluate() } }
            insets
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            // Not focusable, and touches outside the timer go to the app beneath.
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (settings.xDp * density).roundToInt()
            y = (settings.yDp * density).roundToInt()
        }
        runCatching { wm.addView(v, params) }.onSuccess { view = v; owner = o; lp = params }.onFailure { o.stop() }
    }

    private fun remove() {
        view?.let { runCatching { wm.removeView(it) } }
        owner?.stop()
        view = null; owner = null; lp = null
        menuOpen = false
    }

    private fun toggleMenu() {
        menuOpen = !menuOpen
        main.removeCallbacks(closeMenu)
        if (menuOpen) main.postDelayed(closeMenu, MENU_MS)
    }

    private fun hideForAWhile() {
        hiddenUntil = System.currentTimeMillis() + settings.hideMinutes * 60_000L
        menuOpen = false
        evaluate()
        main.postDelayed(::evaluate, settings.hideMinutes * 60_000L + 500)
    }

    private fun hideInApp() {
        val p = pkg ?: return
        menuOpen = false
        TimerPrefs.save(service, settings.copy(hiddenApps = settings.hiddenApps + p))
    }

    private fun drag(dx: Float, dy: Float) {
        val v = view ?: return
        val params = lp ?: return
        params.x = (params.x + dx).roundToInt().coerceAtLeast(0)
        params.y = (params.y + dy).roundToInt().coerceAtLeast(0)
        runCatching { wm.updateViewLayout(v, params) }
    }

    private fun savePosition() {
        val params = lp ?: return
        settings = settings.copy(xDp = (params.x / density).roundToInt(), yDp = (params.y / density).roundToInt())
        TimerPrefs.save(service, settings, notify = false)
    }

    private companion object {
        const val REFRESH_MS = 30_000L
        const val MENU_MS = 5_000L
    }
}
