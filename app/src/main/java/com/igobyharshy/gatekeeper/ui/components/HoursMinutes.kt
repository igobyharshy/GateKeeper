package com.igobyharshy.gatekeeper.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Any length, in hours and minutes: − [hours] : [minutes] +.
 * The buttons move [step] minutes to the next whole mark (18 → 20 → 25); hold one to keep going.
 * Tap a box to type an exact number. Never less than a minute or more than [max].
 */
@Composable
fun HoursMinutesPicker(minutes: Int, max: Int, onChange: (Int) -> Unit, modifier: Modifier = Modifier, step: Int = 5) {
    // The latest value, also between recompositions while a button is held.
    val ref = remember { IntArray(1) }
    ref[0] = minutes
    val change by rememberUpdatedState(onChange)
    fun set(v: Int): Boolean {
        val n = v.coerceIn(1, max)
        if (n == ref[0]) return false
        ref[0] = n
        change(n)
        return true
    }
    fun stepBy(d: Int): Boolean {
        val v = ref[0]
        return set(if (d > 0) v / step * step + step else (v + step - 1) / step * step - step)
    }
    Row(
        modifier.fillMaxWidth().padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.Top,
    ) {
        StepButton(Icons.Rounded.Remove, "$step minutes less", minutes > 1) { stepBy(-1) }
        NumberBox(minutes / 60, "hours", pad = false, digits = 3) { set(it * 60 + ref[0] % 60) }
        Box(Modifier.height(BOX_H), contentAlignment = Alignment.Center) {
            Text(":", fontSize = 32.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        NumberBox(minutes % 60, "minutes", pad = true, digits = 2) { set(ref[0] / 60 * 60 + it.coerceAtMost(59)) }
        StepButton(Icons.Rounded.Add, "$step minutes more", minutes < max) { stepBy(1) }
    }
}

private val BOX_H = 68.dp

/** A round outlined button: a press steps once, holding keeps stepping (faster after a moment). */
@Composable
private fun StepButton(icon: ImageVector, label: String, enabled: Boolean, onStep: () -> Boolean) {
    val c = MaterialTheme.colorScheme
    val scope = rememberCoroutineScope()
    val step by rememberUpdatedState(onStep)
    var pressed by remember { mutableStateOf(false) }
    Box(
        Modifier
            .padding(top = (BOX_H - 44.dp) / 2)
            .size(44.dp)
            .clip(CircleShape)
            .background(if (pressed && enabled) c.onSurface.copy(alpha = 0.12f) else c.surface.copy(alpha = 0f))
            .border(1.dp, c.outline.copy(alpha = if (enabled) 1f else 0.38f), CircleShape)
            .semantics {
                role = Role.Button
                contentDescription = label
                if (!enabled) disabled()
                onClick(label) { step(); true }
            }
            .pointerInput(enabled) {
                if (!enabled) return@pointerInput
                awaitEachGesture {
                    awaitFirstDown()
                    pressed = true
                    val job = if (step()) scope.launch {
                        delay(400)
                        var n = 0
                        while (step()) delay(if (n++ > 8) 50 else 110)
                    } else null
                    waitForUpOrCancellation()
                    job?.cancel()
                    pressed = false
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, null, tint = c.onSurfaceVariant.copy(alpha = if (enabled) 1f else 0.38f))
    }
}

/** One box of the pair, with its name under it. Tapping selects the number so typing replaces it. */
@Composable
private fun NumberBox(value: Int, name: String, pad: Boolean, digits: Int, onType: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    val focus = LocalFocusManager.current
    val shown = if (pad) "%02d".format(value) else value.toString()
    var typing by remember { mutableStateOf<TextFieldValue?>(null) }
    var focused by remember { mutableStateOf(false) }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        BasicTextField(
            value = typing ?: TextFieldValue(shown, TextRange(shown.length)),
            onValueChange = { v ->
                val t = v.text.filter(Char::isDigit).takeLast(digits)
                typing = TextFieldValue(t, TextRange(t.length))
                t.toIntOrNull()?.let(onType)
            },
            singleLine = true,
            textStyle = MaterialTheme.typography.displaySmall.copy(
                fontSize = 40.sp, lineHeight = 48.sp, textAlign = TextAlign.Center, color = c.onSurface, fontFeatureSettings = "tnum",
            ),
            cursorBrush = SolidColor(c.primary),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
            modifier = Modifier
                .semantics { contentDescription = name.replaceFirstChar { it.uppercase() } }
                .onFocusChanged { f ->
                    focused = f.isFocused
                    typing = if (f.isFocused) TextFieldValue(shown, TextRange(0, shown.length)) else null
                },
            decorationBox = { inner ->
                Box(
                    Modifier
                        .size(92.dp, BOX_H)
                        .background(c.surfaceContainerLowest, RoundedCornerShape(16.dp))
                        .border(if (focused) 2.dp else 1.dp, if (focused) c.primary else c.outline, RoundedCornerShape(16.dp)),
                    contentAlignment = Alignment.Center,
                ) { inner() }
            },
        )
        Text(name, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
    }
}
