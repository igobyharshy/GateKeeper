package com.igobyharshy.gatekeeper.timer

import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile

/**
 * The floating timer's decisions, with no Android in them so they can be unit-tested: which app it
 * shows, which number, whether it is allowed to be visible right now.
 */
enum class TimerMode(val id: String) {
    /** Today's time in the app in front. */
    APP("app"),
    /** Today's time on the whole phone. */
    PHONE("phone"),
    /** Time left of the app's daily allowance (falls back to [APP] when the app has none). */
    COUNTDOWN("countdown");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: APP }
}

enum class TimerApps(val id: String) {
    /** Every app. The default. (Older phones kept switched-off apps here; they still count, see [EXCEPT].) */
    ALL("all"),
    /** Every app except the ones you leave out ([TimerSettings.hiddenApps]). Build 50. */
    EXCEPT("except"),
    /** Only the apps switched on ([TimerSettings.onlyApps]). */
    CHOSEN("chosen"),
    /** Only apps a profile gives a daily allowance (and not switched off). */
    LIMITED("limited");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: ALL }
}

enum class TimerFormat(val id: String) {
    /** 1:05:09 */
    CLOCK("clock"),
    /** 1h 05m */
    WORDS("words");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: CLOCK }
}

/** Device-only settings (never synced). A phone that never chose has it on (TimerPrefs, Build 47). */
data class TimerSettings(
    val enabled: Boolean = false,
    val mode: TimerMode = TimerMode.APP,
    val apps: TimerApps = TimerApps.ALL,
    /** How solid the timer is, 30 to 100 percent. */
    val opacityPct: Int = 85,
    /** Text size, 80 to 160 percent. */
    val textPct: Int = 100,
    val format: TimerFormat = TimerFormat.CLOCK,
    /** What "Hide" and a double tap hide it for. */
    val hideMinutes: Int = 5,
    /** Where it sits, in dp from the top-left corner. */
    val xDp: Int = 16,
    val yDp: Int = 160,
    /** Apps switched off (Every app, Apps with a limit; also "Hide in this app" on the timer). */
    val hiddenApps: Set<String> = emptySet(),
    /** Apps switched on (Only apps you choose). */
    val onlyApps: Set<String> = emptySet(),
) {
    /** Whether the person's choice of apps lets the timer show in [pkg] (its limit aside). */
    fun chosen(pkg: String): Boolean = when (apps) {
        TimerApps.CHOSEN -> pkg in onlyApps
        else -> pkg !in hiddenApps
    }

    /** Switch the timer on or off for one app: the same meaning whatever [apps] is. Off in "Every app" makes it "Every app except". */
    fun withApp(pkg: String, on: Boolean): TimerSettings = when (apps) {
        TimerApps.CHOSEN -> copy(onlyApps = if (on) onlyApps + pkg else onlyApps - pkg)
        TimerApps.ALL -> copy(apps = if (on) TimerApps.ALL else TimerApps.EXCEPT, hiddenApps = if (on) hiddenApps - pkg else hiddenApps + pkg)
        else -> copy(hiddenApps = if (on) hiddenApps - pkg else hiddenApps + pkg)
    }

    fun clamped() = copy(
        opacityPct = opacityPct.coerceIn(30, 100),
        textPct = textPct.coerceIn(80, 160),
        hideMinutes = hideMinutes.coerceIn(1, 120),
        xDp = xDp.coerceAtLeast(0),
        yDp = yDp.coerceAtLeast(0),
    )
}

object TimerLogic {

    /** The shortest allowance wins when several profiles give one. [pkgs] are the apps that allowance counts together. */
    data class Allowance(val minutes: Int, val pkgs: Set<String>)

    /**
     * The daily allowance that applies to [pkg] today, or null. Same source as the block: a profile's
     * usage-limit condition, counted over the profile's apps (see ConditionEvaluator). Only profiles
     * that list the app can give it an allowance here; per-hour limits and paused profiles do not count.
     */
    fun allowanceFor(profiles: List<Profile>, pkg: String, dayOfWeek: Int, now: Long): Allowance? {
        var best: Allowance? = null
        for (p in profiles) {
            if (p.isPaused(now) || p.mode != Mode.BLOCK) continue
            val apps = p.items.filterIsInstance<Item.Apps>().flatMap { it.packages }.toSet()
            if (pkg !in apps) continue
            val limit = p.conditions.filterIsInstance<Condition.UsageLimit>()
                .filter { !it.perHour && dayOfWeek in it.days }
                .minByOrNull { it.minutes } ?: continue
            if (best == null || limit.minutes < best.minutes) best = Allowance(limit.minutes, apps)
        }
        return best
    }

    /** Milliseconds left of [allowance] after [usedMs], never below zero. */
    fun leftMs(allowance: Allowance, usedMs: Long): Long = (allowance.minutes * 60_000L - usedMs).coerceAtLeast(0)

    /** The number to show, in milliseconds. [groupMs] is the usage of the allowance's apps together. */
    fun valueMs(mode: TimerMode, appMs: Long, totalMs: Long, allowance: Allowance?, groupMs: Long): Long = when (mode) {
        TimerMode.APP -> appMs
        TimerMode.PHONE -> totalMs
        TimerMode.COUNTDOWN -> if (allowance != null) leftMs(allowance, groupMs) else appMs
    }

    /** "1:05:09" or "1h 05m". Never negative. */
    fun format(ms: Long, format: TimerFormat): String {
        val s = (ms.coerceAtLeast(0)) / 1000
        val h = s / 3600
        val m = (s % 3600) / 60
        val sec = s % 60
        return when (format) {
            TimerFormat.CLOCK -> "%d:%02d:%02d".format(h, m, sec)
            TimerFormat.WORDS -> if (h > 0) "%dh %02dm".format(h, m) else "%dm %02ds".format(m, sec)
        }
    }

    /** What is true right now, gathered by the service. */
    data class Situation(
        val pkg: String?,
        val hasLimit: Boolean,
        val now: Long,
        val hiddenUntil: Long = 0,
        val keyboardOpen: Boolean = false,
        val fullscreen: Boolean = false,
        val locked: Boolean = false,
        val screenOn: Boolean = true,
        /** Gatekeeper's own screens, the phone's bars and launcher, keyboards (InApp.appOf == null). */
        val notAnApp: Boolean = false,
        /** "Show it now" on the settings page: shown anywhere until then, even over Gatekeeper. */
        val previewUntil: Long = 0,
    )

    /**
     * Why the timer is or isn't on screen, in the order the reasons are checked. The settings page
     * shows the last one seen in an app, so a timer that doesn't show says why.
     */
    enum class Why(val id: String) {
        SHOWN("shown"), PREVIEW("preview"), OFF("off"), SCREEN_OFF("screen"), NOT_AN_APP("notAnApp"),
        NOT_CHOSEN("notChosen"), NO_LIMIT("noLimit"), HIDDEN_FOR_A_WHILE("hiddenForAWhile"),
        KEYBOARD("keyboard"), FULLSCREEN("fullscreen"),
    }

    fun why(s: TimerSettings, now: Situation): Why {
        val preview = now.now < now.previewUntil
        return when {
            !now.screenOn || now.locked -> Why.SCREEN_OFF
            preview -> Why.PREVIEW
            !s.enabled -> Why.OFF
            now.pkg == null || now.notAnApp -> Why.NOT_AN_APP
            !s.chosen(now.pkg) -> Why.NOT_CHOSEN
            s.apps == TimerApps.LIMITED && !now.hasLimit -> Why.NO_LIMIT
            now.now < now.hiddenUntil -> Why.HIDDEN_FOR_A_WHILE
            now.keyboardOpen -> Why.KEYBOARD
            now.fullscreen -> Why.FULLSCREEN
            else -> Why.SHOWN
        }
    }

    /** Whether the timer may be on screen. Every reason to stay away is in [why]. */
    fun visible(s: TimerSettings, now: Situation): Boolean = why(s, now).let { it == Why.SHOWN || it == Why.PREVIEW }

    /**
     * Whether the Reels and posts counter may be on screen ([countText] is what it would say, null
     * where nothing counts). Same places as the timer, whatever the timer's own settings.
     */
    fun countVisible(now: Situation, countText: String?): Boolean =
        countText != null && now.screenOn && !now.locked && now.pkg != null && !now.notAnApp &&
            now.now >= now.hiddenUntil && !now.keyboardOpen && !now.fullscreen

    /**
     * Fullscreen video: both system bars hidden. Some phones never give an accessibility overlay the
     * bars at all, so they'd read as hidden everywhere; until a bar has been seen ([barsSeen]) it's never fullscreen.
     */
    fun fullscreen(statusBar: Boolean, navBar: Boolean, barsSeen: Boolean): Boolean = barsSeen && !statusBar && !navBar

    /**
     * Whether a window-state event from Gatekeeper's own package means Gatekeeper is in front. Its
     * overlays (the timer's own window, the check) send these too; only the window actually in use counts.
     */
    fun ownInFront(eventPkg: String, ownPkg: String, activePkg: String?): Boolean = eventPkg != ownPkg || activePkg == ownPkg

    /** What the chip says: the timer, the count, or both ("0:08:42 · 12/30"). */
    fun chipText(timer: String?, count: String?): String = listOfNotNull(timer, count).joinToString(" · ")
}

/**
 * The flow timer's colour (Build 47, the Your Hour look): green while there's room, amber from 70%
 * of the way, red once past it. "The way" is the app's daily allowance when a profile sets one, the
 * check's 30 minutes otherwise, and the scroll limit when one is set: the furthest along wins.
 */
enum class Flow { GREEN, AMBER, RED;
    companion object {
        fun of(fraction: Float?): Flow = when {
            fraction == null || fraction < 0.7f -> GREEN
            fraction < 1f -> AMBER
            else -> RED
        }

        /** A scroll limit is full red at 90% of it (the time and the daily allowance at 100%). */
        const val COUNT_RED_AT = 0.9f

        /** The furthest along of the parts that apply (null: none apply). */
        fun furthest(vararg fractions: Float?): Float? = fractions.filterNotNull().maxOrNull()
    }
}
