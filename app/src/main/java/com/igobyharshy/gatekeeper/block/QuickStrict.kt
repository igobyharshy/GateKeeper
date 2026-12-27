package com.igobyharshy.gatekeeper.block

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.ui.Describe

/**
 * Quick Strict on the block screen: one tap locks Strict Mode for the last length used. The
 * chevron opens the lengths in place, above the button, so nothing on the screen moves.
 */
data class QuickStrict(
    /** The length the main button uses (the last one picked). */
    val minutes: Int,
    /** A Quick Strict lock already running ends here; null = none. */
    val lockedUntil: Long?,
    /** Locks for [minutes]; returns when the lock ends. */
    val onLock: (minutes: Int) -> Long,
    /** Remembers a newly picked length. */
    val onPick: (minutes: Int) -> Unit = {},
)

/** The last length picked, kept between block screens. */
object QuickStrictPrefs {
    private const val FILE = "gk_quick_strict"
    fun minutes(context: Context): Int =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getInt("minutes", 15).coerceIn(1, StrictModeManager.QUICK_MAX)
    fun setMinutes(context: Context, minutes: Int) =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putInt("minutes", minutes).apply()
}

val QUICK_LENGTHS = listOf(5, 15, 60)

/** "5 min", "1 hour", "1 h 30 min", "24 hours". */
fun quickLength(m: Int): String {
    val h = m / 60
    val min = m % 60
    return when {
        h == 0 -> "$min min"
        min == 0 -> if (h == 1) "1 hour" else "$h hours"
        else -> "$h h $min min"
    }
}

/** What the Quick Strict control shows right now, on a block or pause screen. */
@Stable
class QuickStrictUi(val quick: QuickStrict, startOpen: Boolean) {
    var minutes by mutableIntStateOf(quick.minutes)
    var open by mutableStateOf(startOpen)
    var other by mutableStateOf(quick.minutes !in QUICK_LENGTHS)
    var lockedUntil by mutableStateOf(quick.lockedUntil)
    /** Where the slot starts on screen, so the lengths can open right above it. */
    var slotTop by mutableFloatStateOf(0f)
}

@Composable
fun rememberQuickStrictUi(quick: QuickStrict?, startOpen: Boolean = false): QuickStrictUi? =
    remember { quick?.let { QuickStrictUi(it, startOpen) } }

/** Fixed slot: once locked, the note takes the button's place, so nothing below it moves. */
@Composable
fun QuickStrictSlot(ui: QuickStrictUi) {
    Box(Modifier.fillMaxWidth().heightIn(min = 56.dp).onGloballyPositioned { ui.slotTop = it.positionInRoot().y }) {
        val until = ui.lockedUntil
        if (until != null) {
            QuickStrictNote(until)
        } else {
            QuickStrictButton(ui.minutes, ui.open, onLock = {
                ui.open = false
                ui.lockedUntil = ui.quick.onLock(ui.minutes)
            }, onToggle = { ui.open = !ui.open })
        }
    }
}

/** The lengths, drawn above the slot over the middle of the screen. Call last in the screen's root Box. */
@Composable
fun BoxScope.QuickStrictLayer(ui: QuickStrictUi, screenHeight: Int) {
    if (!ui.open || ui.lockedUntil != null) return
    val bottom = with(LocalDensity.current) { (screenHeight - ui.slotTop).toDp() } + 8.dp
    QuickStrictPanel(
        minutes = ui.minutes,
        other = ui.other,
        otherMinutes = ui.minutes,
        onPick = { ui.minutes = it; ui.other = false; ui.open = false; ui.quick.onPick(it) },
        onOther = { ui.other = true },
        onOtherChange = { ui.minutes = it; ui.quick.onPick(it) },
        modifier = Modifier.align(Alignment.BottomCenter).padding(start = 24.dp, end = 24.dp, bottom = bottom),
    )
}

/**
 * The split button: lock icon and label centred on the whole button, chevron at the end. Outlined
 * (Build 52): locking is the strong choice, never the one you hit by accident on the way to Close.
 */
@Composable
fun QuickStrictButton(minutes: Int, open: Boolean, onLock: () -> Unit, onToggle: () -> Unit, modifier: Modifier = Modifier) {
    val c = MaterialTheme.colorScheme
    val label = "Lock for ${quickLength(minutes)}"
    Box(modifier.fillMaxWidth().height(56.dp).clip(CircleShape).border(1.dp, c.outline, CircleShape)) {
        Box(
            Modifier.fillMaxSize()
                .clickable(role = Role.Button, onClickLabel = null, onClick = onLock)
                .semantics { contentDescription = "$label. Turns on Strict Mode." },
            contentAlignment = Alignment.Center,
        ) {
            // Same space kept on both sides, so the label sits in the middle of the whole button.
            Row(
                Modifier.padding(horizontal = 56.dp).clearAndSetSemantics {},
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp), tint = c.primary)
                Spacer(Modifier.width(8.dp))
                Text(label, style = MaterialTheme.typography.titleMedium, color = c.primary, maxLines = 1)
            }
        }
        Box(
            Modifier.align(Alignment.CenterEnd).width(56.dp).fillMaxHeight()
                .clickable(role = Role.Button, onClick = onToggle)
                .semantics {
                    contentDescription = "Change how long"
                    stateDescription = if (open) "Open" else "Closed"
                },
            contentAlignment = Alignment.Center,
        ) {
            Box(Modifier.align(Alignment.CenterStart).width(1.dp).height(32.dp).background(c.outlineVariant))
            Icon(if (open) Icons.Rounded.KeyboardArrowDown else Icons.Rounded.KeyboardArrowUp, null, tint = c.primary)
        }
    }
}

/** Shown instead of the button once locked: calm, no action. */
@Composable
fun QuickStrictNote(until: Long, modifier: Modifier = Modifier) {
    val c = MaterialTheme.colorScheme
    Surface(color = c.secondaryContainer, shape = CircleShape, modifier = modifier.fillMaxWidth().heightIn(min = 56.dp)) {
        Row(
            Modifier.padding(horizontal = 24.dp, vertical = 12.dp).semantics(mergeDescendants = true) {},
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp), tint = c.onSecondaryContainer)
            Spacer(Modifier.width(8.dp))
            Text(
                "Strict Mode is on until ${Describe.clockAt(until)}",
                style = MaterialTheme.typography.titleSmall, color = c.onSecondaryContainer, textAlign = TextAlign.Center,
            )
        }
    }
}

/** The lengths, opened from the chevron. Picking one changes the button; the button locks. */
@Composable
fun QuickStrictPanel(
    minutes: Int,
    other: Boolean,
    otherMinutes: Int,
    onPick: (Int) -> Unit,
    onOther: () -> Unit,
    onOtherChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = MaterialTheme.colorScheme
    Surface(color = c.surfaceContainerHigh, shape = RoundedCornerShape(28.dp), shadowElevation = 3.dp, modifier = modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("How long", style = MaterialTheme.typography.titleSmall, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 4.dp))
            Row(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QUICK_LENGTHS.forEach { m ->
                    LengthChip(quickLength(m), !other && m == minutes, Modifier.weight(1f)) { onPick(m) }
                }
                LengthChip("Other", other, Modifier.weight(1f), onOther)
            }
            if (other) {
                val h = otherMinutes / 60
                val m = otherMinutes % 60
                fun set(nh: Int, nm: Int) = onOtherChange((nh * 60 + nm).coerceIn(1, StrictModeManager.QUICK_MAX))
                Stepper("Hours", h, 24) { v -> set(v, if (v == 24) 0 else m) }
                Stepper("Minutes", m, if (h == 24) 0 else 59) { v -> set(h, v) }
                Text("Up to 24 hours", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 4.dp))
            }
        }
    }
}

@Composable
private fun LengthChip(text: String, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Box(
        modifier.height(44.dp).clip(RoundedCornerShape(8.dp))
            .then(if (selected) Modifier.background(c.secondaryContainer) else Modifier.border(1.dp, c.outline, RoundedCornerShape(8.dp)))
            .selectable(selected, interactionSource = remember { MutableInteractionSource() }, indication = ripple(), role = Role.RadioButton, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (selected) {
                Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = c.onSecondaryContainer)
                Spacer(Modifier.width(4.dp))
            }
            Text(text, style = MaterialTheme.typography.labelLarge, color = if (selected) c.onSecondaryContainer else c.onSurfaceVariant, maxLines = 1)
        }
    }
}

@Composable
private fun Stepper(label: String, value: Int, max: Int, onChange: (Int) -> Unit) {
    val name = label.lowercase()
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
        FilledTonalIconButton(onClick = { onChange(value - 1) }, enabled = value > 0, modifier = Modifier.size(44.dp)) { Icon(Icons.Rounded.Remove, "Fewer $name") }
        Text("$value ${if (value == 1) name.removeSuffix("s") else name}", style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
        FilledTonalIconButton(onClick = { onChange(value + 1) }, enabled = value < max, modifier = Modifier.size(44.dp)) { Icon(Icons.Rounded.Add, "More $name") }
    }
}
