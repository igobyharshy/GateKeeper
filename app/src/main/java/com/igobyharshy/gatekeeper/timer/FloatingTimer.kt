package com.igobyharshy.gatekeeper.timer

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.PixelFormat
import android.graphics.Rect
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
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.count.CountLimits
import com.igobyharshy.gatekeeper.count.Counts
import com.igobyharshy.gatekeeper.focus.Focus
import com.igobyharshy.gatekeeper.focus.FocusPrefs
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.util.Apps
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
class FloatingTimer(
    private val service: AccessibilityService,
    private val store: Store,
    /** How far the app in front is into the check's 30 minutes (focus/FlowCheck.kt); null when the check is off there. */
    private val checkProgress: (String) -> Float? = { null },
    /** Blocks [pkg] now (the block screen shows at once): a quick block from the menu. */
    private val onQuickBlock: (pkg: String) -> Unit = {},
) {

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
    /** A system bar has been seen visible from the chip's window: its insets can be trusted. */
    private var barsSeen = false

    // The usage totals at [baseAt] (elapsed realtime); the in-front app's seconds since are added.
    private var base: Map<String, Long> = emptyMap()
    private var baseAt = 0L
    private var baseFor: String? = null

    private var view: View? = null
    private var owner: OverlayOwner? = null
    private var lp: WindowManager.LayoutParams? = null
    private var timerFace by mutableStateOf<TimerFace?>(null)
    private var countFace by mutableStateOf<CountFace?>(null)
    private var spoken by mutableStateOf("")
    private var menuOpen by mutableStateOf(false)
    private var timerShown by mutableStateOf(false)
    private var menuApp by mutableStateOf<String?>(null)
    private var strictOffered by mutableStateOf(false)
    /** A count warning ("5 Reels left") shows in the counter pill until [flashUntil]. */
    private var flashUntil = 0L
    // The time last shown, so it never runs backwards while the same app stays in front.
    private var shownFor: String? = null
    private var shownMs = 0L
    private var shownAt = 0L
    private val warned = HashSet<String>()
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
    private val focusChanged: () -> Unit = { evaluate() }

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
        FocusPrefs.listeners += focusChanged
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
        FocusPrefs.listeners -= focusChanged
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

    /**
     * The app whose window is actually active, from every screen check (worker → main). Window-state
     * events alone missed coming back from a full-screen video viewer (X), so the timer stayed on
     * whatever app it last heard of, and gone (Build 52). Cheap when nothing changed.
     */
    fun onActiveApp(p: String) {
        if (p != pkg) onForeground(p)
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
        runCatching {
            service.windows.any { w -> w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD && Rect().also(w::getBoundsInScreen).height() > 0 }
        }.getOrDefault(false)

    /** What the counter pill shows, what TalkBack says, how far along the limit is, and how many are left. */
    private data class CountView(val face: CountFace, val spoken: String, val left: Int?, val word: (Int) -> String, val reels: Boolean)

    /**
     * The counter pill for the app in front, or null where it shouldn't show. Reels and short videos
     * pop it up whenever they're on screen (unless the counter is set to Never); a profile's
     * Reels and posts together show what's left of it; posts show only with a limit (or "Always").
     */
    private fun countLine(now: Long): CountView? {
        val p = pkg ?: return null
        val t = LocalDateTime.now()
        val here = counts.here?.takeIf { it.pkg == p }
        val minute = t.hour * 60 + t.minute
        if (here?.kind == CountKind.REELS && counts.counter != Counts.Counter.NEVER) {
            val limit = CountLimits.limitFor(store.current.profiles, p, CountKind.REELS, t.dayOfWeek.value, minute, now)
            // Reels counted by the swipe are always counted, whatever the app's feed reader managed.
            val unavailable = here.section != Counts.SWIPED && counts.unavailable(p)
            return countView(p, CountKind.REELS, here.app, limit, unavailable)
        }
        if (counts.counter != Counts.Counter.NEVER) {
            CountLimits.scrollLimitFor(store.current.profiles, p, t.dayOfWeek.value, minute, now)?.takeIf { it.counter }?.let { sl ->
                val used = counts.count(sl.apps, CountKind.SCROLLS)
                val left = (sl.count - used).coerceAtLeast(0)
                val word = { n: Int -> if (n == 1) "Reel or post" else "Reels and posts" }
                // Full red at 90% of the limit (Build 49).
                return CountView(CountFace("$left", "left", CountIcon.POSTS, used.toFloat() / (sl.count * Flow.COUNT_RED_AT)),
                    "$left ${word(left)} left today", left, word, reels = false)
            }
        }
        here ?: return null
        // Nothing shows where nothing counts: no "0 scrolls" pills (diagnostics only change the settings page now).
        val kind = here.kind?.takeIf { it == CountKind.POSTS } ?: return null
        if (counts.counter == Counts.Counter.NEVER) return null
        val limit = CountLimits.limitFor(store.current.profiles, p, kind, t.dayOfWeek.value, minute, now)
        val show = when (counts.counter) {
            Counts.Counter.ALWAYS -> true
            Counts.Counter.LIMIT -> limit?.counter == true
            Counts.Counter.NEVER -> false
        }
        if (!show) return null
        return countView(p, kind, here.app, limit, counts.unavailable(p))
    }

    /**
     * The Reels or posts pill: what's left of a profile's limit when its counter is on ("18 Reels
     * left", turning amber and red as it runs out), otherwise today's count ("23 posts").
     */
    private fun countView(p: String, kind: CountKind, app: InApp.App?, limit: CountLimits.Limit?, unavailable: Boolean): CountView {
        val n = counts.count(p, kind)
        val word = { k: Int -> Focus.word(kind, p, k) }
        val icon = if (kind == CountKind.REELS) CountIcon.REELS else CountIcon.POSTS
        val reels = kind == CountKind.REELS
        if (unavailable) return CountView(CountFace("–", word(0), icon, null), CountLimits.spoken(kind, app, n, limit?.count, true), null, word, reels)
        val shown = limit?.takeIf { it.counter }
            ?: return CountView(CountFace("$n", word(n), icon, null), CountLimits.spoken(kind, app, n, null, false), null, word, reels)
        val left = (shown.count - n).coerceAtLeast(0)
        return CountView(
            CountFace("$left", "${word(left)} left", icon, n.toFloat() / shown.count),
            "$left ${word(left)} left today", left, word, reels,
        )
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
        // Re-read the bars each time: an inset change can be missed while the pills are hidden, and
        // "fullscreen" then stuck, hiding them for good after a full-screen video (Build 52).
        view?.let { v -> ViewCompat.getRootWindowInsets(v) }?.let { insets ->
            val status = insets.isVisible(WindowInsetsCompat.Type.statusBars())
            val nav = insets.isVisible(WindowInsetsCompat.Type.navigationBars())
            if (status || nav) barsSeen = true
            fullscreen = TimerLogic.fullscreen(status, nav, barsSeen)
        }
        val sit = situation(now)
        val why = TimerLogic.why(settings, sit)
        val p = pkg
        // What the settings page says: the last real app's reason (not Gatekeeper, the launcher, a keyboard).
        if (p != null && !sit.notAnApp && why != TimerLogic.Why.SCREEN_OFF && why != TimerLogic.Why.PREVIEW &&
            TimerStatus.last.let { it == null || it.pkg != p || it.why != why }
        ) TimerStatus.last = TimerStatus.Last(p, why, now)

        val count = countLine(now)
        // Reels are full screen: the pills stay over them (fullscreen only hides them over other video).
        val reels = count?.reels == true
        val timer = why == TimerLogic.Why.SHOWN || why == TimerLogic.Why.PREVIEW || (reels && why == TimerLogic.Why.FULLSCREEN)
        // Kept up (invisible) while only the keyboard or fullscreen video hides it.
        val calm = sit.copy(keyboardOpen = false, fullscreen = false)
        val timerSoon = TimerLogic.visible(settings, calm)
        val countSoon = TimerLogic.countVisible(calm, count != null)
        if (!timerSoon && !countSoon) { stopTicking(); remove(); return }
        add()
        menuApp = p?.takeIf { !sit.notAnApp && it != service.packageName }?.let { Apps.label(service, it) }
        strictOffered = StrictModeManager.quickOffered(store.current.strict)
        val countNow = TimerLogic.countVisible(if (reels) sit.copy(fullscreen = false) else sit, count != null)
        val show = timer || countNow
        timerShown = timer
        setShown(show)
        if (show) refresh(timer, if (countNow) count else null)
        startTicking()
    }

    private fun startTicking() { if (!ticking) { ticking = true; main.postDelayed(tick, 1000) } }
    private fun stopTicking() { ticking = false; main.removeCallbacks(tick) }

    /** The words and the colour, from the last usage read plus the seconds since (re-read every 30 s). */
    private fun refresh(timer: Boolean, count: CountView?) {
        var timerText: String? = null
        var timerOver = false
        var timerSpoken: String? = null
        val p = pkg
        val nowWall = System.currentTimeMillis()
        var allowanceFraction: Float? = null
        if (timer) {
            val now = SystemClock.elapsedRealtime()
            if (baseFor != p || now - baseAt > REFRESH_MS) { base = usage.freshToday(nowWall); baseAt = now; baseFor = p }
            val since = now - baseAt
            // Never backwards while the same app stays in front: a usage re-read that comes back lower
            // (an in-app screen change the system logged as leaving) used to drop it towards 0.
            val read = (p?.let { base[it] } ?: 0L) + since
            // Seconds since the last tick are added only while it ticks (not across screen-off).
            val gap = now - shownAt
            val appMs = if (shownFor == p && shownMs > 0) maxOf(read, shownMs + (if (gap < 3_000) gap else 0L)) else read
            shownFor = p; shownMs = appMs; shownAt = now
            val totalMs = base.values.sum() + since
            val allowance = p?.let { TimerLogic.allowanceFor(store.current.profiles, it, LocalDate.now().dayOfWeek.value, nowWall) }
            val groupMs = allowance?.let { a -> a.pkgs.sumOf { base[it] ?: 0L } + (if (p != null && p in a.pkgs) since else 0L) } ?: 0L
            allowanceFraction = allowance?.let { groupMs.toFloat() / (it.minutes * 60_000f) }
            val ms = TimerLogic.valueMs(settings.mode, appMs, totalMs, allowance, groupMs)
            val over = if (settings.mode == TimerMode.COUNTDOWN && allowance != null) groupMs - allowance.minutes * 60_000L else 0L
            // Past the allowance the countdown counts on, in red: "+12m".
            timerOver = over > 0
            timerText = if (over > 0) "+" + TimerLogic.format(over, settings.format) else TimerLogic.format(ms, settings.format)
            val minutes = ms / 60_000
            timerSpoken = when {
                over > 0 -> "${over / 60_000} minutes over today’s limit"
                settings.mode == TimerMode.COUNTDOWN && allowance != null -> "$minutes minutes left today"
                settings.mode == TimerMode.PHONE -> "$minutes minutes on the phone today"
                else -> "$minutes minutes in this app today"
            }
        }
        val checkFraction = p?.let { runCatching { checkProgress(it) }.getOrNull() }
        // The timer's colour: the allowance or the check. The counter pill has its own.
        val timerFraction = Flow.furthest(allowanceFraction, checkFraction) ?: 0f
        // "5 Reels left", "1 post left": once each a day per app, for a few seconds (BrainPal's heads-up).
        val left = count?.left
        if (p != null && left != null && (left == 5 || left == 1)) {
            val key = "${LocalDate.now()}|$p|$left"
            if (warned.add(key)) { flashUntil = nowWall + FLASH_MS }
        }
        val flashing = count != null && nowWall < flashUntil
        timerFace = timerText?.let { TimerFace(it, timerFraction, timerOver) }
        countFace = count?.face?.let { f -> if (flashing && left != null) f.copy(number = "$left", word = "${count.word(left)} left", warning = true) else f }
        spoken = listOfNotNull(timerSpoken, count?.spoken).joinToString(", ")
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
                        timer = timerFace, count = countFace, spoken = spoken,
                        opacity = settings.opacityPct / 100f, textScale = settings.textPct / 100f,
                        menuOpen = menuOpen,
                        menu = ChipMenu(app = menuApp, hideMinutes = settings.hideMinutes, canHideInApp = timerShown, strict = strictOffered),
                        onTap = ::closeMenuNow,
                        onHold = ::toggleMenu,
                        onBlockHour = { quickBlock(60) }, onBlockToday = { quickBlock(0) },
                        onHideForAWhile = ::hideForAWhile, onHideInApp = ::hideInApp, onStrict = ::strictHour,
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
        // Some phones give an accessibility overlay no bar insets at all, so both read as hidden all the
        // time: trust "hidden" only once a bar has been seen visible here (Build 48).
        ViewCompat.setOnApplyWindowInsetsListener(v) { _, insets ->
            val full = TimerLogic.fullscreen(
                insets.isVisible(WindowInsetsCompat.Type.statusBars()), insets.isVisible(WindowInsetsCompat.Type.navigationBars()), barsSeen,
            )
            if (insets.isVisible(WindowInsetsCompat.Type.statusBars()) || insets.isVisible(WindowInsetsCompat.Type.navigationBars())) barsSeen = true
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

    /** A tap on the timer only closes an open menu; holding it is what opens one. */
    private fun closeMenuNow() {
        if (!menuOpen) return
        menuOpen = false
        main.removeCallbacks(closeMenu)
    }

    private fun toggleMenu() {
        menuOpen = !menuOpen
        main.removeCallbacks(closeMenu)
        if (menuOpen) main.postDelayed(closeMenu, MENU_MS)
    }

    /** Blocks the app in front for [minutes] (0: until tomorrow), and the block screen shows at once. */
    private fun quickBlock(minutes: Int) {
        val p = pkg ?: return
        menuOpen = false
        val now = System.currentTimeMillis()
        FocusPrefs.block(service, p, if (minutes > 0) now + minutes * 60_000L else Focus.tomorrow(now))
        onQuickBlock(p)
    }

    /** Quick Strict for an hour: this phone's Strict Mode locks, as from the block screen. */
    private fun strictHour() {
        menuOpen = false
        runCatching { StrictModeManager.quickLock(store, 60) }
        evaluate()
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
        const val FLASH_MS = 4_000L
    }
}
