package com.igobyharshy.gatekeeper.ui.screens

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.model.StrictHours
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.BigTonalButton
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import com.igobyharshy.gatekeeper.ui.components.ListGroup

private val LETTERS = listOf("M", "T", "W", "T", "F", "S", "S")
private val NAMES = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")

/**
 * "Only at certain hours", as on computers: locked during these hours, free outside them.
 * Each change saves as it's made; Done only closes.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StrictHoursSheet(hours: StrictHours, onChange: (StrictHours) -> Unit, onDismiss: () -> Unit) {
    var picking by remember { mutableStateOf<Boolean?>(null) } // true: From, false: To
    val c = MaterialTheme.colorScheme
    GkSheet(onDismiss, "Only at certain hours", "Locked during these hours, free outside them.") {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Only at certain hours", style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            GkSwitch(hours.on, { onChange(hours.copy(on = it)) })
        }
        if (hours.on) {
            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                (1..7).forEach { d ->
                    val on = d in hours.days
                    Box(
                        Modifier.size(44.dp).clip(CircleShape)
                            .then(if (on) Modifier.background(c.primary) else Modifier.border(1.dp, c.outline, CircleShape))
                            // The last day stays: hours on no day would never lock.
                            .toggleable(on, enabled = !(on && hours.days.size == 1), role = Role.Checkbox) {
                                onChange(hours.copy(days = if (on) hours.days - d else hours.days + d))
                            }
                            .semantics { contentDescription = NAMES[d - 1] },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(LETTERS[d - 1], style = MaterialTheme.typography.labelLarge, color = if (on) c.onPrimary else c.onSurfaceVariant)
                    }
                }
            }
            ListGroup {
                item { GkListItem("From", Describe.clock(hours.from), trailing = { Chevron() }, onClick = { picking = true }) }
                item { GkListItem("To", Describe.clock(hours.to), trailing = { Chevron() }, onClick = { picking = false }) }
            }
            Text(
                if (hours.from == hours.to) "All day on the chosen days."
                else "${Describe.clock(hours.from)} to ${Describe.clock(hours.to)}${if (hours.from > hours.to) ", overnight" else ""}.",
                style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
        Spacer(Modifier.height(8.dp))
        BigTonalButton("Done", onDismiss)
    }
    picking?.let { from ->
        key(from) {
            val start = if (from) hours.from else hours.to
            val state = rememberTimePickerState(start / 60, start % 60, DateFormat.is24HourFormat(LocalContext.current))
            AlertDialog(
                onDismissRequest = { picking = null },
                title = { Text(if (from) "From" else "To") },
                text = { TimePicker(state) },
                confirmButton = {
                    TextButton({
                        val m = state.hour * 60 + state.minute
                        onChange(if (from) hours.copy(from = m) else hours.copy(to = m))
                        picking = null
                    }) { Text("OK") }
                },
                dismissButton = { TextButton({ picking = null }) { Text("Cancel") } },
            )
        }
    }
}
