package com.igobyharshy.gatekeeper.service

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.igobyharshy.gatekeeper.block.BlockOverlay
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.cloud.PartnerUnlock
import com.igobyharshy.gatekeeper.cloud.BlockReport
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.InAppLog
import com.igobyharshy.gatekeeper.engine.RedditNav
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.count.CountLimits
import com.igobyharshy.gatekeeper.count.CountReader
import com.igobyharshy.gatekeeper.focus.FlowCheck
import com.igobyharshy.gatekeeper.focus.Focus
import com.igobyharshy.gatekeeper.focus.FocusPrefs
import com.igobyharshy.gatekeeper.focus.SwipeCounter
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.count.Counts
import com.igobyharshy.gatekeeper.engine.AdultSites
import com.igobyharshy.gatekeeper.engine.ConditionEvaluator
import com.igobyharshy.gatekeeper.engine.Decision
import com.igobyharshy.gatekeeper.engine.NodeScreen
import com.igobyharshy.gatekeeper.engine.PageLog
import com.igobyharshy.gatekeeper.engine.CallLog
import com.igobyharshy.gatekeeper.engine.MediaLog
import com.igobyharshy.gatekeeper.cloud.CloudStore
import com.igobyharshy.gatekeeper.engine.Pages
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.RuleEngine
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.engine.OwnAppPause
import com.igobyharshy.gatekeeper.engine.Screen
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.timer.FloatingTimer
import com.igobyharshy.gatekeeper.timer.TimerLogic
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.Permissions
import java.time.LocalDateTime
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * Reads the screen and closes what the user's profiles block.
 *
 * Built like NopoX: the main thread only copies a few fields from each event; every check runs on
 * a background thread, asks Android for specific nodes (by text or view id) instead of walking the
 * whole tree, and the block screen is an accessibility overlay. Screen text never leaves memory,
 * except the page a browser shows (its address and title), which counts as site time like the
 * extension's on a computer (Build 29; never private tabs).
 */
class GatekeeperAccessibilityService : AccessibilityService() {

    private lateinit var store: Store
    private lateinit var engine: RuleEngine
    private lateinit var conditions: ConditionEvaluator
    private lateinit var overlay: BlockOverlay
    private lateinit var notifier: LimitNotifier
    /** The floating timer (F-002); off unless turned on in Settings → This phone. */
    private lateinit var timer: FloatingTimer
    /** The check after 30 minutes in one app (Build 47). */
    private lateinit var flowCheck: FlowCheck
    /** Scrolls in apps no reader understands (Build 47). Main thread. */
    private lateinit var swipes: SwipeCounter
    /** The app the check is asking about, while its sheet is up. Main thread. */
    private var checkFor: String? = null

    private val main = Handler(Looper.getMainLooper())
    private val thread = HandlerThread("gatekeeper-rules").apply { start() }
    private val worker = Handler(thread.looper)
    /** Network work (syncing profiles) runs here, never on the rules thread. */
    private val syncThread = HandlerThread("gatekeeper-sync").apply { start() }
    private val syncer = Handler(syncThread.looper)

    /** The newest event waiting to be checked; older ones are dropped. */
    private val latest = AtomicReference<Pending?>(null)
    private val scheduled = AtomicBoolean(false)
    private val checkNow = Runnable { scheduled.set(false); latest.getAndSet(null)?.let(::check) }

    @Volatile private var overlayUp = false
    private lateinit var ownPause: OwnAppPause
    /** After Continue on the App info pause: no pause again while you stay in Settings (uptime ms). */
    @Volatile private var pauseAllowedUntil = 0L
    @Volatile private var ready = false

    // Worker-thread state.
    private var essentials: Set<String> = emptySet()
    private var essentialsAt = 0L
    private var lastForeground: String? = null
    private val lastClass = HashMap<String, String>()
    private var lastActionAt = 0L
    private var lastActionKey: String? = null

    private data class Pending(val pkg: String, val className: String?, val texts: List<String>, val windowChange: Boolean)

    override fun onServiceConnected() {
        super.onServiceConnected()
        connected = true
        store = Store.get(this)
        store.pruneStats()
        conditions = ConditionEvaluator(this, UsageTracker(this)) { pkgs, kind -> Counts.get(this).count(pkgs, kind) }
        engine = RuleEngine(
            conditions = conditions,
            guard = SettingsGuard(ownAppName = Apps.label(this, packageName)) { Permissions.granted(this, it) },
            essentials = ::currentEssentials,
            appLabel = { Apps.label(this, it) },
            adult = { AdultSites.get(this) },
        )
        overlay = BlockOverlay(this) { overlayUp = false }
        ownPause = OwnAppPause(Apps.label(this, packageName)) { Permissions.granted(this, it) }
        notifier = LimitNotifier(this)
        flowCheck = FlowCheck(this, ::showCheck).also { it.start() }
        swipes = SwipeCounter { resources.displayMetrics.heightPixels }
        timer = FloatingTimer(this, store, checkProgress = { flowCheck.progress(it) }, onQuickBlock = { p -> worker.post { runCatching { focusStop(p) } } }).also { it.start() }
        ready = true
        // Calls, also with the screen off (Build 31).
        CallLog.get(this).start(worker) { cloudPrefs.trackCalls }
        // What plays in the background: music, videos (Build 31).
        MediaLog.get(this).start(this, worker) { cloudPrefs.trackMedia }
        // Profiles edited on any device reach this phone while the app is closed.
        syncer.post(syncNow)
        // Strict Mode a partner unlocks (Build 35).
        syncer.postDelayed(partnerTick, 20_000)
        syncer.postDelayed(usageTick, USAGE_SYNC_MS)
        worker.postDelayed(limitTick, LIMIT_TICK_MS)
    }

    /**
     * Every 2 minutes while the screen is on, and once when it goes off (Build 54): this phone's time,
     * Reels and posts reach the dashboard on every device without opening Gatekeeper.
     */
    private var screenWasOn = true
    private val usageTick: Runnable = object : Runnable {
        override fun run() {
            val on = runCatching { getSystemService(android.os.PowerManager::class.java)?.isInteractive != false }.getOrDefault(true)
            if (on || screenWasOn) runCatching { kotlinx.coroutines.runBlocking { UsageSync.sync(this@GatekeeperAccessibilityService) } }
            screenWasOn = on
            syncer.postDelayed(this, USAGE_SYNC_MS)
        }
    }

    /**
     * Every 15 s (Build 52): limits reached with nothing on screen changing. Music or a video
     * playing in the background past its app's limit is paused; the app in front is checked again,
     * so a player left open (or coming back from the lock screen) is blocked once over its limit.
     */
    private val limitTick: Runnable = object : Runnable {
        override fun run() {
            runCatching {
                val state = store.current
                if (state.profiles.isNotEmpty() && !overlayUp) {
                    val playing = MediaLog.get(this@GatekeeperAccessibilityService).playing()
                    if (playing != null && playing != packageName && engine.isAppBlocked(playing, state)) pauseMedia()
                    val front = rootInActiveWindow?.packageName?.toString()
                    if (front != null && front != packageName && latest.get() == null) {
                        latest.compareAndSet(null, Pending(front, lastClass[front], emptyList(), false))
                        worker.post(checkNow)
                    }
                }
            }
            worker.postDelayed(this, LIMIT_TICK_MS)
        }
    }

    /** Pauses whatever plays (the media key goes to the player that's playing). */
    private fun pauseMedia() {
        val audio = getSystemService(android.media.AudioManager::class.java) ?: return
        val t = android.os.SystemClock.uptimeMillis()
        audio.dispatchMediaKeyEvent(android.view.KeyEvent(t, t, android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE, 0))
        audio.dispatchMediaKeyEvent(android.view.KeyEvent(t, t, android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE, 0))
    }

    /**
     * Every 15 s while this phone's unlock ask waits: did a partner allow it? Every minute: is a
     * partner asking this phone's owner (a notification with Allow / Don't allow)?
     */
    private var partnerRuns = 0
    /** Was Strict Mode locked at the last look? Coming out of it (any way: unlock, partner, timer) syncs at once. */
    private var wasLocked = false
    private val partnerTick: Runnable = object : Runnable {
        override fun run() {
            runCatching {
                // What the account changed while this phone was locked is taken now, not at the next 10-minute sync.
                val locked = store.current.strict.isLocked()
                if (wasLocked && !locked) kotlinx.coroutines.runBlocking { ProfileSync.sync(this@GatekeeperAccessibilityService) }
                wasLocked = locked
                if (PartnerUnlock.waiting(this@GatekeeperAccessibilityService)) PartnerUnlock.checkGrants(this@GatekeeperAccessibilityService)
                if (partnerRuns % 4 == 0) {
                    PartnerUnlock.checkAsks(this@GatekeeperAccessibilityService)
                    BlockReport.checkPartners(this@GatekeeperAccessibilityService)
                    if (BlockReport.hasPending(this@GatekeeperAccessibilityService)) BlockReport.flush(this@GatekeeperAccessibilityService)
                }
                partnerRuns++
            }
            syncer.postDelayed(this, 15_000)
        }
    }

    private val syncNow: Runnable = object : Runnable {
        override fun run() {
            runCatching { kotlinx.coroutines.runBlocking { ProfileSync.sync(this@GatekeeperAccessibilityService) } }
            syncer.postDelayed(this, SYNC_MS)
        }
    }

    /** Main thread: copy what's needed and hand off. Must stay cheap. */
    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        if (!ready) return
        val pkg = event.packageName?.toString() ?: return
        // A call notification says which app is calling (nothing else of notifications is used).
        if (event.eventType == AccessibilityEvent.TYPE_NOTIFICATION_STATE_CHANGED) {
            val n = event.parcelableData as? android.app.Notification ?: return
            if (n.category == android.app.Notification.CATEGORY_CALL) CallLog.get(this).callNotification(pkg)
            // A player's notification: what's playing (counted while audio plays, in the background too).
            MediaLog.get(this).notification(pkg, n, PageLog.get(this).siteAt(pkg, System.currentTimeMillis()))
            return
        }
        // The floating timer follows the app in front (Gatekeeper's own screens included: it hides there).
        // An event from one of Gatekeeper's own overlays (the timer's window) isn't Gatekeeper coming to the
        // front: only the window in use says so. Otherwise the timer hid itself as soon as it showed (Build 48).
        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            TimerLogic.ownInFront(pkg, packageName, if (pkg == packageName) runCatching { rootInActiveWindow?.packageName?.toString() }.getOrNull() else null)
        ) {
            timer.onForeground(pkg)
            flowCheck.onForeground(pkg)
            // Home or another app while the check is asking: that's an answer too (the app was left).
            val asked = checkFor
            if (asked != null && pkg != asked && pkg != packageName && (InApp.appOf(pkg) != null || "launcher" in pkg)) {
                checkFor = null
                overlay.hide()
                flowCheck.answer(asked, FlowCheck.Answer.CLOSE)
            }
        }
        if (pkg == packageName) return
        // A tap (Build 53): only Reddit's, whose community and post pages show nothing of themselves,
        // so the post or community tapped names the page it opens. Nothing else is done with taps.
        if (event.eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
            if (InApp.appOf(pkg) == InApp.App.REDDIT) runCatching {
                val words = event.contentDescription?.toString()?.takeIf { it.isNotBlank() }
                    ?: event.text?.joinToString(" ")?.takeIf { it.isNotBlank() }
                    ?: event.source?.let { n -> (n.contentDescription ?: n.text)?.toString() ?: (0 until minOf(n.childCount, 4)).firstNotNullOfOrNull { i -> n.getChild(i)?.let { c -> (c.contentDescription ?: c.text)?.toString() } } }
                words?.let(InApp::redditTap)?.let(RedditNav::tap)
            }
            return
        }
        if (event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) noteScroll(pkg, event)
        val windowChange = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
        val texts = buildList {
            event.text?.forEach { t -> t?.toString()?.takeIf { it.isNotBlank() }?.let { add(it.lowercase()) } }
            event.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { add(it.lowercase()) }
            // In a browser, the view that changed says what's new on the page (its heading, the
            // address being typed): NopoX's title-based check reads it the same way. Firefox's page
            // engine can't be searched for words, so this is how keywords there are seen.
            if (Catalog.isKnownBrowser(pkg) && event.eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED) {
                runCatching { event.source }.getOrNull()?.let { n ->
                    (n.text ?: n.contentDescription)?.toString()?.takeIf { it.isNotBlank() && it.length <= 500 }?.let { add(it.lowercase()) }
                }
            }
        }
        // A burst of changes is checked once: keep every text it carried, not only the last one's.
        latest.getAndUpdate { prev ->
            val keep = if (prev != null && prev.pkg == pkg && !windowChange) (prev.texts + texts).takeLast(MAX_TEXTS) else texts
            Pending(pkg, event.className?.toString() ?: prev?.className, keep, windowChange || (prev?.pkg == pkg && prev.windowChange))
        }
        if (windowChange) {
            // New screen: check right away.
            worker.removeCallbacks(checkNow)
            scheduled.set(true)
            worker.post(checkNow)
        } else if (scheduled.compareAndSet(false, true)) {
            // Content changes arrive in bursts (scrolling, video): check at most ~4 times a second.
            worker.postDelayed(checkNow, CONTENT_DELAY_MS)
        }
    }

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        ready = false
        connected = false
        main.post { if (::overlay.isInitialized) overlay.hide() }
        main.post { if (::timer.isInitialized) timer.stop() }
        main.post { if (::flowCheck.isInitialized) flowCheck.stop() }
        runCatching { Counts.get(this).flush() }
        syncer.removeCallbacks(syncNow)
        syncer.removeCallbacks(partnerTick)
        syncer.removeCallbacks(usageTick)
        worker.removeCallbacks(limitTick)
        syncThread.quitSafely()
        thread.quitSafely()
        super.onDestroy()
    }

    // Worker thread -------------------------------------------------------------------------------

    private fun check(p: Pending) {
        runCatching { checkUnsafe(p) }
    }

    /**
     * One check of the screen: blocking first, then counting (the page a browser shows). Both read
     * the same [NodeScreen], so the address bar and title are read once.
     */
    private fun checkUnsafe(p: Pending) {
        if (p.windowChange) {
            p.className?.let { lastClass[p.pkg] = it }
            trackLaunch(p.pkg)
        }
        val state = store.current
        StrictModeManager.tick(store, state)
        if (overlayUp) return
        val blocking = state.profiles.isNotEmpty() || state.strict.enabled || state.strict.quickActive()
        if (blocking && state.strict.isLocked() && handleSystemUi(p, state.strict)) return

        val root = rootInActiveWindow ?: return
        val rootPkg = root.packageName?.toString() ?: return
        if (rootPkg == packageName) return
        // The floating timer follows the window really in front, not only window-state events (Build 52).
        main.post { if (::timer.isInitialized) timer.onActiveApp(rootPkg) }
        // Events from a keyboard or a popup still mean "look at the app on screen".
        val same = rootPkg == p.pkg
        val browser = isBrowser(rootPkg, root)
        val log = PageLog.get(this)
        val screen = NodeScreen(
            root = root,
            pkg = rootPkg,
            className = if (same) p.className ?: lastClass[rootPkg] else lastClass[rootPkg],
            eventTexts = if (same) p.texts else emptyList(),
            windowChange = same && p.windowChange,
            browser = browser,
            lastAddress = if (browser) log.last(rootPkg)?.let { it.url ?: it.domain } else null,
        )
        // Reels and posts, counted before blocking so the one past a profile's limit is blocked at once.
        runCatching { countScreen(rootPkg, screen) }
        // This phone's scroll limits and quick blocks (Blocking → While you scroll), with or without profiles.
        if (runCatching { focusStop(rootPkg) }.getOrDefault(false)) return
        if (blocking) {
            when (val d = engine.decide(screen, state)) {
                is Decision.Block -> { act(d, rootPkg); return }
                is Decision.RedirectTab -> redirect(root, d)
                is Decision.QuietBack -> quietBack(d, rootPkg)
                null -> warnIfNearLimit(rootPkg)
            }
        }
        if (checkOwnAppPause(screen, rootPkg)) return
        if (browser) runCatching { notePage(screen, log, same && p.windowChange) }
        else InApp.appOf(rootPkg)?.let { app -> if (cloudPrefs.trackInApps) runCatching { noteApp(app, screen, same && p.windowChange) } }
    }

    /**
     * Inside Instagram, YouTube, Reddit, X and Pinterest (Build 36): which part of the app and whose
     * reel, video or post is in front, at most ~1.5 times a second (a new screen right away).
     */
    private fun noteApp(app: InApp.App, screen: NodeScreen, newScreen: Boolean) {
        val pkg = screen.pkg
        val nowUp = SystemClock.uptimeMillis()
        // Any other app's screen title changes slowly: every 2 s is enough (a new screen at once).
        val every = if (app == InApp.App.OTHER || app == InApp.App.CHAT) 2_000 else 650
        if (!newScreen && nowUp - (checkedAt[pkg] ?: 0) < every) return
        checkedAt[pkg] = nowUp
        val m = InApp.read(app, screen) ?: return
        val now = System.currentTimeMillis()
        val log = InAppLog.get(this)
        log.note(pkg, now, m)
        if (app != InApp.App.OTHER && app != InApp.App.CHAT) log.sample(pkg, m.section, screen.views(), now)
    }

    /**
     * Reels, Shorts and posts that reach the screen (count/Counting.kt), from the screen blocking reads
     * anyway, at most ~3 times a second. Any other app: the floating counter steps away.
     */
    private fun countScreen(pkg: String, screen: NodeScreen) {
        val counts = Counts.get(this)
        val app = InApp.appOf(pkg)
        val now = System.currentTimeMillis()
        if (app == null) { counts.away(now); return }
        // A Reels pager whose Reels can't be told apart (Facebook, TikTok, Reddit's and X's full-screen
        // video, Instagram where its Reels can't be read): the Reels pill shows, each swipe is one (Build 52).
        // Any other app counts its scrolls (noteScroll); the pill shows them where a limit is set.
        if (!CountReader.counts(app)) {
            if (CountReader.swipeReels(pkg, screen.views())) counts.reelsAt(pkg, app, now) else counts.at(pkg, app, now)
            return
        }
        val nowUp = SystemClock.uptimeMillis()
        if (nowUp - countedAt < COUNT_EVERY_MS && counts.here?.pkg == pkg) return
        countedAt = nowUp
        val reader = CountReader.read(app, InApp.read(app, screen), screen.views())
        // Reels whose author can't be read (Instagram 2026 hides it), or a Reels pager the reader
        // doesn't know: counted by the swipe.
        val unreadReels = reader?.kind == CountKind.REELS && reader.items.isEmpty()
        // Reddit's full-screen viewer names each post (Build 53): counted one by one, a picture as a post.
        val read = app == InApp.App.REDDIT && reader != null && reader.items.isNotEmpty()
        if (unreadReels || (!read && reader?.kind != CountKind.REELS && CountReader.swipeReels(pkg, screen.views()))) { counts.reelsAt(pkg, app, now); return }
        counts.observe(pkg, app, reader, now)
        scheduleSettle()
    }

    private var countedAt = 0L

    /**
     * A Reel or post counts once it has stayed on screen a moment (Build 53). When the screen stops
     * changing no new look comes, so the counter is asked again once that moment has passed.
     */
    private val settleNow = Runnable {
        runCatching {
            // A fresh look at the screen, so only what is really still there counts (a look skipped at
            // the end of a scroll left older posts waiting); the look settles what waited long enough.
            val front = rootInActiveWindow?.packageName?.toString()
            if (front != null && front != packageName && latest.compareAndSet(null, Pending(front, lastClass[front], emptyList(), false))) {
                countedAt = 0L
                checkNow.run()
            } else Counts.get(this).settle(System.currentTimeMillis())
            scheduleSettle()
        }
    }

    private fun scheduleSettle() {
        val at = Counts.get(this).nextSettleAt() ?: return
        worker.removeCallbacks(settleNow)
        worker.postDelayed(settleNow, (at - System.currentTimeMillis()).coerceIn(50, 5_000))
    }

    /** A scroll event (main thread): one more scroll in an app no reader understands, once a swipe is whole. */
    private fun noteScroll(pkg: String, event: AccessibilityEvent) {
        val app = InApp.appOf(pkg) ?: return
        val counts = Counts.get(this)
        // Reels that can't be told apart are counted by the swipe, each one a Reel (Build 52).
        // Not in the first second back in Reels: the pager settling on the Reel already there (coming back
        // from a profile) sends a scroll too, and counted that Reel again.
        val reels = counts.here?.let { it.pkg == pkg && it.kind == CountKind.REELS && it.section == Counts.SWIPED && System.currentTimeMillis() - it.at > REELS_SETTLE_MS } == true
        // Only the apps of a profile with "Scrolls a day" (Build 50). Reddit and X count swipes too, as
        // a floor for their posts; Instagram and YouTube count their Reels one by one instead.
        val scrolls = pkg in CountLimits.scrollApps(store.current.profiles) && !(CountReader.counts(app) && Focus.kindFor(pkg) != CountKind.POSTS)
        if (!reels && !scrolls) return
        val dy = if (android.os.Build.VERSION.SDK_INT >= 28) event.scrollDeltaY else 0
        val dx = if (android.os.Build.VERSION.SDK_INT >= 28) event.scrollDeltaX else 0
        // -1 means "not known" on API 28+; treat it as no delta.
        val deltaY = if (dy == -1) 0 else dy
        val deltaX = if (dx == -1) 0 else dx
        if (swipes.scrolled(pkg, SystemClock.uptimeMillis(), deltaY, event.fromIndex, deltaX)) {
            val now = System.currentTimeMillis()
            if (reels) counts.reel(pkg, now)
            if (scrolls) counts.swipe(pkg, now)
        }
    }

    /**
     * This phone's quick blocks and scroll limits (focus/Focus.kt): the block screen, saying which.
     * Worker thread. True when [pkg] was blocked.
     */
    private fun focusStop(pkg: String): Boolean {
        if (pkg == packageName || pkg in currentEssentials()) return false
        val s = FocusPrefs.load(this)
        if (s.limits.isEmpty() && s.blocks.isEmpty()) return false
        val now = System.currentTimeMillis()
        val counts = Counts.get(this)
        val used = counts.todayOf(pkg).let { (r, p, sc) -> Focus.used(pkg, r, p, sc) }
        val inReels = counts.here?.let { it.pkg == pkg && it.kind == CountKind.REELS } == true
        val stop = Focus.stop(s, pkg, used, inReels, now) ?: return false
        val label = Apps.label(this, pkg)
        val d = when (stop) {
            is Focus.Stop.Quick -> {
                val until = Focus.untilWords(stop.until, now)
                Decision.Block(FOCUS_ID, "quick|$pkg", BlockReason("Blocked by you", "$label $until", "You blocked $label $until", BlockReason.Kind.QUICK_BLOCK), Decision.Action.HOME)
            }
            is Focus.Stop.Limit -> {
                val word = Focus.word(stop.kind, pkg)
                val kind = when (stop.kind) {
                    CountKind.REELS -> BlockReason.Kind.REELS_LIMIT
                    CountKind.POSTS -> BlockReason.Kind.POSTS_LIMIT
                    CountKind.SCROLLS -> BlockReason.Kind.SCROLLS_LIMIT
                }
                val closes = Focus.closesApp(pkg, stop.kind)
                Decision.Block(
                    FOCUS_ID, "limit|$pkg",
                    BlockReason("Scroll limits", "${stop.limit} $word a day", "$label: all ${stop.limit} $word for today", kind),
                    if (closes) Decision.Action.HOME else Decision.Action.BACK,
                )
            }
        }
        act(d, pkg)
        return true
    }

    /** The check's sheet over [pkg] (main thread). False when something else is on screen. */
    private fun showCheck(pkg: String, minutes: Int): Boolean {
        if (!::overlay.isInitialized || overlay.isShowing || overlayUp) return false
        val label = Apps.label(this, pkg)
        val counted = runCatching {
            val (r, p, sc) = Counts.get(this).todayOf(pkg)
            val kind = Focus.kindFor(pkg)
            val n = Focus.used(pkg, r, p, sc)
            if (n > 0) "$n ${Focus.word(kind, pkg, n)}" else null
        }.getOrNull()
        overlayUp = true
        checkFor = pkg
        val shown = overlay.showCheck(
            label, minutes, counted,
            onClose = { checkFor = null; flowCheck.answer(pkg, FlowCheck.Answer.CLOSE); performGlobalAction(GLOBAL_ACTION_HOME) },
            onMore = { m -> checkFor = null; flowCheck.answer(pkg, if (m >= 15) FlowCheck.Answer.MORE_15 else FlowCheck.Answer.MORE_5) },
            onBlock = {
                checkFor = null
                flowCheck.answer(pkg, FlowCheck.Answer.BLOCK)
                FocusPrefs.block(this, pkg, Focus.tomorrow(System.currentTimeMillis()))
                performGlobalAction(GLOBAL_ACTION_HOME)
            },
        )
        if (!shown) { overlayUp = false; checkFor = null }
        return shown
    }

    // Browsers: which ones, and the page each shows -----------------------------------------------

    private val browserPkgs = HashMap<String, Boolean>()

    /**
     * Known browsers, ones you added (Settings › Browsers), and any app found to have a browser's
     * address bar (checked once per app). Blocking treats them all as browsers too.
     */
    private fun isBrowser(pkg: String, root: AccessibilityNodeInfo): Boolean {
        if (Catalog.isKnownBrowser(pkg) || pkg in store.current.settings.addedBrowsers) return true
        return browserPkgs.getOrPut(pkg) {
            Catalog.urlBarIds(pkg).any { id -> runCatching { root.findAccessibilityNodeInfosByViewId(id) }.getOrNull().orEmpty().isNotEmpty() }
                .also { if (it) RuleEngine.detectedBrowsers += pkg }
        }
    }

    /**
     * Notes the page in front when it's a browser's: its site (from the address bar, or from the
     * title for well-known sites when the address can't be read), its title and, on YouTube, the
     * channel. Typing in the address bar changes nothing. Private tabs are skipped unless you've
     * allowed counting them (Settings › Tracking).
     */
    private fun notePage(screen: NodeScreen, log: PageLog, newScreen: Boolean) {
        val pkg = screen.pkg
        val nowUp = SystemClock.uptimeMillis()
        // At most ~1.5 times a second per browser, except on a new screen.
        if (!newScreen && nowUp - (checkedAt[pkg] ?: 0) < 650) return
        checkedAt[pkg] = nowUp
        val now = System.currentTimeMillis()
        val bar = screen.address()
        if (bar?.focused == true) return
        val title = screen.pageTitle()
        var page = bar?.let { Pages.parse(it.text) }
        var how = if (page != null) bar!!.how else "none"
        if (page == null) Pages.siteOfTitle(title)?.let { page = it to null; how = "title" }
        log.seen(pkg, now, how, if (page == null && log.wantsIds(pkg, now)) screen.toolbarIds() else null, screen.unparsed, title != null)
        var domain = page?.first
        var url = page?.second
        val last = log.last(pkg)
        // No address bar at all: the toolbar is hidden (a video playing, scrolling). The page is the
        // one it was, unless the title changed (then the same site, a new page).
        if (bar == null && domain == null && last?.domain != null) {
            if (title == null || title == last.title) return
            domain = last.domain
            url = null
        }
        // Nothing to count: a new tab, the tab list, the browser's own screens.
        if (domain == null && title == null) { log.note(pkg, now, null, null, null); return }
        val key = "${bar?.text}|$title"
        if (key == privateText[pkg]) return
        val changed = last == null || last.domain != domain || last.url != url || (title != null && last.title != title)
        if (changed && !cloudPrefs.trackPrivate && screen.looksPrivate()) {
            privateText[pkg] = key
            log.note(pkg, now, null, null, null)
            return
        }
        privateText.remove(pkg)
        val wantChannel = domain == "youtube.com" && title != null &&
            (changed || (last?.channel == null && now - (channelAt[pkg] ?: 0) > 5000))
        if (wantChannel) channelAt[pkg] = now
        val channel = if (wantChannel) screen.youtubeChannel() else null
        log.note(pkg, now, domain, url, title, channel)
    }

    private val checkedAt = HashMap<String, Long>()
    private val cloudPrefs by lazy { CloudStore(this) }
    private val titleAt = HashMap<String, Long>()
    private val channelAt = HashMap<String, Long>()
    private val privateText = HashMap<String, String>()

    /**
     * The 10-second pause before Gatekeeper's own App info, Accessibility page or uninstall dialog,
     * when the pause is on (Settings › Blocking). Close (the X) goes back; Continue leaves you there,
     * and the pause stays away until you leave Settings. True when the pause just opened.
     */
    private fun checkOwnAppPause(screen: Screen, rootPkg: String): Boolean {
        val inSettings = rootPkg in SettingsGuard.SETTINGS || rootPkg in SettingsGuard.INSTALLERS
        if (!inSettings) {
            if (rootPkg != SYSTEM_UI) pauseAllowedUntil = 0L
            return false
        }
        if (SystemClock.uptimeMillis() < pauseAllowedUntil || !cloudPrefs.pauseOn) return false
        val kind = ownPause.check(screen) ?: return false
        overlayUp = true
        main.postAtFrontOfQueue {
            overlay.showPause(
                Apps.label(this, packageName), OwnAppPause.line(kind), OwnAppPause.SECONDS,
                onContinue = { pauseAllowedUntil = SystemClock.uptimeMillis() + OwnAppPause.ALLOW_MS },
                onLeave = {
                    performGlobalAction(GLOBAL_ACTION_BACK)
                    worker.postDelayed({ performGlobalAction(GLOBAL_ACTION_HOME) }, HOME_DELAY_MS)
                },
            )
            if (!overlay.isShowing) overlayUp = false
        }
        return true
    }

    private fun act(d: Decision.Block, pkg: String) {
        val key = "$pkg|${d.label}"
        val now = SystemClock.uptimeMillis()
        if (key == lastActionKey && now - lastActionAt < REPEAT_MS) return
        lastActionKey = key
        lastActionAt = now
        overlayUp = true

        // 1. Block screen first, as fast as possible.
        val settings = store.current.settings
        // Blocked from the timer or the check: outside Strict Mode it can be undone from the block screen.
        val ownPkg = d.label.removePrefix("quick|").takeIf { d.label.startsWith("quick|") && !store.current.strict.isLocked() }
        val unblock = ownPkg?.let { p -> { worker.post { FocusPrefs.unblock(this, p) }; Unit } }
        main.postAtFrontOfQueue {
            overlay.show(d.reason, settings.blockCountdownSeconds, settings.blockHeadline, settings.showWhy, unblock)
            if (!overlay.isShowing) overlayUp = false
        }
        // 2. One Back inside the app (closes the search or page that matched), then
        // 3. the phone's home screen. The app keeps running and stays in Recents, and nothing
        //    blocked is left behind the block screen, so closing it can't loop.
        if (d.action == Decision.Action.BACK) {
            performGlobalAction(GLOBAL_ACTION_BACK)
            worker.postDelayed({ performGlobalAction(GLOBAL_ACTION_HOME) }, HOME_DELAY_MS)
        } else {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
        store.recordBlock(d.profileId, d.label)
        // Sent to your account (Blocked on the dashboard, your partners' notices), Build 37.
        syncer.post {
            runCatching {
                val name = runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
                BlockReport.add(this, pkg, name, d.reason)
                BlockReport.flush(this)
            }
        }
    }

    /** Hide distractions: one Back out of Shorts, Reels or comments, and nothing else. */
    private fun quietBack(d: Decision.QuietBack, pkg: String) {
        val now = SystemClock.uptimeMillis()
        val key = "$pkg|${d.label}"
        if (key == lastActionKey && now - lastActionAt < QUIET_REPEAT_MS) return
        lastActionKey = key
        lastActionAt = now
        performGlobalAction(GLOBAL_ACTION_BACK)
        store.recordBlock(d.profileId, d.label)
    }

    private fun redirect(root: AccessibilityNodeInfo, d: Decision.RedirectTab) {
        val now = SystemClock.uptimeMillis()
        if (now - lastActionAt < REPEAT_MS) return
        lastActionAt = now
        for (hint in d.tabHints) {
            val target = runCatching { root.findAccessibilityNodeInfosByText(hint) }.getOrNull().orEmpty()
                .firstNotNullOfOrNull { n ->
                    var c: AccessibilityNodeInfo? = n
                    while (c != null && !c.isClickable) c = c.parent
                    c
                }
            if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                store.recordBlock(d.profileId, d.label)
                return
            }
        }
    }

    /** Recents, power menu, notification shade and split screen (Strict Mode › Advanced). */
    private fun handleSystemUi(p: Pending, strict: StrictMode): Boolean {
        if (strict.blockSplitScreen && runCatching { windows.any { it.type == AccessibilityWindowInfo.TYPE_SPLIT_SCREEN_DIVIDER } }.getOrDefault(false)) {
            performGlobalAction(GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN)
            return true
        }
        val cls = p.className.orEmpty()
        val action = when {
            strict.blockRecents && p.windowChange && ("Recents" in cls || "Overview" in cls || "recents" in cls) -> GLOBAL_ACTION_HOME
            strict.blockPowerMenu && p.pkg == SYSTEM_UI && "GlobalActions" in cls -> GLOBAL_ACTION_BACK
            strict.blockNotificationShade && p.pkg == SYSTEM_UI && p.windowChange && p.texts.any { "notification" in it || "quick settings" in it } -> GLOBAL_ACTION_BACK
            else -> return false
        }
        performGlobalAction(action)
        return true
    }

    private fun trackLaunch(pkg: String) {
        if (pkg == lastForeground || pkg in currentEssentials()) return
        lastForeground = pkg
        store.recordLaunch(pkg)
    }

    /** "Warn me 5 min before" for usage limits. */
    private fun warnIfNearLimit(pkg: String) {
        val now = LocalDateTime.now()
        for (p in store.current.profiles) {
            if (p.isPaused()) continue
            val limit = p.conditions.filterIsInstance<Condition.UsageLimit>().firstOrNull() ?: continue
            val warn = limit.warnMinutesBefore ?: continue
            if (now.dayOfWeek.value !in limit.days) continue
            val apps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }
            if (pkg !in apps) continue
            val left = conditions.minutesLeft(p, apps) ?: continue
            if (left in 1..warn) notifier.warn(p, left, perHour = limit.perHour)
        }
    }

    private fun currentEssentials(): Set<String> {
        val now = SystemClock.uptimeMillis()
        if (essentials.isEmpty() || now - essentialsAt > 60_000) {
            essentials = Apps.essentials(this)
            essentialsAt = now
        }
        return essentials
    }

    companion object {
        private const val LIMIT_TICK_MS = 15_000L
        /** Connected and running in this process (the dashboard's permissions card, util/PermissionNudge.kt). */
        @Volatile var connected = false
            private set
        private const val CONTENT_DELAY_MS = 250L
        private const val COUNT_EVERY_MS = 300L
        private const val REELS_SETTLE_MS = 1_000L
        private const val REPEAT_MS = 2000L
        private const val HOME_DELAY_MS = 300L
        private const val QUIET_REPEAT_MS = 800L
        private const val SYNC_MS = 10 * 60_000L
        private const val USAGE_SYNC_MS = 2 * 60_000L
        private const val SYSTEM_UI = "com.android.systemui"
        private const val MAX_TEXTS = 40
        /** The "profile" of this phone's quick blocks and scroll limits, in block stats. */
        private const val FOCUS_ID = "focus"
    }
}
