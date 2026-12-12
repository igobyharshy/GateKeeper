package com.igobyharshy.gatekeeper.block

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import kotlinx.coroutines.delay

/**
 * The block screen. It's drawn in an accessibility overlay (no activity), so it has no dialogs or
 * sheets: "Why was this blocked?" expands in place.
 */
@Composable
fun BlockScreen(
    headline: String,
    reason: BlockReason?,
    showWhy: Boolean,
    seconds: Int,
    quick: QuickStrict? = null,
    startOpen: Boolean = false,
    onClose: () -> Unit,
) {
    var left by remember { mutableIntStateOf(seconds.coerceAtLeast(0)) }
    var whyOpen by remember { mutableStateOf(false) }
    var minutes by remember { mutableIntStateOf(quick?.minutes ?: 15) }
    var open by remember { mutableStateOf(startOpen) }
    var other by remember { mutableStateOf(minutes !in QUICK_LENGTHS) }
    var lockedUntil by remember { mutableStateOf(quick?.lockedUntil) }
    var screenHeight by remember { mutableIntStateOf(0) }
    var slotTop by remember { mutableFloatStateOf(0f) }
    val density = LocalDensity.current
    val fill = remember { Animatable(if (seconds > 0) 0f else 1f) }
    LaunchedEffect(Unit) { if (seconds > 0) fill.animateTo(1f, tween(seconds * 1000, easing = LinearEasing)) }
    LaunchedEffect(Unit) { while (left > 0) { delay(1000); left-- } }
    val c = MaterialTheme.colorScheme

    Box(Modifier.fillMaxSize().background(c.surface).onSizeChanged { screenHeight = it.height }) {
    Column(
        Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .padding(top = 24.dp),
    ) {
        Column(
            Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            ShapeIcon(Icons.Rounded.Shield, 96.dp, c.primaryContainer, c.primary, MaterialShapes.Cookie12Sided, 48.dp)
            Spacer(Modifier.height(24.dp))
            Text(headline, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
            if (reason != null) {
                Spacer(Modifier.height(8.dp))
                Text(reason.where, style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant, textAlign = TextAlign.Center)
            }
            AnimatedVisibility(whyOpen && reason != null, enter = fadeIn() + expandVertically(), exit = fadeOut() + shrinkVertically()) {
                if (reason != null) {
                    Column(Modifier.padding(top = 32.dp)) {
                        ListGroup {
                            item { GkListItem(reason.profileName, "Profile") }
                            item { GkListItem(reason.matched, kindLabel(reason.kind)) }
                            item { GkListItem(reason.where, "Where") }
                        }
                    }
                }
            }
        }
        Column(
            Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (showWhy && reason != null) {
                TextButton(onClick = { whyOpen = !whyOpen }) {
                    Icon(Icons.Rounded.Info, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(if (whyOpen) "Hide details" else "Why was this blocked?")
                }
            }
            if (quick != null) {
                // Fixed slot: the note takes the button's place, so Close never moves.
                Box(Modifier.fillMaxWidth().heightIn(min = 56.dp).onGloballyPositioned { slotTop = it.positionInRoot().y }) {
                    val until = lockedUntil
                    if (until != null) {
                        QuickStrictNote(until)
                    } else {
                        QuickStrictButton(minutes, open, onLock = {
                            open = false
                            lockedUntil = quick.onLock(minutes)
                        }, onToggle = { open = !open })
                    }
                }
            }
            // Close fills up during the countdown, like "Edit profile".
            Button(
                onClick = onClose,
                enabled = left == 0,
                shapes = ButtonDefaults.shapes(),
                contentPadding = PaddingValues(0.dp),
                // Quick Strict is the one primary action here, so Close turns tonal when ready.
                colors = if (quick != null) {
                    ButtonDefaults.buttonColors(containerColor = c.secondaryContainer, contentColor = c.onSecondaryContainer, disabledContainerColor = c.primaryContainer)
                } else {
                    ButtonDefaults.buttonColors(disabledContainerColor = c.primaryContainer)
                },
                modifier = Modifier.fillMaxWidth().height(56.dp),
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    if (left > 0) {
                        Box(Modifier.align(Alignment.CenterStart).fillMaxWidth(fill.value).fillMaxHeight().clip(CircleShape).background(c.primary.copy(alpha = 0.35f)))
                    }
                    Text(
                        if (left > 0) "Close in $left" else "Close",
                        style = MaterialTheme.typography.titleMedium,
                        color = when {
                            left > 0 -> c.onPrimaryContainer
                            quick != null -> c.onSecondaryContainer
                            else -> c.onPrimary
                        },
                    )
                }
            }
        }
    }
    // The lengths open above the button, over the middle of the screen: nothing underneath moves.
    if (quick != null && open && lockedUntil == null) {
        val bottom = with(density) { (screenHeight - slotTop).toDp() } + 8.dp
        QuickStrictPanel(
            minutes = minutes,
            other = other,
            otherMinutes = minutes,
            onPick = { minutes = it; other = false; open = false; quick.onPick(it) },
            onOther = { other = true },
            onOtherChange = { minutes = it; quick.onPick(it) },
            modifier = Modifier.align(Alignment.BottomCenter).padding(start = 24.dp, end = 24.dp, bottom = bottom),
        )
    }
    }
}

fun kindLabel(kind: BlockReason.Kind) = when (kind) {
    BlockReason.Kind.KEYWORD -> "Keyword"
    BlockReason.Kind.APP -> "App"
    BlockReason.Kind.WEBSITE -> "Website"
    BlockReason.Kind.SECTION -> "App section"
    BlockReason.Kind.USAGE_LIMIT -> "Usage limit reached"
    BlockReason.Kind.LAUNCH_COUNT -> "Launch limit reached"
    BlockReason.Kind.PROTECTED_SETTING -> "Protected screen"
    BlockReason.Kind.ALLOW_ONLY -> "Not in allowed apps"
}
