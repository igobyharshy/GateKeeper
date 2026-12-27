package com.igobyharshy.gatekeeper.engine

import android.app.usage.UsageStatsManager
import android.content.Context
import com.igobyharshy.gatekeeper.cloud.UsageSync
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Time per app for limits, read from UsageStatsManager the way the timeline reads it. Queries are cached for a short time because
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

    private val context = context.applicationContext
    private val counts by lazy { UsageSync.appFilter(this.context) }

    /**
     * Each app's time from [start] to [end], counted exactly as the timeline counts it (Build 52):
     * the same sessions (UsageSync.sessionsOf), so a limit of 30 minutes is 30 minutes on the
     * timeline. A session already going at [start] counts from [start]. What played in the
     * background (music, a video on the lock screen) counts toward the app that played it, never
     * twice with its time in front.
     */
    private fun compute(start: Long, end: Long): Map<String, Long> {
        val found = UsageSync.sessionsOf(UsageSync.events(usm, start - LOOK_BACK_MS, end), end, counts)
        val spans = HashMap<String, MutableList<LongArray>>()
        fun add(pkg: String, s: Long, e: Long) {
            val from = maxOf(s, start)
            val to = minOf(e, end)
            if (to > from) spans.getOrPut(pkg) { ArrayList() } += longArrayOf(from, to)
        }
        (found.done + listOfNotNull(found.open)).forEach { add(it.pkg, it.start, it.end) }
        runCatching { MediaLog.get(context).spans(end) }.getOrDefault(emptyList()).forEach { add(it.pkg, it.start, it.end) }
        return spans.mapValues { (_, l) -> union(l) }
    }

    private fun union(l: List<LongArray>): Long {
        var total = 0L
        var cs = Long.MIN_VALUE
        var ce = Long.MIN_VALUE
        for (p in l.sortedBy { it[0] }) {
            if (p[0] > ce) { if (ce > cs) total += ce - cs; cs = p[0]; ce = p[1] } else ce = maxOf(ce, p[1])
        }
        if (ce > cs) total += ce - cs
        return total
    }

    private fun startOfDay(): Long =
        LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()

    private fun startOfHour(): Long =
        LocalDateTime.now().withMinute(0).withSecond(0).withNano(0)
            .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

    private companion object {
        const val CACHE_MS = 20_000L
        /** Events this far before the start are read too, so an app already open then is seen. */
        const val LOOK_BACK_MS = 6 * 3_600_000L
    }
}
