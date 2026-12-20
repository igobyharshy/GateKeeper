package com.igobyharshy.gatekeeper.ui

import android.content.Context
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.HourglassBottom
import androidx.compose.material.icons.rounded.Label
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.TouchApp
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material.icons.rounded.Swipe
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.ALL_DAYS
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.TimeRange
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.model.WEEKDAYS
import com.igobyharshy.gatekeeper.model.WEEKEND
import com.igobyharshy.gatekeeper.util.Apps
import java.time.LocalDateTime

/** Short, one-line copy for items, conditions and profile status. */
object Describe {

    // Items ----------------------------------------------------------------------------------

    fun itemTitle(i: Item) = when (i) {
        is Item.Keywords -> "Keywords"
        is Item.Apps -> "Apps"
        is Item.Websites -> "Websites"
        is Item.Sections -> "App sections"
        is Item.Sites -> "Websites"
        is Item.Channels -> "YouTube channels"
        is Item.Communities -> "Reddit"
    }

    fun itemIcon(i: Item): ImageVector = typeIcon(itemType(i))

    fun typeIcon(type: String): ImageVector = when (type) {
        "keywords" -> Icons.Rounded.Label
        "apps" -> Icons.Rounded.Apps
        "websites" -> Icons.Rounded.Public
        "sections" -> Icons.Rounded.VideoLibrary
        else -> Icons.Rounded.Folder
    }

    /** Container / content colours per item type, as in the "Add item" sheet. */
    fun typeColors(type: String, c: ColorScheme): Pair<Color, Color> = when (type) {
        "keywords" -> c.primaryContainer to c.onPrimaryContainer
        "apps" -> c.tertiaryContainer to c.onTertiaryContainer
        "websites" -> c.secondaryContainer to c.onSecondaryContainer
        "sections" -> c.errorContainer to c.onErrorContainer
        else -> c.surfaceContainerHigh to c.onSurfaceVariant
    }

    fun itemType(i: Item) = when (i) {
        is Item.Keywords -> "keywords"
        is Item.Apps -> "apps"
        is Item.Websites -> "websites"
        is Item.Sections -> "sections"
        is Item.Sites -> "websites"
        is Item.Channels -> "channels"
        is Item.Communities -> "communities"
    }

    fun itemSummary(context: Context, i: Item): String = when (i) {
        is Item.Keywords -> count(i.words.size, "keyword")
        is Item.Apps -> names(i.packages.map { Apps.label(context, it) })
        is Item.Websites -> when {
            "*" in i.entries -> "All websites"
            i.entries.size == 1 -> i.entries.first()
            else -> count(i.entries.size, "website")
        }
        is Item.Sections -> names(i.sections.mapNotNull { Catalog.section(it.sectionId)?.let { d -> "${d.appName} ${d.name}" } })
        is Item.Sites -> count(i.rules.size, "website")
        is Item.Channels -> count(i.names.size, "channel name")
        is Item.Communities -> count(i.names.size, "community")
    }

    /** "6 keywords · 1 website · 1 section" on profile cards. */
    fun profileContents(context: Context, p: Profile): String {
        if (p.items.isEmpty()) return "Nothing added yet"
        if (p.items.size == 1) return itemSummary(context, p.items.first())
        return p.items.joinToString(" · ") { i ->
            when (i) {
                is Item.Keywords -> count(i.words.size, "keyword")
                is Item.Apps -> count(i.packages.size, "app")
                is Item.Websites -> if ("*" in i.entries) "all websites" else count(i.entries.size, "website")
                is Item.Sections -> count(i.sections.size, "section")
                is Item.Sites -> count(i.rules.size, "website")
                is Item.Channels -> count(i.names.size, "channel name")
                is Item.Communities -> count(i.names.size, "community")
            }
        }
    }

    fun profileType(p: Profile): String = p.items.firstOrNull()?.let(::itemType) ?: "folder"

    // Conditions -----------------------------------------------------------------------------

    fun conditionTitle(c: Condition) = when (c) {
        is Condition.Time -> "Time"
        is Condition.UsageLimit -> "Usage limit"
        is Condition.LaunchCount -> "Launch count"
        is Condition.Wifi -> "Wi‑Fi"
        is Condition.Scrolled -> if (c.scrolls > 0 && c.reels == 0 && c.posts == 0) "Scrolls a day" else "Reels and posts"
    }

    fun conditionIcon(c: Condition): ImageVector = when (c) {
        is Condition.Time -> Icons.Rounded.Schedule
        is Condition.UsageLimit -> Icons.Rounded.HourglassBottom
        is Condition.LaunchCount -> Icons.Rounded.TouchApp
        is Condition.Wifi -> Icons.Rounded.Wifi
        is Condition.Scrolled -> Icons.Rounded.Swipe
    }

    fun conditionSummary(c: Condition): String = when (c) {
        is Condition.Time -> if (isAllDay(c)) "All day, ${days(c.days).lowercase()}" else "${days(c.days)} · ${ranges(c.ranges)}"
        is Condition.UsageLimit -> "${duration(c.minutes)} ${per(c.perHour)}" + daysSuffix(c.days)
        is Condition.LaunchCount -> "${count(c.opens, "open")} ${per(c.perHour)}" + daysSuffix(c.days)
        is Condition.Wifi -> names(c.ssids.toList())
        is Condition.Scrolled -> scrolled(c) + daysSuffix(c.days)
    }

    /** "50 scrolls, 30 Reels a day". */
    fun scrolled(c: Condition.Scrolled): String =
        listOfNotNull(
            c.scrolls.takeIf { it > 0 }?.let { "$it scrolls" }, c.reels.takeIf { it > 0 }?.let { "$it Reels" }, c.posts.takeIf { it > 0 }?.let { "$it posts" },
        ).joinToString(", ") + " a day"


    /** Short text for the chip on a profile card. */
    fun whenChip(p: Profile): String {
        if (p.conditions.isEmpty()) return "All day"
        val c = p.conditions.first()
        return when (c) {
            is Condition.Time -> if (isAllDay(c)) "All day" else ranges(c.ranges)
            is Condition.UsageLimit -> "${duration(c.minutes)} ${per(c.perHour)}"
            is Condition.LaunchCount -> "${count(c.opens, "open")} ${per(c.perHour)}"
            is Condition.Wifi -> "On ${names(c.ssids.toList())}"
            is Condition.Scrolled -> scrolled(c)
        } + if (p.conditions.size > 1) " +${p.conditions.size - 1}" else ""
    }

    fun isPausedForever(p: Profile) = p.pausedUntil == Long.MAX_VALUE

    fun modeLabel(m: Mode) = if (m == Mode.ALLOW_ONLY) "Allow only these" else "Block these"

    private fun isAllDay(c: Condition.Time) = c.ranges.any { it.startMinute == it.endMinute || (it.startMinute == 0 && it.endMinute >= 24 * 60 - 1) }

    private fun per(hour: Boolean) = if (hour) "an hour" else "a day"

    private fun daysSuffix(d: Set<Int>) = if (d == ALL_DAYS) "" else " · ${days(d)}"

    fun ranges(r: List<TimeRange>) = r.joinToString(", ") { "${clock(it.startMinute)} – ${clock(it.endMinute)}" }

    // Strict Mode ----------------------------------------------------------------------------

    /** Strict Mode's hours: "9:00 AM to 6:00 PM, overnight, Weekdays". */
    fun strictHours(h: com.igobyharshy.gatekeeper.model.StrictHours): String =
        (if (h.from == h.to) "All day" else "${clock(h.from)} to ${clock(h.to)}${if (h.from > h.to) ", overnight" else ""}") + ", " + days(h.days)

    fun method(m: UnlockMethod): String = when (m) {
        is UnlockMethod.Cooldown -> "Cooldown · ${duration(m.minutes)}"
        is UnlockMethod.Timer -> "Timer · ${duration(m.minutes)}"
        is UnlockMethod.Pin -> "PIN"
        UnlockMethod.Charger -> "Charger"
        UnlockMethod.Partner -> "A partner"
    }

    // Formatting -----------------------------------------------------------------------------

    /** 12-hour clock: "9:00 AM", "12:30 PM". */
    fun clock(minute: Int): String {
        val h = (minute / 60) % 24
        val m = minute % 60
        val h12 = if (h % 12 == 0) 12 else h % 12
        return "%d:%02d %s".format(h12, m, if (h < 12) "AM" else "PM")
    }

    /** Minutes a day the ranges cover (overnight ranges wrap; equal start and end means all day). */
    fun coveredMinutes(ranges: List<TimeRange>): Int {
        val day = BooleanArray(24 * 60)
        for (r in ranges) {
            if (r.startMinute == r.endMinute) return 24 * 60
            var m = r.startMinute
            while (m != r.endMinute) { day[m] = true; m = (m + 1) % (24 * 60) }
        }
        return day.count { it }
    }

    fun clockAt(millis: Long): String {
        val t = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(millis), java.time.ZoneId.systemDefault())
        return clock(t.hour * 60 + t.minute)
    }

    /** "4:35 PM" today, "Sat 4:35 PM" on another day. */
    fun whenAt(millis: Long): String {
        val zone = java.time.ZoneId.systemDefault()
        val t = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(millis), zone)
        val today = java.time.LocalDate.now(zone)
        return if (t.toLocalDate() == today) clockAt(millis) else "${dayName(t.dayOfWeek.value)} ${clockAt(millis)}"
    }

    fun duration(minutes: Int): String = when {
        minutes < 60 -> "$minutes min"
        minutes % 60 == 0 -> if (minutes == 60) "1 hour" else "${minutes / 60} hours"
        else -> "${minutes / 60} h ${minutes % 60} min"
    }

    /** "15 minutes", "1 hour" — for sentences. */
    fun durationLong(minutes: Int): String = when {
        minutes < 60 -> count(minutes, "minute")
        minutes % 60 == 0 -> count(minutes / 60, "hour")
        else -> "${count(minutes / 60, "hour")} ${count(minutes % 60, "minute")}"
    }

    fun usage(millis: Long): String {
        val m = millis / 60_000
        return if (m >= 60) "${m / 60} h ${m % 60} m today" else "$m m today"
    }

    fun countdown(ms: Long): String {
        val s = (ms / 1000).coerceAtLeast(0)
        return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, (s % 3600) / 60, s % 60) else "%d:%02d".format(s / 60, s % 60)
    }

    private val DAY_NAMES = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    fun dayName(d: Int) = DAY_NAMES[(d - 1).coerceIn(0, 6)]

    fun days(d: Set<Int>): String = when (d) {
        ALL_DAYS -> "Every day"
        WEEKDAYS -> "Weekdays"
        WEEKEND -> "Weekend"
        else -> d.sorted().joinToString(", ") { dayName(it) }
    }

    fun count(n: Int, noun: String) = "$n ${if (n == 1) noun else noun + "s"}"

    fun names(values: List<String>): String = when (values.size) {
        0 -> "None"
        1, 2 -> values.joinToString(", ")
        else -> "${values.take(2).joinToString(", ")} +${values.size - 2}"
    }
}
