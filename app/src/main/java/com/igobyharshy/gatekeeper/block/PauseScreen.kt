package com.igobyharshy.gatekeeper.block

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.HourglassEmpty
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/**
 * A button that is its own progress bar: "Continue in 7" with a fill moving through it, then
 * "Continue". Used by Close on the block screen and Continue on the pause. With Quick Strict on the
 * same screen it turns tonal when ready, so the lock stays the one primary action.
 */
@Composable
fun CountdownButton(label: String, seconds: Int, tonal: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    var left by remember { mutableIntStateOf(seconds.coerceAtLeast(0)) }
    val fill = remember { Animatable(if (seconds > 0) 0f else 1f) }
    LaunchedEffect(Unit) { if (seconds > 0) fill.animateTo(1f, tween(seconds * 1000, easing = LinearEasing)) }
    LaunchedEffect(Unit) { while (left > 0) { delay(1000); left-- } }
    val c = MaterialTheme.colorScheme
    Button(
        onClick = onClick,
        enabled = left == 0,
        shapes = ButtonDefaults.shapes(),
        contentPadding = PaddingValues(0.dp),
        colors = if (tonal) {
            ButtonDefaults.buttonColors(containerColor = c.secondaryContainer, contentColor = c.onSecondaryContainer, disabledContainerColor = c.primaryContainer)
        } else {
            ButtonDefaults.buttonColors(disabledContainerColor = c.primaryContainer)
        },
        modifier = modifier.fillMaxWidth().height(56.dp),
    ) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (left > 0) {
                Box(Modifier.align(Alignment.CenterStart).fillMaxWidth(fill.value).fillMaxHeight().clip(CircleShape).background(c.primary.copy(alpha = 0.35f)))
            }
            Text(
                if (left > 0) "$label in $left" else label,
                style = MaterialTheme.typography.titleMedium,
                color = when {
                    left > 0 -> c.onPrimaryContainer
                    tonal -> c.onSecondaryContainer
                    else -> c.onPrimary
                },
            )
        }
    }
}

/**
 * The 10-second pause, natively: before Gatekeeper's App info, its Accessibility page or uninstalling
 * it, the same as before changing a profile. Continue works only at zero; the close button at the
 * top right (and Back) always leaves at once, changing nothing.
 */
@Composable
fun PauseScreen(
    title: String,
    line: String,
    seconds: Int,
    quick: QuickStrict? = null,
    startOpen: Boolean = false,
    onContinue: () -> Unit,
    onLeave: () -> Unit,
) {
    val ui = rememberQuickStrictUi(quick, startOpen)
    var screenHeight by remember { mutableIntStateOf(0) }
    val c = MaterialTheme.colorScheme
    Box(Modifier.fillMaxSize().background(c.surface).onSizeChanged { screenHeight = it.height }) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
            // The way out sits where every phone puts it: top right, under the status bar.
            Row(Modifier.fillMaxWidth().height(64.dp).padding(end = 8.dp), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onLeave, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Rounded.Close, contentDescription = "Close without changing anything")
                }
            }
            Column(
                Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Box(Modifier.size(56.dp).clip(CircleShape).background(c.secondaryContainer), contentAlignment = Alignment.Center) {
                    Icon(Icons.Rounded.HourglassEmpty, null, Modifier.size(28.dp), tint = c.onSecondaryContainer)
                }
                Spacer(Modifier.height(16.dp))
                Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
                Spacer(Modifier.height(16.dp))
                Text(line, style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 320.dp))
            }
            Column(
                Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (ui != null) QuickStrictSlot(ui)
                CountdownButton("Continue", seconds, tonal = ui != null, onClick = onContinue)
            }
        }
        if (ui != null) QuickStrictLayer(ui, screenHeight)
    }
}
