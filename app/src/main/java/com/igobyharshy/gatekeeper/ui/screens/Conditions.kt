package com.igobyharshy.gatekeeper.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.height
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.engine.ConditionEvaluator
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.model.ALL_DAYS
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.TimeRange
import com.igobyharshy.gatekeeper.model.WEEKDAYS
import com.igobyharshy.gatekeeper.model.WEEKEND
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.AddRow
import com.igobyharshy.gatekeeper.ui.components.ChoiceChips
import com.igobyharshy.gatekeeper.ui.components.DayCircles
import com.igobyharshy.gatekeeper.ui.components.GkCard
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.SmallButton
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions

@Composable
fun ConditionEditor(vm: AppViewModel, type: String, index: Int, onDone: () -> Unit) {
    val draft by vm.draft.collectAsStateWithLifecycle()
    val existing = draft?.conditions?.getOrNull(index)
    fun save(c: Condition) { vm.putCondition(index, c); onDone() }
    when (type) {
        "time" -> TimeEditor(existing as? Condition.Time, ::save, onDone)
        "usage" -> LimitEditor(usage = true, (existing as? Condition.UsageLimit)?.let { Limit(it.minutes, it.perHour, it.days, it.warnMinutesBefore != null) }, onDone) { l ->
            save(Condition.UsageLimit(l.value, l.perHour, l.days, if (l.warn) 5 else null))
        }
        "launch" -> LimitEditor(usage = false, (existing as? Condition.LaunchCount)?.let { Limit(it.opens, it.perHour, it.days, false) }, onDone) { l ->
            save(Condition.LaunchCount(l.value, l.perHour, l.days))
        }
        "wifi" -> WifiEditor(existing as? Condition.Wifi, ::save, onDone)
        else -> LaunchedEffect(Unit) { onDone() }
    }
}

@Composable
private fun DaysSection(days: Set<Int>, presets: Boolean, onChange: (Set<Int>) -> Unit) {
    SectionLabel("On these days")
    if (presets) {
        val preset = listOf(ALL_DAYS, WEEKDAYS, WEEKEND).firstOrNull { it == days }
        ChoiceChips(listOf(ALL_DAYS, WEEKDAYS, WEEKEND), preset, { Describe.days(it) }) { onChange(it) }
    }
    Spacer(Modifier.size(4.dp))
    DayCircles(days, onChange)
}

@Composable
private fun PerSwitch(perHour: Boolean, onChange: (Boolean) -> Unit) {
    SectionLabel("Resets every")
    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
        listOf(false to "Day", true to "Hour").forEachIndexed { i, (value, label) ->
            SegmentedButton(
                selected = perHour == value,
                onClick = { onChange(value) },
                shape = SegmentedButtonDefaults.itemShape(i, 2),
                colors = SegmentedButtonDefaults.colors(
                    activeContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                    activeContentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    inactiveContainerColor = Gk.colors.background,
                ),
            ) { Text(label, style = MaterialTheme.typography.labelLarge) }
        }
    }
}

// Time ------------------------------------------------------------------------------------------------

/** 2g1 · Time: an all-day switch, ranges in AM/PM with a timeline of the day, and days. */
@Composable
private fun TimeEditor(initial: Condition.Time?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    val startAllDay = initial?.ranges?.any { it.startMinute == it.endMinute } == true
    var allDay by remember { mutableStateOf(startAllDay) }
    var ranges by remember { mutableStateOf(initial?.ranges?.filter { it.startMinute != it.endMinute }?.ifEmpty { null } ?: listOf(TimeRange(9 * 60, 17 * 60))) }
    var days by remember { mutableStateOf(initial?.days ?: WEEKDAYS) }
    // (range index, step: 0 = start, 1 = end)
    var picking by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    val shown = if (allDay) listOf(TimeRange(0, 0)) else ranges

    GkScreen(
        title = "Time",
        onNav = onBack,
        action = "Done",
        actionEnabled = allDay || ranges.isNotEmpty(),
        onAction = { onSave(Condition.Time(shown, days)) },
    ) {
        DayTimeline(shown)
        Spacer(Modifier.size(8.dp))
        ListGroup {
            item {
                GkListItem(
                    "All day",
                    leading = { PlainIcon(Icons.Rounded.Schedule) },
                    trailing = { GkSwitch(allDay, { allDay = it }) },
                    onClick = { allDay = !allDay },
                )
            }
        }
        if (!allDay) {
            SectionLabel("Blocked between")
            ListGroup {
                ranges.forEachIndexed { i, r ->
                    item {
                        GkListItem(
                            "${Describe.clock(r.startMinute)} – ${Describe.clock(r.endMinute)}",
                            if (r.endMinute < r.startMinute) "Ends the next day" else null,
                            leading = { PlainIcon(Icons.Rounded.Schedule) },
                            trailing = {
                                if (ranges.size > 1) IconButton(onClick = { ranges = ranges.filterIndexed { j, _ -> j != i } }) {
                                    Icon(Icons.Rounded.Delete, "Remove", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            },
                            onClick = { picking = i to 0 },
                        )
                    }
                }
                item {
                    AddRow("Add time range") {
                        ranges = ranges + TimeRange(18 * 60, 21 * 60)
                        picking = ranges.lastIndex to 0
                    }
                }
            }
        }
        DaysSection(days, presets = true) { days = it }
    }

    picking?.let { (i, step) ->
        key(i, step) {
            val r = ranges[i]
            val minute = if (step == 0) r.startMinute else r.endMinute
            val pickerState = rememberTimePickerState(initialHour = minute / 60, initialMinute = minute % 60, is24Hour = false)
            AlertDialog(
                onDismissRequest = { picking = null },
                title = { Text(if (step == 0) "Starts at" else "Ends at", style = MaterialTheme.typography.labelLarge) },
                text = { TimePicker(state = pickerState) },
                confirmButton = {
                    TextButton(onClick = {
                        val m = pickerState.hour * 60 + pickerState.minute
                        ranges = ranges.mapIndexed { j, old -> if (j != i) old else if (step == 0) old.copy(startMinute = m) else old.copy(endMinute = m) }
                        picking = if (step == 0) i to 1 else null
                    }) { Text(if (step == 0) "Next" else "Done") }
                },
                dismissButton = { TextButton(onClick = { picking = null }) { Text("Cancel") } },
            )
        }
    }
}

/**
 * The day as a line from 12 AM to 12 AM with the blocked parts filled in (like AppBlock's
 * schedule view), plus how long that adds up to.
 */
@Composable
private fun DayTimeline(ranges: List<TimeRange>) {
    val c = MaterialTheme.colorScheme
    val total = Describe.coveredMinutes(ranges)
    GkCard(radius = 24.dp) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                if (total >= 24 * 60) "Blocks all day" else "Blocks for ${Describe.durationLong(total)} a day",
                style = MaterialTheme.typography.titleMedium,
            )
            Canvas(Modifier.fillMaxWidth().height(16.dp)) {
                val r = CornerRadius(size.height / 2, size.height / 2)
                drawRoundRect(c.surfaceContainerHighest, cornerRadius = r)
                val day = 24f * 60f
                fun seg(from: Int, to: Int) {
                    val x0 = size.width * from / day
                    val x1 = size.width * to / day
                    drawRoundRect(c.primary, topLeft = Offset(x0, 0f), size = Size((x1 - x0).coerceAtLeast(size.height), size.height), cornerRadius = r)
                }
                for (t in ranges) {
                    when {
                        t.startMinute == t.endMinute -> seg(0, 24 * 60)
                        t.startMinute < t.endMinute -> seg(t.startMinute, t.endMinute)
                        else -> { seg(t.startMinute, 24 * 60); seg(0, t.endMinute) }
                    }
                }
                // Quarter-day ticks.
                for (q in 1..3) {
                    val x = size.width * q / 4f
                    drawLine(c.surface.copy(alpha = 0.7f), Offset(x, 0f), Offset(x, size.height), strokeWidth = 2f)
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                listOf("12 AM", "6 AM", "12 PM", "6 PM", "12 AM").forEach {
                    Text(it, style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
                }
            }
        }
    }
}

// Usage limit / launch count ----------------------------------------------------------------------------

private data class Limit(val value: Int, val perHour: Boolean, val days: Set<Int>, val warn: Boolean)

/** 2g2 · Usage limit (minutes) and 2g3 · Launch count (opens) share this layout. */
@Composable
private fun LimitEditor(usage: Boolean, initial: Limit?, onBack: () -> Unit, onSave: (Limit) -> Unit) {
    val context = LocalContext.current
    var value by remember { mutableIntStateOf(initial?.value ?: if (usage) 45 else 5) }
    var perHour by remember { mutableStateOf(initial?.perHour ?: false) }
    var days by remember { mutableStateOf(initial?.days ?: ALL_DAYS) }
    var warn by remember { mutableStateOf(initial?.warn ?: true) }
    var custom by remember { mutableStateOf(false) }
    val notify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> if (!granted) warn = false }
    val step = if (usage) 5 else 1
    val max = when {
        usage && perHour -> 60
        usage -> 12 * 60
        perHour -> 30
        else -> 200
    }
    val shown = value.coerceIn(step, max)

    GkScreen(
        title = if (usage) "Usage limit" else "Launch count",
        onNav = onBack,
        action = "Done",
        onAction = { onSave(Limit(shown, perHour, days, warn)) },
    ) {
        GkCard(radius = 28.dp) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 40.dp), verticalAlignment = Alignment.CenterVertically) {
                FilledTonalIconButton(onClick = { value = (shown - step).coerceAtLeast(step) }, modifier = Modifier.size(56.dp)) {
                    Icon(Icons.Rounded.Remove, "Less")
                }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (usage) Describe.duration(shown) else Describe.count(shown, "open"), style = MaterialTheme.typography.displayMedium)
                    Text("shared by all apps", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                FilledTonalIconButton(onClick = { value = (shown + step).coerceAtMost(max) }, modifier = Modifier.size(56.dp)) {
                    Icon(Icons.Rounded.Add, "More")
                }
            }
        }
        if (usage) {
            Spacer(Modifier.size(4.dp))
            val presets = if (perHour) listOf(10, 20, 30) else listOf(30, 45, 60)
            ChoiceChips(presets + -1, if (shown in presets) shown else -1, { if (it < 0) "Custom" else Describe.duration(it) }) {
                if (it < 0) custom = true else value = it
            }
        }
        PerSwitch(perHour) { perHour = it }
        DaysSection(days, presets = false) { days = it }
        if (usage) {
            Spacer(Modifier.size(8.dp))
            ListGroup {
                item {
                    GkListItem(
                        "Warn me 5 min before",
                        leading = { PlainIcon(Icons.Rounded.Notifications) },
                        trailing = {
                            GkSwitch(warn, { on ->
                                warn = on
                                val perm = Permissions.runtimePermission(Permission.NOTIFICATIONS)
                                if (on && perm != null && !Permissions.granted(context, Permission.NOTIFICATIONS)) notify.launch(perm)
                            })
                        },
                    )
                }
            }
        }
    }

    if (custom) {
        var text by remember { mutableStateOf("$shown") }
        AlertDialog(
            onDismissRequest = { custom = false },
            title = { Text("Minutes") },
            text = {
                OutlinedTextField(
                    value = text,
                    onValueChange = { v -> if (v.length <= 3 && v.all { it.isDigit() }) text = v },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { text.toIntOrNull()?.let { value = it.coerceIn(1, max) }; custom = false }),
                )
            },
            confirmButton = { TextButton(onClick = { text.toIntOrNull()?.let { value = it.coerceIn(1, max) }; custom = false }) { Text("Set") } },
            dismissButton = { TextButton(onClick = { custom = false }) { Text("Cancel") } },
        )
    }
}

// Wi‑Fi -----------------------------------------------------------------------------------------------------

/** 2g5 · Wi‑Fi networks. */
@Composable
private fun WifiEditor(initial: Condition.Wifi?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    var networks by remember { mutableStateOf(initial?.ssids?.toList().orEmpty()) }
    var chosen by remember { mutableStateOf(initial?.ssids.orEmpty()) }
    var text by remember { mutableStateOf("") }
    var refresh by remember { mutableIntStateOf(0) }
    val key = resumeKey()
    val evaluator = remember { ConditionEvaluator(context, UsageTracker(context)) }
    val current = remember(key, refresh) { evaluator.currentSsid() }
    val hasLocation = remember(key, refresh) { Permissions.granted(context, Permission.LOCATION) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { refresh++ }
    val list = (listOfNotNull(current) + networks).distinct()

    fun add() {
        val name = text.trim()
        if (name.isNotEmpty()) { networks = networks + name; chosen = chosen + name }
        text = ""
    }

    GkScreen(title = "Wi‑Fi", onNav = onBack, action = "Done", actionEnabled = chosen.isNotEmpty(), onAction = { onSave(Condition.Wifi(chosen)) }) {
        Hint("Blocks while you're connected to these.", Modifier.padding(bottom = 8.dp))
        ListGroup {
            list.forEach { ssid ->
                item {
                    val on = ssid in chosen
                    GkListItem(
                        ssid,
                        if (ssid == current) "Connected" else null,
                        leading = { PlainIcon(Icons.Rounded.Wifi) },
                        trailing = { Checkbox(checked = on, onCheckedChange = { chosen = if (it) chosen + ssid else chosen - ssid }) },
                        onClick = { chosen = if (on) chosen - ssid else chosen + ssid },
                    )
                }
            }
        }
        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            label = { Text("Add a network") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { add() }),
            trailingIcon = { IconButton(onClick = ::add, enabled = text.isNotBlank()) { Icon(Icons.Rounded.Add, "Add") } },
        )
        if (!hasLocation) {
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Hint("Android needs location access to read Wi‑Fi names.", Modifier.weight(1f))
                SmallButton("Allow", { launcher.launch(android.Manifest.permission.ACCESS_FINE_LOCATION) }, filled = false)
            }
        }
    }
}
