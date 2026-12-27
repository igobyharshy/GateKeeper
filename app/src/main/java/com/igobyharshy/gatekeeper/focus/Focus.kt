package com.igobyharshy.gatekeeper.focus

import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.engine.InApp
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * While you scroll (Build 47): the phone's own scroll limits, quick blocks and the check every
 * 30 minutes. No Android here, so every rule is unit-tested (FocusTest). Stored on the phone only
 * (focus/FocusPrefs.kt); set from the top of the phone's Blocking page and from the floating timer.
 *
 * - A **scroll limit** is per app: "Reddit, 20 posts a day". Instagram, YouTube, TikTok, Facebook
 *   and Snapchat count Reels (Shorts, videos); Reddit, X, Facebook and Threads count posts (their video feeds too);
 *   any other app counts scrolls (one full swipe of the screen). Past it, the app (for Reels: its
 *   Reels) is blocked until tomorrow, and the block screen says so.
 * - A **quick block** is an app blocked from now until a time: one tap on the floating timer or the
 *   check, never undone while Strict Mode is locked.
 * - The **check** asks "Keep going?" after every [FocusSettings.checkMinutes] in one app.
 */
data class FocusSettings(
    /** The check every [checkMinutes] minutes in the same app. On until turned off. */
    val checkOn: Boolean = true,
    val checkMinutes: Int = 30,
    /** Apps the check leaves alone (besides calls, maps, the camera and Gatekeeper). */
    val checkSkip: Set<String> = emptySet(),
    /** pkg to items a day (0 or missing = no limit). */
    val limits: Map<String, Int> = emptyMap(),
    /** pkg to the time (epoch ms) a quick block ends. */
    val blocks: Map<String, Long> = emptyMap(),
) {

    fun clamped() = copy(
        checkMinutes = checkMinutes.coerceIn(5, 120),
        limits = limits.filterValues { it > 0 }.mapValues { it.value.coerceAtMost(MAX_LIMIT) },
    )

    /** When [pkg]'s quick block ends, or null when it isn't blocked now. */
    fun blockedUntil(pkg: String, now: Long): Long? = blocks[pkg]?.takeIf { it > now }

    /** Quick blocks still running (ended ones are dropped). */
    fun live(now: Long) = copy(blocks = blocks.filterValues { it > now })

    companion object { const val MAX_LIMIT = 9_999 }
}

object Focus {

    /** Apps whose screens Gatekeeper reads item by item (count/Counting.kt); the rest count scrolls. */
    fun reads(pkg: String): Boolean = InApp.appOf(pkg).let {
        it == InApp.App.INSTAGRAM || it == InApp.App.YOUTUBE || it == InApp.App.REDDIT || it == InApp.App.X ||
            it == InApp.App.FACEBOOK || it == InApp.App.THREADS
    }

    /** What a limit counts in [pkg]. */
    fun kindFor(pkg: String): CountKind = when {
        pkg in TIKTOK || InApp.appOf(pkg) == InApp.App.INSTAGRAM || InApp.appOf(pkg) == InApp.App.YOUTUBE -> CountKind.REELS
        InApp.appOf(pkg).let { it == InApp.App.REDDIT || it == InApp.App.X || it == InApp.App.FACEBOOK || it == InApp.App.THREADS } -> CountKind.POSTS
        else -> CountKind.SCROLLS
    }

    /** Nothing but full-screen videos: each scroll is one video. */
    private val TIKTOK = setOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill")

    /** The word for what [kind] counts in [pkg]: "posts", "Reels", "Shorts", "videos", "scrolls". */
    fun word(kind: CountKind, pkg: String?, n: Int = 2): String {
        val one = n == 1
        return when (kind) {
            CountKind.POSTS -> if (one) "post" else "posts"
            CountKind.SCROLLS -> if (one) "Reel or post" else "Reels and posts"
            CountKind.REELS -> when {
                pkg != null && InApp.appOf(pkg) == InApp.App.YOUTUBE -> if (one) "Short" else "Shorts"
                pkg == "com.zhiliaoapp.musically" || pkg == "com.ss.android.ugc.trill" -> if (one) "video" else "videos"
                else -> if (one) "Reel" else "Reels"
            }
        }
    }

    /**
     * What counts toward [pkg]'s limit, from today's counts: Reels for Instagram and YouTube; posts
     * and their video feeds together for Reddit, X, Facebook and Threads; scrolls for every other app. For posts, a
     * full swipe counts at least one post too, so a limit still works when a new version of the app
     * can't be read post by post (Reddit 2026.50 dropped the post ids, Build 49).
     */
    fun used(pkg: String, reels: Int, posts: Int, scrolls: Int): Int = if (!reads(pkg)) scrolls else when (kindFor(pkg)) {
        CountKind.REELS -> reels
        CountKind.POSTS -> maxOf(posts + reels, scrolls)
        CountKind.SCROLLS -> scrolls
    }

    /**
     * What a profile's "Reels and posts together" counts in [pkg]: every Reel, Short and post that
     * reaches the screen (Reddit and X: at least one per swipe). Since Build 54 swipes in other apps
     * no longer count: it's Reels and posts, nothing else.
     */
    fun scrolls(pkg: String, reels: Int, posts: Int, swipes: Int): Int = if (!reads(pkg)) reels + posts else when (kindFor(pkg)) {
        CountKind.POSTS -> maxOf(posts + reels, swipes)
        else -> reels + posts
    }

    /** Why [pkg] is blocked now, or null. [inReels]: the Reels part of the app is on screen. */
    sealed interface Stop {
        data class Quick(val until: Long) : Stop
        data class Limit(val kind: CountKind, val limit: Int) : Stop
    }

    fun stop(s: FocusSettings, pkg: String, used: Int, inReels: Boolean, now: Long): Stop? {
        s.blockedUntil(pkg, now)?.let { return Stop.Quick(it) }
        val limit = s.limits[pkg]?.takeIf { it > 0 } ?: return null
        // The last one allowed stays watchable; the one after it is blocked as it reaches the screen.
        if (used <= limit) return null
        val kind = kindFor(pkg)
        if (!closesApp(pkg, kind) && !inReels) return null
        return Stop.Limit(kind, limit)
    }

    /**
     * Whether reaching [pkg]'s limit closes the whole app. A Reels limit closes only the Reels
     * (messages and the feed stay), except in apps that are nothing but Reels.
     */
    fun closesApp(pkg: String, kind: CountKind = kindFor(pkg)): Boolean = kind != CountKind.REELS || !reads(pkg)

    /**
     * Changes [next] may make to [prev] while Strict Mode is locked: a limit can be added or lowered,
     * the check turned on or made more often, blocks added or made longer. Anything looser keeps its
     * old value.
     */
    fun tightenOnly(prev: FocusSettings, next: FocusSettings): FocusSettings {
        val limits = HashMap(prev.limits)
        for ((pkg, n) in next.limits) { val old = prev.limits[pkg]; if (n > 0 && (old == null || old <= 0 || n < old)) limits[pkg] = n }
        val blocks = HashMap(prev.blocks)
        for ((pkg, until) in next.blocks) if (until > (prev.blocks[pkg] ?: 0L)) blocks[pkg] = until
        return prev.copy(
            checkOn = prev.checkOn || next.checkOn,
            checkMinutes = if (next.checkOn && (!prev.checkOn || next.checkMinutes < prev.checkMinutes)) next.checkMinutes else prev.checkMinutes,
            checkSkip = prev.checkSkip.intersect(next.checkSkip),
            limits = limits,
            blocks = blocks,
        )
    }

    /** The start of tomorrow, where "until tomorrow" ends. */
    fun tomorrow(now: Long, zone: ZoneId = ZoneId.systemDefault()): Long =
        LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()

    /** "until 6:40 PM", "until tomorrow". */
    fun untilWords(until: Long, now: Long, zone: ZoneId = ZoneId.systemDefault()): String {
        if (until >= tomorrow(now, zone)) return "until tomorrow"
        val t = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(until), zone)
        val h = t.hour % 12
        return "until %d:%02d %s".format(if (h == 0) 12 else h, t.minute, if (t.hour < 12) "AM" else "PM")
    }

    // The check --------------------------------------------------------------------------------

    /** Apps the check never interrupts: calls, maps and navigation, the camera, the clock. */
    val NEVER_CHECK = setOf(
        "com.google.android.dialer", "com.android.dialer", "com.samsung.android.dialer", "com.android.incallui",
        "com.google.android.apps.maps", "com.waze", "com.google.android.apps.mapslite", "net.osmand", "net.osmand.plus",
        "com.google.android.GoogleCamera", "com.android.camera", "com.android.camera2", "com.sec.android.app.camera",
        "com.google.android.deskclock", "com.android.deskclock", "com.android.settings",
        "com.google.android.apps.youtube.music",
    )

    fun checks(s: FocusSettings, pkg: String, ownPkg: String): Boolean =
        s.checkOn && !pkg.startsWith(ownPkg) && pkg !in NEVER_CHECK && pkg !in s.checkSkip && InApp.appOf(pkg) != null &&
            !pkg.contains("launcher")
}

/**
 * One app's time in front without a break, for the check. Leaving for less than [GRACE_MS] (a
 * message, a look at the clock) doesn't start it over; longer does. Main thread only.
 */
class FlowSessions(private val graceMs: Long = GRACE_MS) {
    data class Session(val pkg: String, val start: Long, var lastSeen: Long, var due: Long)

    private val sessions = HashMap<String, Session>()

    /** [pkg] is in front at [now]. Returns its session, started now if it's new or the break was long. */
    fun seen(pkg: String, now: Long, everyMs: Long): Session {
        val s = sessions[pkg]
        if (s != null && now - s.lastSeen <= graceMs) { s.lastSeen = now; return s }
        return Session(pkg, now, now, now + everyMs).also { sessions[pkg] = it }
    }

    /** Asks again in [ms] ("5 more minutes"). */
    fun snooze(pkg: String, now: Long, ms: Long) { sessions[pkg]?.let { it.due = now + ms; it.lastSeen = now } }

    /** Left the app on purpose (Close, a block): the next visit starts over. */
    fun end(pkg: String) { sessions.remove(pkg) }

    /** The check's length changed: running sessions follow it. */
    fun every(everyMs: Long) { sessions.values.forEach { it.due = minOf(it.due, it.start + everyMs).coerceAtLeast(it.lastSeen) } }

    fun get(pkg: String): Session? = sessions[pkg]

    companion object { const val GRACE_MS = 2 * 60_000L }
}

/**
 * Counts scrolls in apps no reader understands (Build 47): one scroll is a swipe that moves the
 * screen at least a fifth of its height, or turns a page of a full-screen pager. A burst of scroll
 * events closer than [GAP_MS] is one swipe. Main thread only.
 */
class SwipeCounter(private val screenHeightPx: () -> Int) {
    private var pkg: String? = null
    private var at = 0L
    private var moved = 0
    private var counted = false
    private var lastIndex = -1

    /**
     * One scroll event. [deltaY] is the event's scroll delta (0 when the app doesn't say), [index]
     * the first item on screen (-1 when unknown). Returns true when this event completes a swipe.
     */
    fun scrolled(p: String, now: Long, deltaY: Int, index: Int, deltaX: Int = 0): Boolean {
        // Sideways (a carousel, tabs): not a scroll through the feed.
        if (deltaX != 0 && kotlin.math.abs(deltaX) > kotlin.math.abs(deltaY)) return false
        if (p != pkg) { pkg = p; lastIndex = -1; at = 0L }
        if (now - at > GAP_MS) { moved = 0; counted = false }
        at = now
        moved += kotlin.math.abs(deltaY)
        val turned = index >= 0 && lastIndex >= 0 && index != lastIndex
        if (index >= 0) lastIndex = index
        if (counted) return false
        val far = moved >= screenHeightPx() / 5
        // No delta and no index: the app says only "scrolled". One burst is one swipe.
        val blind = deltaY == 0 && index < 0
        if (far || turned || blind) { counted = true; return true }
        return false
    }

    companion object { const val GAP_MS = 700L }
}
