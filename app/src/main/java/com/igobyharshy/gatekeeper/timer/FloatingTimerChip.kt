package com.igobyharshy.gatekeeper.timer

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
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

/**
 * The flow timer (Build 47, the Your Hour look): a small rounded tag sliding from green through
 * amber to red by how far along you are (Build 49), white text (dark on amber), with the scroll count after the time
 * ("12m · 14/20"). A count warning ("5 posts left") takes its place for a few seconds. A tap opens
 * a menu in place: block this app for an hour or until tomorrow, hide, Quick Strict. A double tap
 * hides it for a while (the menu says so, so nothing is hidden). Dragging moves it.
 */
@Composable
fun FloatingTimerChip(
    text: String,
    spoken: String,
    /** How far along, 0 (green) to 1 (red); slides through amber in between. */
    fraction: Float,
    opacity: Float,
    textScale: Float,
    menuOpen: Boolean,
    menu: ChipMenu,
    onTap: () -> Unit,
    onBlockHour: () -> Unit,
    onBlockToday: () -> Unit,
    onHideForAWhile: () -> Unit,
    onHideInApp: () -> Unit,
    onStrict: () -> Unit,
    onDrag: (Float, Float) -> Unit,
    onDragEnd: () -> Unit,
) {
    val bg by animateColorAsState(FlowColors.at(fraction), tween(600), label = "flow")
    val fg = FlowColors.textOn(FlowColors.at(fraction))
    val hideLabel = "Hide for ${menu.hideMinutes} min"
    Column(horizontalAlignment = Alignment.Start) {
        // A 44 dp touch area around the small tag.
        Box(
            Modifier
                .heightIn(min = 44.dp)
                .widthIn(min = 48.dp)
                .alpha(opacity)
                .pointerInput(Unit) { detectDragGestures(onDragEnd = onDragEnd) { change, drag -> change.consume(); onDrag(drag.x, drag.y) } }
                .pointerInput(Unit) { detectTapGestures(onTap = { onTap() }, onDoubleTap = { onHideForAWhile() }) }
                .clearAndSetSemantics {
                    contentDescription = spoken
                    role = Role.Button
                    onClick(label = "Show options") { onTap(); true }
                    customActions = listOfNotNull(
                        menu.app?.let { CustomAccessibilityAction("Block $it for 1 hour") { onBlockHour(); true } },
                        menu.app?.let { CustomAccessibilityAction("Block $it until tomorrow") { onBlockToday(); true } },
                        CustomAccessibilityAction(hideLabel) { onHideForAWhile(); true },
                        if (menu.canHideInApp) CustomAccessibilityAction("Hide in this app") { onHideInApp(); true } else null,
                    )
                },
            contentAlignment = Alignment.CenterStart,
        ) {
            Box(
                Modifier
                    .padding(4.dp)
                    .background(bg, RoundedCornerShape(7.dp))
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            ) {
                Text(
                    text,
                    color = fg,
                    maxLines = 1,
                    overflow = TextOverflow.Clip,
                    style = MaterialTheme.typography.labelMedium.copy(
                        fontSize = (12 * textScale).sp, lineHeight = (16 * textScale).sp,
                        fontWeight = FontWeight.Normal, fontFeatureSettings = "tnum",
                    ),
                )
            }
        }
        if (menuOpen) {
            Surface(
                shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surfaceContainer,
                tonalElevation = 0.dp, shadowElevation = 3.dp, modifier = Modifier.width(232.dp),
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
