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
    /** Only apps a profile gives a daily allowance. */
    LIMITED("limited"),
    ALL("all");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: LIMITED }
}

enum class TimerFormat(val id: String) {
    /** 1:05:09 */
    CLOCK("clock"),
    /** 1h 05m */
    WORDS("words");

    companion object { fun of(id: String?) = entries.firstOrNull { it.id == id } ?: CLOCK }
}

/** Device-only settings (never synced). Off until the person turns it on. */
data class TimerSettings(
    val enabled: Boolean = false,
    val mode: TimerMode = TimerMode.APP,
    val apps: TimerApps = TimerApps.LIMITED,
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
    /** Packages where "Hide in this app" was chosen. */
    val hiddenApps: Set<String> = emptySet(),
) {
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
    )

    /** Whether the timer may be on screen. Every reason to stay away is listed here. */
    fun visible(s: TimerSettings, now: Situation): Boolean = when {
        !s.enabled -> false
        !now.screenOn || now.locked -> false
        now.pkg == null || now.notAnApp -> false
        now.pkg in s.hiddenApps -> false
        now.now < now.hiddenUntil -> false
        now.keyboardOpen || now.fullscreen -> false
        s.apps == TimerApps.LIMITED && !now.hasLimit -> false
        else -> true
    }
}
