package com.igobyharshy.gatekeeper.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.util.UUID

/** A profile is a folder of rules: what it blocks + when it blocks. */
@Serializable
data class Profile(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val mode: Mode = Mode.BLOCK,
    val icon: String = "folder",
    val items: List<Item> = emptyList(),
    /** All conditions must be true at the same time (a single entry = one condition). */
    val conditions: List<Condition> = emptyList(),
    /** null = active. A timestamp = paused until then. Long.MAX_VALUE = until resumed. */
    val pausedUntil: Long? = null,
    val createdAt: Long = System.currentTimeMillis(),
    /** Last change, on whichever device made it (ms). Syncing keeps the newest. */
    val updatedAt: Long = 0,
) {
    fun isPaused(now: Long = System.currentTimeMillis()) = pausedUntil != null && pausedUntil > now
}

@Serializable
enum class Mode {
    /** Block the listed items. */
    BLOCK,

    /** Allow only the listed apps; every other app is blocked. Not compatible with usage/launch limits. */
    ALLOW_ONLY,
}

/** Things a profile can contain. */
@Serializable
sealed interface Item {
    @Serializable
    @SerialName("keywords")
    data class Keywords(
        val words: List<String>,
        val targets: KeywordTargets = KeywordTargets(),
    ) : Item

    @Serializable
    @SerialName("apps")
    data class Apps(val packages: List<String>) : Item

    @Serializable
    @SerialName("websites")
    data class Websites(val entries: List<String>) : Item

    @Serializable
    @SerialName("sections")
    data class Sections(val sections: List<SectionRule>) : Item

    /**
     * Sites and pages from a synced profile (Build 26), matched like the extension does:
     * [field] "domain" or "url", [op] equals / contains / prefix / suffix / regex.
     */
    @Serializable
    @SerialName("sites")
    data class Sites(val rules: List<SiteRule>) : Item

    /** YouTube channels: every name a channel goes by (name, @handle), lower-cased. */
    @Serializable
    @SerialName("channels")
    data class Channels(val names: List<String>) : Item

    /** Reddit communities and users, lower-cased: "r/drama", "u/spez". */
    @Serializable
    @SerialName("communities")
    data class Communities(val names: List<String>) : Item
}

@Serializable
data class SiteRule(val field: String, val op: String, val value: String)

/**
 * Where keywords apply. Groups are on by default; individual apps inside a group
 * can be switched off, and the user can add their own apps.
 */
@Serializable
data class KeywordTargets(
    val browsersOn: Boolean = true,
    val disabledBrowsers: Set<String> = emptySet(),
    val socialOn: Boolean = true,
    val disabledSocial: Set<String> = emptySet(),
    val customApps: Set<String> = emptySet(),
    val disabledCustomApps: Set<String> = emptySet(),
)

@Serializable
data class SectionRule(
    val sectionId: String,
    /** Only used by "home feed" sections: what to do instead of blocking. */
    val redirect: Redirect = Redirect.BLOCK_SCREEN,
)

@Serializable
enum class Redirect {
    BLOCK_SCREEN, OPEN_MESSAGES, OPEN_PROFILE,
    /** Hide distractions (Build 26): no block screen, a quiet Back out of it. */
    QUIET_BACK,
    /** YouTube's home feed → Subscriptions; Twitter's For you → Following. */
    OPEN_SUBSCRIPTIONS, OPEN_FOLLOWING,
}

/** When a profile blocks. */
@Serializable
sealed interface Condition {
    @Serializable
    @SerialName("time")
    data class Time(
        val ranges: List<TimeRange>,
        /** 1 = Monday … 7 = Sunday (java.time.DayOfWeek values). */
        val days: Set<Int> = ALL_DAYS,
    ) : Condition

    @Serializable
    @SerialName("usage_limit")
    data class UsageLimit(
        val minutes: Int,
        val perHour: Boolean = false,
        val days: Set<Int> = ALL_DAYS,
        val warnMinutesBefore: Int? = 5,
    ) : Condition

    @Serializable
    @SerialName("launch_count")
    data class LaunchCount(
        val opens: Int,
        val perHour: Boolean = false,
        val days: Set<Int> = ALL_DAYS,
    ) : Condition

    @Serializable
    @SerialName("wifi")
    data class Wifi(val ssids: Set<String>) : Condition

    /**
     * Reels and posts (17 Dec 2026): true once more than [reels] Reels and Shorts, or more than
     * [posts] feed posts, reached the screen today (0 = that kind has no limit). So "30" allows 30.
     * [counter]: show the count on the floating chip while scrolling (count/Counts.kt).
     */
    @Serializable
    @SerialName("scrolled")
    data class Scrolled(
        val reels: Int = 0,
        val posts: Int = 0,
        /**
         * Reels and posts together (Build 54; stored as "scrolls" since Build 50): one limit across the
         * profile's apps, each Reel, Short and post that reaches the screen counting once (Focus.scrolls).
         * While it's set, [reels] and [posts] are kept (turning it off brings them back) but don't apply.
         */
        val scrolls: Int = 0,
        val days: Set<Int> = ALL_DAYS,
        val counter: Boolean = true,
    ) : Condition {
        /** The Reels limit that applies: none while Reels and posts are counted together. */
        val reelsLimit: Int get() = if (scrolls > 0) 0 else reels
        /** The posts limit that applies: none while Reels and posts are counted together. */
        val postsLimit: Int get() = if (scrolls > 0) 0 else posts
    }
}

/** Minutes since midnight; end may be smaller than start for overnight ranges. */
@Serializable
data class TimeRange(val startMinute: Int, val endMinute: Int)

val ALL_DAYS: Set<Int> = (1..7).toSet()
val WEEKDAYS: Set<Int> = (1..5).toSet()
val WEEKEND: Set<Int> = setOf(6, 7)

/** App-wide Strict Mode, like an app lock. */
@Serializable
data class StrictMode(
    val enabled: Boolean = false,
    val method: UnlockMethod = UnlockMethod.Cooldown(15),
    val settingsProtection: SettingsProtection = SettingsProtection.BYPASS_SCREENS,
    val blockOwnAppInfo: Boolean = true,
    val preventUninstall: Boolean = true,
    val blockRecents: Boolean = false,
    val blockSplitScreen: Boolean = false,
    val blockFloatingWindows: Boolean = false,
    val blockPowerMenu: Boolean = false,
    val blockNotificationShade: Boolean = false,
    /** While unlocked for a short time, rules can be edited; it locks again at this timestamp. */
    val unlockedUntil: Long? = null,
    /** An unlock the user asked for that is waiting on its method (cooldown running, etc.). */
    val pending: PendingUnlock? = null,
    /** Partner unlock: who gets the ask (ids from device_partners). Empty = every partner. */
    val partners: List<String> = emptyList(),
    /** Quick Strict: locked for a set time from a block or wait screen, on top of everything else. */
    val quick: QuickLock? = null,
    /** Only at certain hours: locked during these hours, free outside them (not with a Timer). */
    val hours: StrictHours = StrictHours(),
) {
    /** Quick Strict is running: nothing unlocks early, even when Strict Mode itself is off. */
    fun quickActive(now: Long = System.currentTimeMillis()): Boolean = quick?.active(now) == true

    fun isLocked(now: Long = System.currentTimeMillis()): Boolean {
        if (quickActive(now)) return true
        if (!enabled) return false
        val until = unlockedUntil
        if (until != null && until > now) return false
        if (method !is UnlockMethod.Timer && !hours.covers(now)) return false
        return true
    }

    /** On, and free right now only because it's outside its hours. */
    fun outsideHours(now: Long = System.currentTimeMillis()): Boolean =
        enabled && !quickActive(now) && method !is UnlockMethod.Timer && (unlockedUntil ?: 0L) <= now && !hours.covers(now)

    /** A Timer lock that has run out turns Strict Mode off by itself. */
    fun timerExpired(now: Long = System.currentTimeMillis()) =
        enabled && method is UnlockMethod.Timer && method.lockedUntil in 1..now
}

/**
 * Strict Mode's hours, like the computers' "Only at certain hours". [days] 1 = Monday … 7 = Sunday;
 * [from] and [to] are minutes since midnight; equal means all day, [to] before [from] runs overnight.
 */
@Serializable
data class StrictHours(val on: Boolean = false, val days: Set<Int> = WEEKDAYS, val from: Int = 9 * 60, val to: Int = 18 * 60) {
    fun covers(now: Long): Boolean = !on ||
        covers(java.time.LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(now), java.time.ZoneId.systemDefault()))

    fun covers(t: java.time.LocalDateTime): Boolean {
        if (!on) return true
        val m = t.hour * 60 + t.minute
        val day = t.dayOfWeek.value
        if (day !in days) {
            // An overnight range that started yesterday still counts.
            val yesterday = if (day == 1) 7 else day - 1
            return from > to && m < to && yesterday in days
        }
        if (from == to) return true
        return if (from < to) m >= from && m < to else m >= from || m < to
    }
}

/**
 * A Quick Strict lock. [until] is the wall-clock end (for showing a time and after a restart);
 * within the same boot the end is checked on the elapsed clock, so changing the phone's clock
 * doesn't end it early.
 */
@Serializable
data class QuickLock(val until: Long, val elapsedUntil: Long, val boot: Int) {
    fun active(now: Long = System.currentTimeMillis()): Boolean {
        val bootNow = LockClock.boot()
        return if (boot >= 0 && boot == bootNow) elapsedUntil > LockClock.elapsed() else until > now
    }

    companion object {
        /** A lock of [minutes] starting at [now]. */
        fun of(minutes: Int, now: Long = System.currentTimeMillis()) =
            QuickLock(now + minutes * 60_000L, LockClock.elapsed() + minutes * 60_000L, LockClock.boot())
    }
}

/** Clocks for [QuickLock]; tests replace them. */
object LockClock {
    /** Set at app start from Settings.Global.BOOT_COUNT; -1 = unknown (wall clock only). */
    @Volatile var bootCount: Int = -1
    var elapsed: () -> Long = { android.os.SystemClock.elapsedRealtime() }
    var boot: () -> Int = { bootCount }
}

@Serializable
data class PendingUnlock(val action: UnlockAction, val readyAt: Long)

@Serializable
enum class UnlockAction {
    /** Unlock for AppSettings.unlockAgainMinutes, then lock again by itself. */
    UNLOCK_FOR_A_WHILE,
    TURN_OFF,
}

@Serializable
sealed interface UnlockMethod {
    @Serializable
    @SerialName("cooldown")
    data class Cooldown(val minutes: Int) : UnlockMethod

    /** [minutes] is chosen while Strict Mode is off; [lockedUntil] is set when it turns on. */
    @Serializable
    @SerialName("timer")
    data class Timer(val lockedUntil: Long = 0, val minutes: Int = 120) : UnlockMethod

    @Serializable
    @SerialName("pin")
    data class Pin(val pinHash: String) : UnlockMethod

    @Serializable
    @SerialName("charger")
    data object Charger : UnlockMethod

    /** A partner allows each unlock (Build 35): this phone asks, they answer. */
    @Serializable
    @SerialName("partner")
    data object Partner : UnlockMethod
}

@Serializable
enum class SettingsProtection { OFF, BYPASS_SCREENS, ALL_SETTINGS }

@Serializable
data class AppSettings(
    val onboardingDone: Boolean = false,
    val blockCountdownSeconds: Int = 10,
    val blockHeadline: String = "Gatekeeper kept this closed",
    val showWhy: Boolean = true,
    val mindfulEdits: Boolean = true,
    val discreet: Boolean = true,
    /** Browsers the user made "supported" (NopoX-style, beta). */
    val addedBrowsers: Set<String> = emptySet(),
    val unlockAgainMinutes: Int = 15,
)

/** Everything Gatekeeper persists, stored as one JSON document. */
@Serializable
data class AppState(
    /** Since Build 26 these are the account's profiles (block_sets), synced from the server. */
    val profiles: List<Profile> = emptyList(),
    /** Block adult content (settings.distractions.adult), on every device. */
    val adult: Boolean = false,
    /** Your own profiles from before Build 26, moved to your account once. */
    val migrated: Boolean = false,
    val strict: StrictMode = StrictMode(),
    val settings: AppSettings = AppSettings(),
    val stats: Stats = Stats(),
)

/** Lightweight on-device stats (no content, only counts). */
@Serializable
data class Stats(
    /** "yyyy-MM-dd|profileId|itemLabel" -> count */
    val blocks: Map<String, Int> = emptyMap(),
    /** "yyyy-MM-dd|HH|package" -> opens in that hour */
    val launches: Map<String, Int> = emptyMap(),
)

/** Why the last block happened (shown under "Why was this blocked?"). */
@Serializable
data class BlockReason(
    val profileName: String,
    val matched: String,
    val where: String,
    val kind: Kind,
) {
    @Serializable
    enum class Kind { KEYWORD, APP, WEBSITE, SECTION, USAGE_LIMIT, LAUNCH_COUNT, PROTECTED_SETTING, ALLOW_ONLY, REELS_LIMIT, POSTS_LIMIT, SCROLLS_LIMIT, QUICK_BLOCK }
}
