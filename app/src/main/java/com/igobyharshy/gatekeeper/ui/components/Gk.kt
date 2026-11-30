package com.igobyharshy.gatekeeper.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.toShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.graphics.shapes.RoundedPolygon
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.util.Apps

/** One snackbar host for the whole app (e.g. "Profile saved", "Strict Mode is on"). */
val LocalSnackbar = staticCompositionLocalOf { SnackbarHostState() }

// Screens ----------------------------------------------------------------------------------------

enum class NavIcon { BACK, CLOSE, NONE }

/**
 * A pushed screen: 64dp top bar (icon button, Title Large, optional text action), scrolling
 * content with 16dp side padding, and optional bottom actions. Matches the Penpot screens.
 */
@Composable
fun GkScreen(
    title: String,
    onNav: () -> Unit,
    navIcon: NavIcon = NavIcon.BACK,
    action: String? = null,
    actionEnabled: Boolean = true,
    onAction: () -> Unit = {},
    topActions: @Composable RowScope.() -> Unit = {},
    bottom: (@Composable ColumnScope.() -> Unit)? = null,
    scroll: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    Scaffold(
        containerColor = Gk.colors.background,
        snackbarHost = { SnackbarHost(LocalSnackbar.current) },
        topBar = { GkTopBar(title, onNav, navIcon, action, actionEnabled, onAction, topActions) },
        bottomBar = { if (bottom != null) BottomActions(content = bottom) },
    ) { padding ->
        Column(
            Modifier
                .padding(padding)
                .fillMaxSize()
                .let { if (scroll) it.verticalScroll(rememberScrollState()) else it }
                .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            content = content,
        )
    }
}

/** 64dp top bar: icon button, Title Large, optional actions and a text action ("Save", "Done"). */
@Composable
fun GkTopBar(
    title: String,
    onNav: () -> Unit,
    navIcon: NavIcon = NavIcon.BACK,
    action: String? = null,
    actionEnabled: Boolean = true,
    onAction: () -> Unit = {},
    topActions: @Composable RowScope.() -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().height(64.dp).padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        when (navIcon) {
            NavIcon.BACK -> IconButton(onClick = onNav) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Back") }
            NavIcon.CLOSE -> IconButton(onClick = onNav) { Icon(Icons.Rounded.Close, "Close") }
            NavIcon.NONE -> Spacer(Modifier.width(12.dp))
        }
        Text(title, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        topActions()
        if (action != null) {
            // Ontrack's primary action: a small filled pill, not a lone text link.
            Button(onClick = onAction, enabled = actionEnabled, shape = CircleShape, contentPadding = PaddingValues(horizontal = 16.dp), modifier = Modifier.padding(end = 8.dp).height(36.dp)) {
                Text(action, style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

/** Shape of row [i] of [n] in a segmented group: 20dp outside, 4dp between rows. */
fun segmentShape(i: Int, n: Int): RoundedCornerShape {
    val top = if (i == 0) 12.dp else 4.dp
    val bottom = if (i == n - 1) 12.dp else 4.dp
    return RoundedCornerShape(topStart = top, topEnd = top, bottomStart = bottom, bottomEnd = bottom)
}

/** Bottom area: 8/24/16/24 padding, full-width 56dp buttons. */
@Composable
fun BottomActions(divider: Boolean = true, content: @Composable ColumnScope.() -> Unit) {
    // Opaque, with a hairline, so scrolled content never shows through behind the button.
    Column(Modifier.fillMaxWidth().background(Gk.colors.background)) {
        if (divider) androidx.compose.material3.HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            content = content,
        )
    }
}

/**
 * Tab title, exactly like the web app's page head on a phone (`.t-hl` 22/28 Medium, subtitle
 * 12/16), so native and web tabs read as one app. Sits 4dp under the top bar, like the web's
 * embedded page.
 */
@Composable
fun TabHeader(title: String, subtitle: String?) {
    Column(Modifier.padding(top = 4.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, style = TextStyle(fontFamily = MaterialTheme.typography.titleLarge.fontFamily, fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.Medium, letterSpacing = 0.sp), color = MaterialTheme.colorScheme.onSurface)
        if (subtitle != null) Text(subtitle, style = TextStyle(fontFamily = MaterialTheme.typography.bodySmall.fontFamily, fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 0.1.sp), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Page title inside a pushed screen, e.g. "Set up Gatekeeper". */
@Composable
fun PageTitle(title: String, subtitle: String? = null) {
    Text(title, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Medium))
    if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.labelLarge,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier.padding(top = 16.dp, start = 4.dp),
    )
}

@Composable
fun Hint(text: String, modifier: Modifier = Modifier, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = color, modifier = modifier)
}

// Segmented lists ---------------------------------------------------------------------------------

class ListGroupScope {
    internal val items = mutableListOf<Pair<Boolean, @Composable () -> Unit>>()

    /** [selected] tints the row with the selected container (radio lists, chosen method). */
    fun item(selected: Boolean = false, content: @Composable () -> Unit) {
        items += selected to content
    }
}

/** Rows separated by 2dp, outer corners 12dp, inner corners 4dp (Ontrack's list style). */
@Composable
fun ListGroup(modifier: Modifier = Modifier, build: ListGroupScope.() -> Unit) {
    val scope = ListGroupScope().apply(build)
    val n = scope.items.size
    if (n == 0) return
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        scope.items.forEachIndexed { i, (selected, content) ->
            val top = if (i == 0) 12.dp else 4.dp
            val bottom = if (i == n - 1) 12.dp else 4.dp
            val color by animateColorAsState(if (selected) Gk.colors.selected else Gk.colors.card, label = "row")
            Surface(
                shape = RoundedCornerShape(topStart = top, topEnd = top, bottomStart = bottom, bottomEnd = bottom),
                color = color,
                contentColor = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.fillMaxWidth(),
            ) { content() }
        }
    }
}

/** Card with the same look as a single-row group. */
@Composable
fun GkCard(modifier: Modifier = Modifier, radius: Dp = 12.dp, color: Color = Gk.colors.card, content: @Composable ColumnScope.() -> Unit) {
    Surface(shape = RoundedCornerShape(radius), color = color, contentColor = MaterialTheme.colorScheme.onSurface, modifier = modifier.fillMaxWidth()) {
        Column(content = content)
    }
}

/** Standard list row: leading 40dp, headline Body Large, supporting Body Medium, trailing. */
@Composable
fun GkListItem(
    headline: String,
    supporting: String? = null,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    headlineColor: Color = MaterialTheme.colorScheme.onSurface,
    supportingColor: Color = MaterialTheme.colorScheme.onSurfaceVariant,
    headlineStyle: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.bodyLarge,
    supportingStyle: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.bodyMedium,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    onLongClick: (() -> Unit)? = null,
) {
    val alpha = if (enabled) 1f else 0.38f
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .let {
                when {
                    !enabled || (onClick == null && onLongClick == null) -> it
                    onLongClick != null -> it.combinedClickable(onClick = { onClick?.invoke() }, onLongClick = onLongClick)
                    else -> it.clickable(onClick = onClick!!)
                }
            }
            .padding(horizontal = 16.dp, vertical = if (supporting == null) 14.dp else 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        leading?.invoke()
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(headline, style = headlineStyle, color = headlineColor.copy(alpha = alpha), maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (supporting != null) {
                Text(supporting, style = supportingStyle, color = supportingColor.copy(alpha = alpha), maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        trailing?.invoke()
    }
}

@Composable
fun Chevron() = Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
fun PlainIcon(icon: ImageVector) = Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)

/** "+ Add item" style row: primary icon and text. */
@Composable
fun AddRow(text: String, icon: ImageVector = Icons.Rounded.Add, onClick: () -> Unit) {
    GkListItem(
        text,
        leading = { Icon(icon, null, tint = MaterialTheme.colorScheme.primary) },
        headlineColor = MaterialTheme.colorScheme.primary,
        onClick = onClick,
    )
}

// Icons, tiles and avatars -------------------------------------------------------------------------

@Composable
fun IconCircle(icon: ImageVector, container: Color, content: Color, size: Dp = 40.dp) {
    Box(Modifier.size(size).background(container, CircleShape), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(size * 0.6f), tint = content)
    }
}

@Composable
fun IconTile(icon: ImageVector, container: Color, content: Color, size: Dp = 48.dp) {
    Box(Modifier.size(size).background(container, RoundedCornerShape(16.dp)), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(24.dp), tint = content)
    }
}

/** Decoded app icons, shared by every list. Loading happens off the main thread. */
object IconCache {
    private val cache = android.util.LruCache<String, ImageBitmap>(300)
    private val missing = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()

    fun peek(pkg: String): ImageBitmap? = cache.get(pkg)
    fun isMissing(pkg: String) = pkg in missing

    fun load(context: android.content.Context, pkg: String): ImageBitmap? {
        cache.get(pkg)?.let { return it }
        if (pkg in missing) return null
        val bmp = Apps.icon(context, pkg)?.let { runCatching { it.toBitmap(96, 96).asImageBitmap() }.getOrNull() }
        if (bmp != null) cache.put(pkg, bmp) else missing.add(pkg)
        return bmp
    }
}

/** An app's real icon (loaded in the background); a coloured letter avatar when it isn't installed. */
@Composable
fun AppIcon(pkg: String, name: String = pkg, size: Dp = 40.dp, brand: Long? = com.igobyharshy.gatekeeper.catalog.Catalog.brandColor(pkg)) {
    val context = LocalContext.current
    val icon by produceState(IconCache.peek(pkg), pkg) {
        if (value == null && !IconCache.isMissing(pkg)) {
            value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { IconCache.load(context, pkg) }
        }
    }
    val bitmap = icon
    when {
        bitmap != null -> Image(bitmap, null, Modifier.size(size).clip(CircleShape))
        IconCache.isMissing(pkg) -> LetterAvatar(name, size, brand)
        else -> Box(Modifier.size(size).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape))
    }
}

private val avatarColors = listOf(
    0xFF1A73E8, 0xFFE8710A, 0xFF0B57D0, 0xFF7C4DFF, 0xFFF4511E, 0xFFD50000,
    0xFF1E8E3E, 0xFFC2185B, 0xFF5D4037, 0xFF455A64, 0xFF6A9F5B, 0xFFE6B800,
)

@Composable
fun LetterAvatar(name: String, size: Dp = 40.dp, brand: Long? = null) {
    val color = Color(brand ?: avatarColors[(name.hashCode() and 0x7fffffff) % avatarColors.size])
    Box(Modifier.size(size).background(color, CircleShape), contentAlignment = Alignment.Center) {
        Text(name.take(1).uppercase(), color = Color.White, style = MaterialTheme.typography.titleMedium)
    }
}

/** Rounded tile holding an icon (hero and status cards). [polygon] is ignored: kept for callers. */
@Composable
fun ShapeIcon(
    icon: ImageVector,
    size: Dp,
    container: Color,
    content: Color,
    polygon: RoundedPolygon = MaterialShapes.Cookie9Sided,
    iconSize: Dp = size * 0.36f,
) {
    @Suppress("UNUSED_VARIABLE") val unused = polygon
    Box(Modifier.size(size).clip(RoundedCornerShape(size * 0.28f)).background(container), contentAlignment = Alignment.Center) {
        Icon(icon, null, Modifier.size(iconSize), tint = content)
    }
}

// Buttons --------------------------------------------------------------------------------------------

@Composable
fun BigButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        modifier = modifier.fillMaxWidth().height(48.dp),
        contentPadding = PaddingValues(horizontal = 24.dp),
    ) {
        if (icon != null) { Icon(icon, null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun BigTonalButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, enabled: Boolean = true) {
    FilledTonalButton(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        modifier = modifier.fillMaxWidth().height(48.dp),
        contentPadding = PaddingValues(horizontal = 24.dp),
    ) {
        if (icon != null) { Icon(icon, null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun BigOutlinedButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    OutlinedButton(onClick = onClick, shape = CircleShape, modifier = modifier.fillMaxWidth().height(48.dp)) {
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

/** 40dp button used inside rows ("Enable", "Set up"). */
@Composable
fun SmallButton(text: String, onClick: () -> Unit, filled: Boolean, icon: ImageVector? = null) {
    val padding = PaddingValues(horizontal = 16.dp)
    if (filled) {
        Button(onClick = onClick, shape = CircleShape, contentPadding = padding, modifier = Modifier.height(36.dp)) {
            if (icon != null) { Icon(icon, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)) }
            Text(text, style = MaterialTheme.typography.labelLarge)
        }
    } else {
        FilledTonalButton(onClick = onClick, shape = CircleShape, contentPadding = padding, modifier = Modifier.height(36.dp)) {
            if (icon != null) { Icon(icon, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)) }
            Text(text, style = MaterialTheme.typography.labelLarge)
        }
    }
}

/** M3 Expressive switch: a check in the thumb when on. */
@Composable
fun GkSwitch(checked: Boolean, onChange: (Boolean) -> Unit, enabled: Boolean = true) {
    androidx.compose.material3.Switch(
        checked = checked,
        onCheckedChange = onChange,
        enabled = enabled,
        thumbContent = if (checked) ({ Icon(Icons.Rounded.Check, null, Modifier.size(16.dp)) }) else null,
    )
}

// Chips -----------------------------------------------------------------------------------------------

@Composable
fun StatusChip(text: String, active: Boolean, icon: ImageVector? = null) {
    val bg = if (active) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh
    val fg = if (active) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        Modifier.height(22.dp).background(bg, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(16.dp), tint = fg)
        Text(text, style = MaterialTheme.typography.labelMedium, color = fg)
    }
}

/** Single-select filter chips with a check on the selected one (e.g. "30 min · 45 min · 1 hour"). */
@Composable
fun <T> ChoiceChips(values: List<T>, selected: T?, label: (T) -> String, enabled: Boolean = true, onPick: (T) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        values.forEach { v ->
            val on = v == selected
            FilterChip(
                selected = on,
                enabled = enabled,
                onClick = { onPick(v) },
                label = { Text(label(v)) },
                leadingIcon = if (on) ({ Icon(Icons.Rounded.Check, null, Modifier.size(18.dp)) }) else null,
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                    selectedLabelColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    selectedLeadingIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                ),
            )
        }
    }
}

/** Seven 48dp day circles, filled when on. */
@Composable
fun DayCircles(days: Set<Int>, onChange: (Set<Int>) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        (1..7).forEach { d ->
            val on = d in days
            val bg by animateColorAsState(if (on) MaterialTheme.colorScheme.primary else Gk.colors.card, label = "day")
            Box(
                Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(bg)
                    .let { if (on) it else it.border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape) }
                    .clickable {
                        val next = if (on) days - d else days + d
                        if (next.isNotEmpty()) onChange(next)
                    },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    Describe.dayName(d).take(1),
                    style = MaterialTheme.typography.titleSmall,
                    color = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                )
            }
        }
    }
}

// Search ----------------------------------------------------------------------------------------------

@Composable
fun SearchPill(query: String, onChange: (String) -> Unit, placeholder: String = "Search apps") {
    Row(
        Modifier.fillMaxWidth().height(48.dp).background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(24.dp)).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(Icons.Rounded.Search, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Box(Modifier.weight(1f)) {
            if (query.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            BasicTextField(
                value = query,
                onValueChange = onChange,
                singleLine = true,
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface),
                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (query.isNotEmpty()) IconButton(onClick = { onChange("") }) { Icon(Icons.Rounded.Close, "Clear") }
    }
}

// Sheets ------------------------------------------------------------------------------------------------

@Composable
fun GkSheet(onDismiss: () -> Unit, title: String, subtitle: String? = null, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Gk.colors.sheet,
        contentColor = MaterialTheme.colorScheme.onSurface,
    ) {
        Column(
            Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            content()
        }
    }
}

/** Centered empty state inside a card: title, one line, one tonal button. */
@Composable
fun EmptyCard(title: String, body: String, button: String, icon: ImageVector, onClick: () -> Unit) {
    GkCard {
        Column(
            Modifier.fillMaxWidth().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            Spacer(Modifier.height(4.dp))
            SmallButton(button, onClick, filled = false, icon = icon)
        }
    }
}

/** Number + label used in stats ("41 blocks"). */
@Composable
fun BigNumber(value: String, label: String) {
    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(value, style = MaterialTheme.typography.displaySmall, color = MaterialTheme.colorScheme.onSurface)
        Text(label, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal), color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(bottom = 8.dp))
    }
}
