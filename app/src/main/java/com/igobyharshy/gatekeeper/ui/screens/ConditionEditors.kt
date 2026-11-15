@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.igobyharshy.gatekeeper.ui.screens

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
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
import com.igobyharshy.gatekeeper.ui.components.ChipInput
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SubScreen
import com.igobyharshy.gatekeeper.ui.components.SwitchRow

@Composable
fun ConditionEditor(vm: AppViewModel, type: String, index: Int, onDone: () -> Unit) {
    val draft by vm.draft.collectAsStateWithLifecycle()
    val existing = draft?.conditions?.getOrNull(index)
    fun save(c: Condition) { vm.putCondition(index, c); onDone() }
    when (type) {
        "time" -> TimeEditor(existing as? Condition.Time, ::save, onDone)
        "usage" -> UsageEditor(existing as? Condition.UsageLimit, ::save, onDone)
        "launch" -> LaunchEditor(existing as? Condition.LaunchCount, ::save, onDone)
        "wifi" -> WifiEditor(existing as? Condition.Wifi, ::save, onDone)
        else -> LaunchedEffect(Unit) { onDone() }
    }
}

@Composable
private fun EditorScaffold(title: String, canSave: Boolean, onBack: () -> Unit, onSave: () -> Unit, content: @Composable () -> Unit) {
    SubScreen(title, onBack, bottomBar = {
        Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            Button(onClick = onSave, enabled = canSave, modifier = Modifier.fillMaxWidth()) { Text("Done") }
        }
    }) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) { content() }
    }
}

@Composable
private fun DaysPicker(days: Set<Int>, onChange: (Set<Int>) -> Unit) {
    SectionHeader("Days")
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Every day" to ALL_DAYS, "Weekdays" to WEEKDAYS, "Weekends" to WEEKEND).forEach { (label, set) ->
                AssistChip(onClick = { onChange(set) }, label = { Text(label) })
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            (1..7).forEach { d ->
                FilterChip(
                    selected = d in days,
                    onClick = { val next = if (d in days) days - d else days + d; if (next.isNotEmpty()) onChange(next) },
                    label = { Text(Describe.dayName(d)) },
                )
            }
        }
    }
}

@Composable
private fun PerSwitch(perHour: Boolean, onChange: (Boolean) -> Unit) {
    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        listOf(false to "Per day", true to "Per hour").forEachIndexed { i, (value, label) ->
            SegmentedButton(selected = perHour == value, onClick = { onChange(value) }, shape = SegmentedButtonDefaults.itemShape(i, 2)) { Text(label) }
        }
    }
}

// Time --------------------------------------------------------------------------------------

@Composable
private fun TimeEditor(initial: Condition.Time?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    var ranges by remember { mutableStateOf(initial?.ranges ?: listOf(TimeRange(9 * 60, 17 * 60))) }
    var days by remember { mutableStateOf(initial?.days ?: WEEKDAYS) }
    // (range index, true = start) of the time being picked.
    var picking by remember { mutableStateOf<Pair<Int, Boolean>?>(null) }

    EditorScaffold("Time", ranges.isNotEmpty(), onBack, { onSave(Condition.Time(ranges, days)) }) {
        SectionHeader("Hours")
        Group {
            ranges.forEachIndexed { i, r ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = { picking = i to true }) { Text(Describe.clock(r.startMinute), style = MaterialTheme.typography.titleLarge) }
                    Text("–")
                    TextButton(onClick = { picking = i to false }) { Text(Describe.clock(r.endMinute), style = MaterialTheme.typography.titleLarge) }
                    if (r.endMinute <= r.startMinute) {
                        Text("next day", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Box(Modifier.weight(1f))
                    if (ranges.size > 1) IconButton(onClick = { ranges = ranges.filterIndexed { j, _ -> j != i } }) { Icon(Icons.Outlined.Close, "Remove") }
                }
            }
            ListRow("Add hours", icon = Icons.Outlined.Add, onClick = { ranges = ranges + TimeRange(18 * 60, 22 * 60) })
        }
        DaysPicker(days) { days = it }
    }

    picking?.let { (i, start) -> key(i, start) {
        val r = ranges[i]
        val minute = if (start) r.startMinute else r.endMinute
        val pickerState = rememberTimePickerState(initialHour = minute / 60, initialMinute = minute % 60, is24Hour = true)
        AlertDialog(
            onDismissRequest = { picking = null },
            text = { TimePicker(state = pickerState) },
            confirmButton = {
                TextButton(onClick = {
                    val m = pickerState.hour * 60 + pickerState.minute
                    ranges = ranges.mapIndexed { j, old -> if (j != i) old else if (start) old.copy(startMinute = m) else old.copy(endMinute = m) }
                    picking = null
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { picking = null }) { Text("Cancel") } },
        )
    } }
}

// Usage limit -------------------------------------------------------------------------------

@Composable
private fun UsageEditor(initial: Condition.UsageLimit?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    var minutes by remember { mutableIntStateOf(initial?.minutes ?: 30) }
    var perHour by remember { mutableStateOf(initial?.perHour ?: false) }
    var days by remember { mutableStateOf(initial?.days ?: ALL_DAYS) }
    var warn by remember { mutableStateOf(initial?.warnMinutesBefore != null) }
    val max = if (perHour) 60 else 240

    EditorScaffold("Usage limit", true, onBack, {
        onSave(Condition.UsageLimit(minutes.coerceAtMost(max), perHour, days, if (warn) 5 else null))
    }) {
        Text(
            Describe.duration(minutes.coerceAtMost(max)),
            style = MaterialTheme.typography.displaySmall,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp),
        )
        Slider(
            value = minutes.coerceAtMost(max).toFloat(),
            onValueChange = { minutes = (it / 5).toInt() * 5 },
            valueRange = 5f..max.toFloat(),
            modifier = Modifier.padding(horizontal = 24.dp),
        )
        PerSwitch(perHour) { perHour = it }
        Text(
            "Blocks once the apps in this profile reach the limit.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 4.dp),
        )
        DaysPicker(days) { days = it }
        SectionHeader("Reminder")
        Group { SwitchRow("Warn 5 minutes before", warn, { warn = it }) }
    }
}

// Launch count ------------------------------------------------------------------------------

@Composable
private fun LaunchEditor(initial: Condition.LaunchCount?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    var opens by remember { mutableIntStateOf(initial?.opens ?: 10) }
    var perHour by remember { mutableStateOf(initial?.perHour ?: false) }
    var days by remember { mutableStateOf(initial?.days ?: ALL_DAYS) }

    EditorScaffold("Launch count", true, onBack, { onSave(Condition.LaunchCount(opens, perHour, days)) }) {
        Text("$opens opens", style = MaterialTheme.typography.displaySmall, modifier = Modifier.padding(horizontal = 24.dp, vertical = 16.dp))
        Slider(
            value = opens.toFloat(),
            onValueChange = { opens = it.toInt().coerceAtLeast(1) },
            valueRange = 1f..50f,
            modifier = Modifier.padding(horizontal = 24.dp),
        )
        PerSwitch(perHour) { perHour = it }
        DaysPicker(days) { days = it }
    }
}

// Wi‑Fi -------------------------------------------------------------------------------------

@Composable
private fun WifiEditor(initial: Condition.Wifi?, onSave: (Condition) -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    var ssids by remember { mutableStateOf(initial?.ssids?.toList().orEmpty()) }
    var refresh by remember { mutableIntStateOf(0) }
    val evaluator = remember { ConditionEvaluator(context, UsageTracker(context)) }
    val current = remember(refresh) { evaluator.currentSsid() }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { refresh++ }

    EditorScaffold("Wi‑Fi", ssids.isNotEmpty(), onBack, { onSave(Condition.Wifi(ssids.toSet())) }) {
        SectionHeader("Current network")
        Group {
            if (current != null) {
                ListRow(current, icon = Icons.Outlined.Wifi, trailing = {
                    if (current !in ssids) TextButton(onClick = { ssids = ssids + current }) { Text("Add") }
                    else Text("Added", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(end = 8.dp))
                })
            } else {
                ListRow(
                    "Network name hidden",
                    subtitle = "Allow location to read it",
                    icon = Icons.Outlined.Wifi,
                    trailing = { TextButton(onClick = { launcher.launch(Manifest.permission.ACCESS_FINE_LOCATION) }) { Text("Allow") } },
                )
            }
        }
        SectionHeader("Networks")
        ChipInput(ssids, { ssids = it }, label = "Wi‑Fi name")
    }
}
