package com.igobyharshy.gatekeeper.timer

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * The floating timer (and the Reels and posts count): a small, quiet pill. Neutral colours only (inverse surface), never a rating
 * colour, no animation. A tap opens a tiny menu in place; a double tap is a shortcut for its first
 * item, so no gesture is hidden. Dragging moves it.
 */
@Composable
fun FloatingTimerChip(
    text: String,
    spoken: String,
    opacity: Float,
    textScale: Float,
    hideMinutes: Int,
    menuOpen: Boolean,
    /** Only while the timer itself shows: the count follows its profile, not this list. */
    canHideInApp: Boolean = true,
    onTap: () -> Unit,
    onHideForAWhile: () -> Unit,
    onHideInApp: () -> Unit,
    onDrag: (Float, Float) -> Unit,
    onDragEnd: () -> Unit,
) {
    val c = MaterialTheme.colorScheme
    val hideLabel = "Hide for $hideMinutes min"
    Column(horizontalAlignment = Alignment.Start) {
        // 44 dp tall touch area around a 32 dp pill.
        Box(
            Modifier
                .heightIn(min = 44.dp)
                .widthIn(min = 64.dp)
                .alpha(opacity)
                .pointerInput(Unit) { detectDragGestures(onDragEnd = onDragEnd) { change, drag -> change.consume(); onDrag(drag.x, drag.y) } }
                .pointerInput(Unit) { detectTapGestures(onTap = { onTap() }, onDoubleTap = { onHideForAWhile() }) }
                .clearAndSetSemantics {
                    contentDescription = spoken
                    role = Role.Button
                    onClick(label = "Show options") { onTap(); true }
                    customActions = listOfNotNull(
                        CustomAccessibilityAction(hideLabel) { onHideForAWhile(); true },
                        if (canHideInApp) CustomAccessibilityAction("Hide in this app") { onHideInApp(); true } else null,
                    )
                },
            contentAlignment = Alignment.Center,
        ) {
            Box(
                Modifier
                    .background(c.inverseSurface, RoundedCornerShape(50))
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            ) {
                Text(
                    text,
                    color = c.inverseOnSurface,
                    style = MaterialTheme.typography.labelLarge.copy(fontSize = (14 * textScale).sp, fontFeatureSettings = "tnum"),
                )
            }
        }
        if (menuOpen) {
            Surface(shape = RoundedCornerShape(12.dp), color = c.surfaceContainerHigh, tonalElevation = 0.dp, shadowElevation = 3.dp) {
                Column(Modifier.padding(vertical = 4.dp)) {
                    TextButton(onClick = onHideForAWhile, modifier = Modifier.heightIn(min = 48.dp)) { Text(hideLabel) }
                    if (canHideInApp) TextButton(onClick = onHideInApp, modifier = Modifier.heightIn(min = 48.dp)) { Text("Hide in this app") }
                }
            }
        }
    }
}
