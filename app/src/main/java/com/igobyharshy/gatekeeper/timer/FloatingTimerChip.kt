package com.igobyharshy.gatekeeper.timer

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.SmartDisplay
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.ViewAgenda
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** What a tap on the flow timer offers, in this order. Null items aren't offered here. */
data class ChipMenu(
    /** The app in front, for "Block Reddit…"; null where blocking it isn't offered (Gatekeeper, the launcher). */
    val app: String?,
    val hideMinutes: Int,
    val canHideInApp: Boolean,
    /** Quick Strict: lock this phone for an hour. Null when this phone is already locked. */
    val strict: Boolean,
)

/** The timer pill: "0:08:42", or "+12m" past the allowance. [fraction]: 0 green, 1 red. */
data class TimerFace(val text: String, val fraction: Float, val over: Boolean = false)

/** What the counter pill counts: Reels pops up only while Reels are on screen; posts and scrolls only with a limit. */
enum class CountIcon { REELS, POSTS }

/**
 * The counter pill, apart from the timer: [number] big ("12", "12/30", "–"), [word] beside it
 * ("Reels", "left"). [warning] ("5 left") turns it amber for a few seconds. [fraction] null: no limit.
 */
data class CountFace(val number: String, val word: String, val icon: CountIcon, val fraction: Float?, val warning: Boolean = false)

/** The pills' own dark glass: they sit over any app, in either theme, so they don't follow the theme. */
private val PillColor = Color(0xFF1E1E23)
private val PillEdge = Color(0x33FFFFFF)
private val PillText = Color(0xFFF4F2F7)
private val PillTextSoft = Color(0xFFB9B6C2)
/** Past the allowance: a red light enough to read on the dark pill (5.6:1). */
private val OverText = Color(0xFFFF8A80)

/**
 * The flow timer (redesigned Build 52): two separate dark pills stacked at the same spot.
 *
 * - The **timer**: a clock icon in the flow colour (green → amber → red, how far along the day's
 *   allowance or the 30-minute check you are) and the time in big tabular figures.
 * - The **Reels counter**: pops up under it only while Reels or short videos are on screen
 *   (Instagram, Facebook, YouTube, Reddit, X, TikTok), and goes when you leave them. Each new Reel
 *   rolls the number up. With a posts or scrolls limit it shows what's left instead.
 *
 * Either can show alone. Holding them opens the menu in place (block this app, hide, Quick Strict),
 * so a stray tap does nothing; a tap only closes an open menu. A double tap hides them for a while
 * (the menu says so); dragging moves them.
 */
@Composable
fun FloatingTimerChip(
    timer: TimerFace?,
    count: CountFace?,
    spoken: String,
    opacity: Float,
    textScale: Float,
    menuOpen: Boolean,
    menu: ChipMenu,
    onTap: () -> Unit,
    onHold: () -> Unit,
    onBlockHour: () -> Unit,
    onBlockToday: () -> Unit,
    onHideForAWhile: () -> Unit,
    onHideInApp: () -> Unit,
    onStrict: () -> Unit,
    onDrag: (Float, Float) -> Unit,
    onDragEnd: () -> Unit,
) {
    val hideLabel = "Hide for ${menu.hideMinutes} min"
    val haptics = LocalHapticFeedback.current
    Column(horizontalAlignment = Alignment.Start) {
        Column(
            Modifier
                .padding(4.dp)
                .alpha(opacity)
                .pointerInput(Unit) { detectDragGestures(onDragEnd = onDragEnd) { change, drag -> change.consume(); onDrag(drag.x, drag.y) } }
                .pointerInput(Unit) { detectTapGestures(
                        onTap = { onTap() },
                        onLongPress = { haptics.performHapticFeedback(HapticFeedbackType.LongPress); onHold() },
                        onDoubleTap = { onHideForAWhile() },
                    ) }
                .clearAndSetSemantics {
                    contentDescription = spoken
                    role = Role.Button
                    onClick(label = "Show options") { onHold(); true }
                    customActions = listOfNotNull(
                        menu.app?.let { CustomAccessibilityAction("Block $it for 1 hour") { onBlockHour(); true } },
                        menu.app?.let { CustomAccessibilityAction("Block $it until tomorrow") { onBlockToday(); true } },
                        CustomAccessibilityAction(hideLabel) { onHideForAWhile(); true },
                        if (menu.canHideInApp) CustomAccessibilityAction("Hide in this app") { onHideInApp(); true } else null,
                    )
                },
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (timer != null) TimerPill(timer, textScale)
            AnimatedVisibility(
                visible = count != null,
                enter = fadeIn(tween(180)) + scaleIn(spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMedium), initialScale = 0.6f, transformOrigin = TransformOrigin(0f, 0f)),
                exit = fadeOut(tween(160)) + scaleOut(tween(160), targetScale = 0.8f, transformOrigin = TransformOrigin(0f, 0f)),
            ) {
                // Kept while it leaves, so it doesn't go blank on the way out.
                val last = remember { arrayOfNulls<CountFace>(1) }
                if (count != null) last[0] = count
                last[0]?.let { CountPill(it, textScale) }
            }
        }
        if (menuOpen) {
            Surface(
                shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceContainer,
                tonalElevation = 0.dp, shadowElevation = 3.dp, modifier = Modifier.padding(start = 4.dp).width(240.dp),
            ) {
                Column(Modifier.padding(vertical = 4.dp)) {
                    if (menu.app != null) {
                        MenuRow(Icons.Rounded.Block, "Block ${menu.app} for 1 hour", onBlockHour)
                        MenuRow(Icons.Rounded.Bedtime, "Block ${menu.app} until tomorrow", onBlockToday)
                    }
                    MenuRow(Icons.Rounded.VisibilityOff, hideLabel, onHideForAWhile, sub = "Or double-tap the timer")
                    if (menu.canHideInApp) MenuRow(null, "Never show in this app", onHideInApp)
                    if (menu.strict) MenuRow(Icons.Rounded.Lock, "Strict Mode for 1 hour", onStrict)
                }
            }
        }
    }
}

/** One dark pill: 40 dp tall at 100% (a 44 dp target with the stack's padding), its icon in a tinted dot. */
@Composable
private fun Pill(icon: ImageVector, tint: Color, scale: Float, content: @Composable () -> Unit) {
    val h = (40 * scale.coerceAtLeast(1f)).dp
    Row(
        Modifier
            .heightIn(min = h)
            .clip(CircleShape)
            .background(PillColor)
            // A light hairline keeps the pill apart from dark Reels and dark apps (a shadow vanishes there).
            .border(1.dp, PillEdge, CircleShape)
            .padding(start = 6.dp, end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size((28 * scale.coerceAtLeast(1f)).dp).clip(CircleShape).background(tint.copy(alpha = 0.22f)),
            contentAlignment = Alignment.Center,
        ) { Icon(icon, null, Modifier.size((18 * scale.coerceAtLeast(1f)).dp), tint = tint) }
        Spacer(Modifier.width(8.dp))
        content()
    }
}

private fun figures(scale: Float) = TextStyle(
    fontSize = (16 * scale).sp, lineHeight = (20 * scale).sp, fontWeight = FontWeight.Medium,
    fontFeatureSettings = "tnum", letterSpacing = 0.sp,
)

@Composable
private fun TimerPill(t: TimerFace, scale: Float) {
    // Past the end, a light red: full red on the dark pill is too dim to read.
    val tint by animateColorAsState(if (t.over || t.fraction >= 1f) OverText else FlowColors.at(t.fraction), tween(600), label = "flow")
    Pill(Icons.Rounded.Timer, tint, scale) {
        Text(t.text, color = if (t.over) OverText else PillText, maxLines = 1, overflow = TextOverflow.Clip, style = figures(scale))
    }
}

@Composable
private fun CountPill(c: CountFace, scale: Float) {
    val target = when {
        c.warning -> FlowColors.amber
        c.fraction != null && c.fraction >= 1f -> OverText
        c.fraction != null -> FlowColors.at(c.fraction)
        // No limit: the Reels colour, the same blue-violet as Gatekeeper's own accent, readable on the dark pill.
        else -> ReelsTint
    }
    val tint by animateColorAsState(target, tween(400), label = "count")
    Pill(if (c.icon == CountIcon.REELS) Icons.Rounded.SmartDisplay else Icons.Rounded.ViewAgenda, tint, scale) {
        // Each new Reel rolls the number up.
        AnimatedContent(
            targetState = c.number,
            transitionSpec = {
                (slideInVertically(tween(220)) { it / 2 } + fadeIn(tween(220))) togetherWith (slideOutVertically(tween(180)) { -it / 2 } + fadeOut(tween(180)))
            },
            label = "count",
        ) { n -> Text(n, color = PillText, maxLines = 1, style = figures(scale)) }
        Spacer(Modifier.width(5.dp))
        Text(
            c.word, color = if (c.warning) FlowColors.amber else PillTextSoft, maxLines = 1,
            style = TextStyle(fontSize = (14 * scale).sp, lineHeight = (20 * scale).sp, fontWeight = FontWeight.Normal, letterSpacing = 0.sp),
        )
    }
}

private val ReelsTint = Color(0xFFC6B5FF)

@Composable
private fun MenuRow(icon: ImageVector?, label: String, onClick: () -> Unit, sub: String? = null) {
    val c = MaterialTheme.colorScheme
    Row(
        Modifier.clickable(onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(20.dp), tint = c.onSurfaceVariant) else Spacer(Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        Column {
            Text(label, style = MaterialTheme.typography.bodyMedium, color = c.onSurface)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
        }
    }
}

