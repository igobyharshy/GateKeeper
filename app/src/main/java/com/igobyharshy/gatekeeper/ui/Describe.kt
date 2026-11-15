package com.igobyharshy.gatekeeper.ui

import android.content.Context
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.HourglassEmpty
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.TextFields
import androidx.compose.material.icons.outlined.TouchApp
import androidx.compose.material.icons.outlined.ViewCarousel
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.ui.graphics.vector.ImageVector
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.ALL_DAYS
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.WEEKDAYS
import com.igobyharshy.gatekeeper.model.WEEKEND
import com.igobyharshy.gatekeeper.util.Apps
import java.text.DateFormat
import java.util.Date

/** Short, one-line copy for items, conditions and profile status. */
object Describe {

    fun itemTitle(i: Item) = when (i) {
        is Item.Keywords -> "Keywords"
        is Item.Apps -> "Apps"
        is Item.Websites -> "Websites"
        is Item.Sections -> "App sections"
    }

    fun itemIcon(i: Item): ImageVector = when (i) {
        is Item.Keywords -> Icons.Outlined.TextFields
        is Item.Apps -> Icons.Outlined.Apps
        is Item.Websites -> Icons.Outlined.Language
        is Item.Sections -> Icons.Outlined.ViewCarousel
    }

    fun itemSummary(context: Context, i: Item): String = when (i) {
        is Item.Keywords -> list(i.words)
        is Item.Apps -> list(i.packages.map { Apps.label(context, it) })
        is Item.Websites -> if ("*" in i.entries) "All websites" else list(i.entries)
        is Item.Sections -> list(i.sections.mapNotNull { Catalog.section(it.sectionId)?.let { d -> "${d.appName} ${d.name}" } })
    }

    fun conditionTitle(c: Condition) = when (c) {
        is Condition.Time -> "Time"
        is Condition.UsageLimit -> "Usage limit"
        is Condition.LaunchCount -> "Launch count"
        is Condition.Wifi -> "Wi‑Fi"
    }

    fun conditionIcon(c: Condition): ImageVector = when (c) {
        is Condition.Time -> Icons.Outlined.Schedule
        is Condition.UsageLimit -> Icons.Outlined.HourglassEmpty
        is Condition.LaunchCount -> Icons.Outlined.TouchApp
        is Condition.Wifi -> Icons.Outlined.Wifi
    }

    fun conditionSummary(c: Condition): String = when (c) {
        is Condition.Time -> c.ranges.joinToString(", ") { "${clock(it.startMinute)}–${clock(it.endMinute)}" } + " · " + days(c.days)
        is Condition.UsageLimit -> "${duration(c.minutes)} ${if (c.perHour) "per hour" else "per day"} · ${days(c.days)}"
        is Condition.LaunchCount -> "${c.opens} opens ${if (c.perHour) "per hour" else "per day"} · ${days(c.days)}"
        is Condition.Wifi -> list(c.ssids.toList())
    }

    fun profileStatus(p: Profile, now: Long = System.currentTimeMillis()): String {
        val until = p.pausedUntil
        if (until != null && until > now) {
            return if (until == Long.MAX_VALUE) "Paused" else "Paused until ${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(until))}"
        }
        if (p.items.isEmpty()) return "Nothing added yet"
        val mode = if (p.mode == Mode.ALLOW_ONLY) "Allow only" else null
        val whenText = if (p.conditions.isEmpty()) "Always on" else p.conditions.joinToString(" + ") { conditionTitle(it) }
        return listOfNotNull(mode, whenText).joinToString(" · ")
    }

    fun clock(minute: Int): String = "%02d:%02d".format((minute / 60) % 24, minute % 60)

    fun duration(minutes: Int): String = when {
        minutes < 60 -> "$minutes min"
        minutes % 60 == 0 -> "${minutes / 60} h"
        else -> "${minutes / 60} h ${minutes % 60} min"
    }

    private val DAY_NAMES = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    fun dayName(d: Int) = DAY_NAMES[(d - 1).coerceIn(0, 6)]

    fun days(d: Set<Int>): String = when (d) {
        ALL_DAYS -> "Every day"
        WEEKDAYS -> "Weekdays"
        WEEKEND -> "Weekends"
        else -> d.sorted().joinToString(", ") { dayName(it) }
    }

    private fun list(values: List<String>): String = when (values.size) {
        0 -> "None"
        1, 2 -> values.joinToString(", ")
        else -> "${values.take(2).joinToString(", ")} +${values.size - 2}"
    }
}
