package com.igobyharshy.gatekeeper.engine

import android.content.Context
import android.net.wifi.WifiManager
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Stats
import com.igobyharshy.gatekeeper.model.TimeRange
import java.time.LocalDateTime

/** Answers "is this profile blocking right now?" for the profile's conditions. */
class ConditionEvaluator(
    private val context: Context,
    private val usage: UsageTracker,
    /** Reels or posts that reached the screen today in these apps (count/Counts.kt). */
    private val counted: (Collection<String>, CountKind) -> Int = { _, _ -> 0 },
) {

    /** Why a profile is active: which condition made it so (used for the block reason). */
    enum class Trigger { ALWAYS, TIME, USAGE_LIMIT, LAUNCH_COUNT, WIFI, REELS, POSTS, SCROLLS }

    /**
     * Returns the trigger if every condition is true, or null if the profile is not blocking.
     * [pkgs] are the apps the limit counts: the profile's apps, or the current app.
     */
    fun evaluate(profile: Profile, pkgs: Collection<String>, stats: Stats, now: LocalDateTime = LocalDateTime.now()): Trigger? {
        if (profile.conditions.isEmpty()) return Trigger.ALWAYS
        var trigger = Trigger.ALWAYS
        for (c in profile.conditions) {
            val ok = when (c) {
                is Condition.Time -> now.dayOfWeek.value in c.days && c.ranges.any { inRange(it, now) }
                is Condition.UsageLimit -> now.dayOfWeek.value in c.days && usage.minutesUsed(pkgs, c.perHour) >= c.minutes
                is Condition.LaunchCount -> now.dayOfWeek.value in c.days && launches(stats, pkgs, c.perHour, now) >= c.opens
                is Condition.Wifi -> currentSsid()?.let { it in c.ssids } == true
                is Condition.Scrolled -> now.dayOfWeek.value in c.days && scrolledOver(c, pkgs) != null
            }
            if (!ok) return null
            trigger = when (c) {
                is Condition.UsageLimit -> Trigger.USAGE_LIMIT
                is Condition.LaunchCount -> Trigger.LAUNCH_COUNT
                is Condition.Time -> if (trigger == Trigger.ALWAYS) Trigger.TIME else trigger
                is Condition.Wifi -> if (trigger == Trigger.ALWAYS) Trigger.WIFI else trigger
                is Condition.Scrolled -> scrolledOver(c, pkgs) ?: trigger
            }
        }
        return trigger
    }

    /** Minutes left before a usage limit kicks in, or null if the profile has none. */
    fun minutesLeft(profile: Profile, pkgs: Collection<String>): Long? {
        val limit = profile.conditions.filterIsInstance<Condition.UsageLimit>().firstOrNull() ?: return null
        return (limit.minutes - usage.minutesUsed(pkgs, limit.perHour)).coerceAtLeast(0)
    }

    /** Which of a Reels-and-posts limit is past (Reels first), or null while both are within it. */
    private fun scrolledOver(c: Condition.Scrolled, pkgs: Collection<String>): Trigger? = when {
        c.scrolls > 0 && counted(pkgs, CountKind.SCROLLS) > c.scrolls -> Trigger.SCROLLS
        c.reelsLimit > 0 && counted(pkgs, CountKind.REELS) > c.reelsLimit -> Trigger.REELS
        c.postsLimit > 0 && counted(pkgs, CountKind.POSTS) > c.postsLimit -> Trigger.POSTS
        else -> null
    }

    private fun inRange(r: TimeRange, now: LocalDateTime): Boolean {
        val m = now.hour * 60 + now.minute
        if (r.startMinute == r.endMinute) return true // all day
        return if (r.startMinute < r.endMinute) m >= r.startMinute && m < r.endMinute
        else m >= r.startMinute || m < r.endMinute // overnight, e.g. 22:00–07:00
    }

    private fun launches(stats: Stats, pkgs: Collection<String>, perHour: Boolean, now: LocalDateTime): Int {
        val day = now.toLocalDate().toString()
        val hour = "%02d".format(now.hour)
        return stats.launches.entries.sumOf { (key, count) ->
            val parts = key.split('|')
            if (parts.size != 3 || parts[0] != day || parts[2] !in pkgs) 0
            else if (perHour && parts[1] != hour) 0
            else count
        }
    }

    /** Needs location permission on Android 8.1+; returns null when unknown. */
    @Suppress("DEPRECATION")
    fun currentSsid(): String? {
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return null
        val ssid = runCatching { wifi.connectionInfo?.ssid }.getOrNull() ?: return null
        if (ssid == "<unknown ssid>" || ssid.isBlank()) return null
        return ssid.removePrefix("\"").removeSuffix("\"")
    }
}
