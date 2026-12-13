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
    /** "When you're blocked" (block/anchors): the person's own plan, or null until they set it up. */
    anchors: (@Composable () -> Unit)? = null,
    onClose: () -> Unit,
) {
    var whyOpen by remember { mutableStateOf(false) }
    val ui = rememberQuickStrictUi(quick, startOpen)
    var screenHeight by remember { mutableIntStateOf(0) }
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
            // A smaller shield when the person's plan is below it, so the plan gets the room.
            val icon = if (anchors != null) 56.dp else 96.dp
            ShapeIcon(Icons.Rounded.Shield, icon, c.primaryContainer, c.primary, MaterialShapes.Cookie12Sided, icon / 2)
            Spacer(Modifier.height(if (anchors != null) 16.dp else 24.dp))
            // One size down with a plan, so the headline stays on one line on small phones.
            Text(headline, style = if (anchors != null) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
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
            // Fills the rest of the middle, top-aligned: changing what it shows never moves anything else.
            if (anchors != null) Box(Modifier.padding(top = 24.dp).weight(1f)) { anchors() }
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
            if (ui != null) QuickStrictSlot(ui)
            // Close fills up during the countdown, like Continue on the pause.
            CountdownButton("Close", seconds, tonal = ui != null, onClick = onClose)
        }
    }
    // The lengths open above the button, over the middle of the screen: nothing underneath moves.
    if (ui != null) QuickStrictLayer(ui, screenHeight)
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
