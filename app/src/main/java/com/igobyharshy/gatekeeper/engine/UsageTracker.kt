package com.igobyharshy.gatekeeper.engine

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Foreground time per app, read from UsageStatsManager. Queries are cached for a short time because
 * the accessibility service asks on almost every screen change.
 */
class UsageTracker(context: Context) {

    private val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    private var cacheKey: String? = null
    private var cacheAt = 0L
    private var cache: Map<String, Long> = emptyMap()

    /** Milliseconds each package was in the foreground since the start of today (or this hour). */
    fun foregroundMillis(perHour: Boolean, now: Long = System.currentTimeMillis()): Map<String, Long> {
        val key = if (perHour) "h" else "d"
        if (key == cacheKey && now - cacheAt < CACHE_MS) return cache
        val start = if (perHour) startOfHour() else startOfDay()
        val result = runCatching { compute(start, now) }.getOrDefault(emptyMap())
        cacheKey = key; cacheAt = now; cache = result
        return result
    }

    /** Today's totals computed now, bypassing the cache (the floating timer adds the seconds since). */
    fun freshToday(now: Long = System.currentTimeMillis()): Map<String, Long> =
        runCatching { compute(startOfDay(), now) }.getOrDefault(emptyMap())

    fun minutesUsed(packages: Collection<String>, perHour: Boolean): Long =
        foregroundMillis(perHour).filterKeys { it in packages }.values.sum() / 60_000

    private fun compute(start: Long, end: Long): Map<String, Long> {
        val events = usm.queryEvents(start, end)
        val totals = HashMap<String, Long>()
        val resumedAt = HashMap<String, Long>()
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            when (e.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED -> resumedAt[e.packageName] = e.timeStamp
                UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED -> {
                    val from = resumedAt.remove(e.packageName) ?: continue
                    totals[e.packageName] = (totals[e.packageName] ?: 0L) + (e.timeStamp - from)
                }
            }
        }
        // Apps still open right now.
        resumedAt.forEach { (pkg, from) -> totals[pkg] = (totals[pkg] ?: 0L) + (end - from) }
        return totals
    }

    private fun startOfDay(): Long =
        LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()

    private fun startOfHour(): Long =
        LocalDateTime.now().withMinute(0).withSecond(0).withNano(0)
            .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

    private companion object {
        const val CACHE_MS = 20_000L
    }
}
