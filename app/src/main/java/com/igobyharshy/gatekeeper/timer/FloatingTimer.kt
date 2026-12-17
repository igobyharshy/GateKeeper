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
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.FrameLayout
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ComposeView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.igobyharshy.gatekeeper.block.OverlayOwner
import com.igobyharshy.gatekeeper.count.CountLimits
import com.igobyharshy.gatekeeper.count.Counts
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.roundToInt

/**
 * The floating chip (F-002; Reels and posts counter, 17 Dec 2026): a small accessibility overlay
 * (no "display over other apps" permission, no notification) showing today's time in the app in
 * front, the phone's total or what is left of the app's allowance, and, where Reels or posts are
 * counted, the count ("0:08:42 · 12/30 Reels"). Main thread only.
 *
 * Cheap by design: it ticks once a second only while it is on screen, reads the usage totals at
 * most every 30 s (and adds the seconds since), and stops entirely while the screen is off.
 */
class FloatingTimer(private val service: AccessibilityService, private val store: Store) {

    private val main = Handler(Looper.getMainLooper())
    private val wm = service.getSystemService(WindowManager::class.java)
    private val usage = UsageTracker(service)
    private val counts = Counts.get(service)
    private val density = service.resources.displayMetrics.density

    private var settings by mutableStateOf(TimerPrefs.load(service))
    private var pkg: String? = null
    private var hiddenUntil = 0L
    private var previewUntil = 0L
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
    private var timerShown by mutableStateOf(false)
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
        TimerPrefs.onPreview = ::preview
        counts.onChange = { main.post(::evaluate) }
        screenOn = service.getSystemService(PowerManager::class.java)?.isInteractive != false
        // Screen on/off and unlock: system broadcasts, listened to for as long as the service runs.
        runCatching {
            ContextCompat.registerReceiver(
                service, screen,
                IntentFilter().apply { addAction(Intent.ACTION_SCREEN_OFF); addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_USER_PRESENT) },
                ContextCompat.RECEIVER_NOT_EXPORTED,
            )
            receiverOn = true
        }
        evaluate()
    }

    fun stop() {
        TimerPrefs.onChange = null
        TimerPrefs.onPreview = null
        counts.onChange = null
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

    /** "Show it now" from the settings page: shown for a few seconds, over Gatekeeper too. */
    private fun preview() {
        previewUntil = System.currentTimeMillis() + PREVIEW_MS
        evaluate()
        main.postDelayed(::evaluate, PREVIEW_MS + 300)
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
            previewUntil = previewUntil,
        )
    }

    private fun keyboardOpen(): Boolean =
        runCatching { service.windows.any { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD } }.getOrDefault(false)

    /** The counter's words for the app in front, or null where nothing counts or it shouldn't show. */
    private fun countLine(now: Long): Pair<String, String>? {
        val p = pkg ?: return null
        val here = counts.here?.takeIf { it.pkg == p } ?: return null
        val diag = counts.diagnostics
        val kind = here.kind ?: return if (diag) "${here.section ?: "?"} · not counted" to "Nothing is counted here" else null
        if (counts.counter == Counts.Counter.NEVER && !diag) return null
        val t = LocalDateTime.now()
        val limit = CountLimits.limitFor(store.current.profiles, p, kind, t.dayOfWeek.value, t.hour * 60 + t.minute, now)
        val show = diag || when (counts.counter) {
            Counts.Counter.ALWAYS -> true
            Counts.Counter.LIMIT -> limit?.counter == true
            Counts.Counter.NEVER -> false
        }
        if (!show) return null
        val n = counts.count(p, kind)
        val unavailable = counts.unavailable(p)
        return CountLimits.text(kind, here.app, n, limit?.count, unavailable, if (diag) here.section else null) to
            CountLimits.spoken(kind, here.app, n, limit?.count, unavailable)
    }

    /**
     * Shows or hides the chip from what is true now. Run on every change and once a second while it
     * is up. Hidden by the keyboard or fullscreen video, the window stays (invisible, untouchable) so
     * it notices when they go; for every other reason it is removed and nothing ticks. Never throws:
     * an error is the reason it isn't showing, not a stopped service.
     */
    private fun evaluate() {
        runCatching { evaluateUnsafe() }.onFailure { e ->
            Log.w(TAG, "floating timer", e)
            stopTicking(); runCatching { remove() }
        }
    }

    private fun evaluateUnsafe() {
        val now = System.currentTimeMillis()
        val sit = situation(now)
        val why = TimerLogic.why(settings, sit)
        val p = pkg
        // What the settings page says: the last real app's reason (not Gatekeeper, the launcher, a keyboard).
        if (p != null && !sit.notAnApp && why != TimerLogic.Why.SCREEN_OFF && why != TimerLogic.Why.PREVIEW &&
            TimerStatus.last.let { it == null || it.pkg != p || it.why != why }
        ) TimerStatus.last = TimerStatus.Last(p, why, now)

        val timer = why == TimerLogic.Why.SHOWN || why == TimerLogic.Why.PREVIEW
        val count = countLine(now)
        // Kept up (invisible) while only the keyboard or fullscreen video hides it.
        val calm = sit.copy(keyboardOpen = false, fullscreen = false)
        val timerSoon = TimerLogic.visible(settings, calm)
        val countSoon = TimerLogic.countVisible(calm, count?.first)
        if (!timerSoon && !countSoon) { stopTicking(); remove(); return }
        add()
        val countNow = TimerLogic.countVisible(sit, count?.first)
        val show = timer || countNow
        timerShown = timer
        setShown(show)
        if (show) refresh(timer, if (countNow) count else null)
        startTicking()
    }

    private fun startTicking() { if (!ticking) { ticking = true; main.postDelayed(tick, 1000) } }
    private fun stopTicking() { ticking = false; main.removeCallbacks(tick) }

    /** The words, from the last usage read plus the seconds since (re-read every 30 s). */
    private fun refresh(timer: Boolean, count: Pair<String, String>?) {
        var timerText: String? = null
        var timerSpoken: String? = null
        if (timer) {
            val p = pkg
            val nowWall = System.currentTimeMillis()
            val now = SystemClock.elapsedRealtime()
            if (baseFor != p || now - baseAt > REFRESH_MS) { base = usage.freshToday(nowWall); baseAt = now; baseFor = p }
            val since = now - baseAt
            val appMs = (p?.let { base[it] } ?: 0L) + since
            val totalMs = base.values.sum() + since
            val allowance = p?.let { TimerLogic.allowanceFor(store.current.profiles, it, LocalDate.now().dayOfWeek.value, nowWall) }
            val groupMs = allowance?.let { a -> a.pkgs.sumOf { base[it] ?: 0L } + (if (p != null && p in a.pkgs) since else 0L) } ?: 0L
            val ms = TimerLogic.valueMs(settings.mode, appMs, totalMs, allowance, groupMs)
            timerText = TimerLogic.format(ms, settings.format)
            val minutes = ms / 60_000
            timerSpoken = when {
                settings.mode == TimerMode.COUNTDOWN && allowance != null -> "$minutes minutes left today"
                settings.mode == TimerMode.PHONE -> "$minutes minutes on the phone today"
                else -> "$minutes minutes in this app today"
            }
        }
        text = TimerLogic.chipText(timerText, count?.first)
        spoken = listOfNotNull(timerSpoken, count?.second).joinToString(", ")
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
                        hideMinutes = settings.hideMinutes, menuOpen = menuOpen, canHideInApp = timerShown,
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
        // Fullscreen video hides both system bars: then the chip steps away. One bar alone (a reading
        // app without the status bar) is not fullscreen.
        ViewCompat.setOnApplyWindowInsetsListener(v) { _, insets ->
            val full = !insets.isVisible(WindowInsetsCompat.Type.statusBars()) && !insets.isVisible(WindowInsetsCompat.Type.navigationBars())
            if (full != fullscreen) { fullscreen = full; main.post(::evaluate) }
            insets
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            // Not focusable, and touches outside the chip go to the app beneath. Hardware-drawn like the block screen.
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (settings.xDp * density).roundToInt()
            y = (settings.yDp * density).roundToInt()
        }
        runCatching { wm.addView(v, params) }.onSuccess { view = v; owner = o; lp = params }.onFailure { e ->
            Log.w(TAG, "floating timer window", e)
            o.stop()
        }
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
        TimerPrefs.save(service, settings.withApp(p, on = false))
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
        const val TAG = "GatekeeperTimer"
        const val REFRESH_MS = 30_000L
        const val MENU_MS = 5_000L
        const val PREVIEW_MS = 10_000L
    }
}
