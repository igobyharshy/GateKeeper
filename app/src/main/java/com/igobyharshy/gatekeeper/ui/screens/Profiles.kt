package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.clip
import com.igobyharshy.gatekeeper.ui.BlockingSide
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.Computer
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.PhoneAndroid
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import com.igobyharshy.gatekeeper.cloud.BrowserConfig
import com.igobyharshy.gatekeeper.cloud.BrowserRule
import com.igobyharshy.gatekeeper.cloud.CloudStore
import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.Tab
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import androidx.compose.material.icons.rounded.Public
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkCard
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.IconTile
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import com.igobyharshy.gatekeeper.ui.components.SmallButton
import com.igobyharshy.gatekeeper.ui.components.StatusChip
import com.igobyharshy.gatekeeper.ui.components.TabHeader
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.coroutines.launch

/**
 * Blocking: one flow on every device. This phone's blocking comes first; your computers' is one
 * tab away. The web app does the same the other way round.
 */
@Composable
fun BlockingTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val remote by remember { ProfileSync.remote(context) }.collectAsStateWithLifecycle()
    val locked = state.strict.isLocked()
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val key = resumeKey()
    val settingsLeft = remember(key) { Permissions.checklist.count { !Permissions.granted(context, it) } }
    val signedIn = remember(key) { CloudStore(context).session != null }
    var pausing by remember { mutableStateOf<Profile?>(null) }
    val side = vm.blockingSide
    // Coming back here (e.g. from the web editor) picks up changes from the other devices.
    LaunchedEffect(Unit) { ProfileSync.sync(context) }

    val profiles = state.profiles
    val pc = remote.pcStrict
    val pcLocked = pc?.locked == true
    val now = rememberNow()

    Box(modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 96.dp)) {
            Column(Modifier.padding(horizontal = 16.dp)) {
                TabHeader(
                    "Blocking",
                    if (side == BlockingSide.PHONE) "What Gatekeeper blocks on this phone"
                    else "What Gatekeeper blocks in your browsers. They pick up changes within a minute.",
                )
            }
            WebTabs(
                listOf(BlockingSide.PHONE to "Phone", BlockingSide.COMPUTER to "Computer"),
                side,
                icons = mapOf(BlockingSide.PHONE to Icons.Outlined.PhoneAndroid, BlockingSide.COMPUTER to Icons.Outlined.Computer),
                onSelect = { vm.blockingSide = it },
            )
            Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (side == BlockingSide.PHONE) {
                    val weekStart = java.time.LocalDate.now().minusDays(6).toString()
                    val week = state.stats.blocks.filterKeys { it.substringBefore('|') >= weekStart }
                    val byProfile = week.entries.groupBy { it.key.split('|').getOrNull(1).orEmpty() }.mapValues { (_, v) -> v.sumOf { it.value } }

                    if (settingsLeft > 0) {
                        Banner(
                            icon = { Icon(Icons.Rounded.Info, null, tint = MaterialTheme.colorScheme.primary) },
                            title = "${Describe.count(settingsLeft, "setting")} left",
                            body = "Blocking needs these to work everywhere",
                            action = { SmallButton("Finish setup", { nav.navigate(Routes.SETUP) }, filled = true) },
                        )
                    }
                    StrictRow(
                        on = state.strict.enabled,
                        locked = locked,
                        line = when {
                            !state.strict.enabled -> "Off · profiles can be changed any time"
                            locked -> "On · this phone's profiles are locked"
                            else -> "Unlocked for now · locks again soon"
                        },
                        onClick = { nav.navigate(Routes.STRICT) },
                    )
                    if (profiles.isEmpty()) {
                        EmptyState(Icons.Outlined.PhoneAndroid, "Nothing blocked on this phone yet", "A profile is what to block (apps, keywords, sites, Reels, Shorts…) and when.")
                    } else {
                        profiles.forEach { p ->
                            val paused = p.isPaused()
                            ProfileCard(
                                icon = Describe.typeIcon(Describe.profileType(p)),
                                title = p.name,
                                body = Describe.profileContents(context, p),
                                on = !paused,
                                chip = if (paused) (if (Describe.isPausedForever(p)) "Paused" else "Paused until ${Describe.clockAt(p.pausedUntil ?: 0)}") else Describe.whenChip(p),
                                chipIcon = if (paused) Icons.Rounded.Pause else Icons.Outlined.Schedule,
                                blocks = byProfile[p.id] ?: 0,
                                // Strict Mode never stops more blocking, only less.
                                switchEnabled = paused || !locked,
                                onClick = { nav.navigate(Routes.profile(p.id)) },
                                onSwitch = { v ->
                                    if (v) {
                                        vm.store.pauseProfile(p.id, null)
                                        scope.launch { snackbar.showSnackbar("${p.name} is on") }
                                    } else {
                                        pausing = p
                                    }
                                },
                            )
                        }
                    }
                } else {
                    StrictRow(
                        on = pc?.enabled == true,
                        locked = pcLocked,
                        line = when {
                            !signedIn -> "Sign in to see it"
                            pc == null -> "Not checked yet"
                            !pc.enabled -> "Off on your computers"
                            pcLocked -> "On · your computers' profiles are locked"
                            (pc.unlockedUntil ?: 0) > now -> "Unlocked until ${Describe.clockAt(pc.unlockedUntil ?: 0)}"
                            else -> "On · not locked right now"
                        },
                        onClick = { nav.navigate(Routes.web("/settings/strict", "Strict Mode on computers")) },
                    )
                    when {
                        !signedIn -> EmptyState(
                            Icons.Outlined.Language, "Sign in to see your computers' blocking", "Sites, YouTube channels and keywords blocked in Chrome, Edge and Firefox.",
                            button = "Sign in", onButton = { vm.tab = Tab.DASHBOARD },
                        )
                        remote.browserProfiles.isEmpty() -> EmptyState(
                            Icons.Outlined.Language, "Nothing blocked in your browsers yet", "Block a site, a YouTube channel, or a keyword on one site only, like “anime” only on Pinterest.",
                        )
                        else -> remote.browserProfiles.forEach { b ->
                            ProfileCard(
                                icon = Icons.Outlined.Language,
                                title = b.name.ifBlank { "Browser profile" },
                                body = BrowserText.rules(b.cfg),
                                on = b.enabled,
                                chip = if (b.enabled) BrowserText.summary(b.cfg) else "Off",
                                chipIcon = Icons.Outlined.Schedule,
                                blocks = 0,
                                switchEnabled = !b.enabled || !pcLocked,
                                onClick = { nav.navigate(Routes.web("/blocking/browser/${b.id}", b.name.ifBlank { "Browser profile" })) },
                                onSwitch = { v ->
                                    scope.launch {
                                        val ok = ProfileSync.setBrowserProfile(context, b.id, v)
                                        snackbar.showSnackbar(
                                            when {
                                                !ok && !v && pcLocked -> "Your computers are in Strict Mode. Unlock it there first."
                                                !ok -> "Couldn't change it. Check your connection."
                                                v -> "${b.name} is on. Browsers pick it up within a minute."
                                                else -> "${b.name} is off. Browsers pick it up within a minute."
                                            },
                                        )
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }

        // The same big button as on the web. It adds to the side you're looking at.
        if (side == BlockingSide.PHONE || signedIn) {
            ExtendedFloatingActionButton(
                onClick = {
                    if (side == BlockingSide.PHONE) {
                        vm.newDraft()
                        nav.navigate(Routes.editor(Routes.NEW))
                    } else {
                        nav.navigate(Routes.web("/blocking/browser/new", "New browser profile"))
                    }
                },
                icon = { Icon(Icons.Rounded.Add, null) },
                text = { Text("New profile", style = MaterialTheme.typography.labelLarge) },
                containerColor = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
            )
        }
    }

    pausing?.let { p ->
        PauseSheet(p.name, onDismiss = { pausing = null }) { until ->
            vm.store.pauseProfile(p.id, until)
            pausing = null
            scope.launch {
                val r = snackbar.showSnackbar("${p.name} is paused", actionLabel = "Undo")
                if (r == SnackbarResult.ActionPerformed) vm.store.pauseProfile(p.id, null)
            }
        }
    }
}

/** Strict Mode for this side (the phone's own, or your computers'), as a card row. */
@Composable
private fun StrictRow(on: Boolean, locked: Boolean, line: String, onClick: () -> Unit) {
    Surface(onClick = onClick, shape = RoundedCornerShape(12.dp), color = Gk.colors.card, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(start = 16.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            LeadIcon(if (locked) Icons.Rounded.Lock else Icons.Rounded.LockOpen, on = on)
            Column(Modifier.weight(1f)) {
                Text("Strict Mode", style = WebType.titleMedium)
                Text(line, style = WebType.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Chevron()
        }
    }
}

/** The web's `.tabs`: left-aligned labels, a 3dp indicator under the selected one, a hairline below. */
@Composable
fun <T> WebTabs(items: List<Pair<T, String>>, selected: T, icons: Map<T, ImageVector> = emptyMap(), onSelect: (T) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.padding(horizontal = 16.dp)) {
            items.forEach { (value, label) ->
                val on = value == selected
                val color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                Box(
                    Modifier.height(44.dp).clip(RoundedCornerShape(topStart = 8.dp, topEnd = 8.dp)).clickable(role = androidx.compose.ui.semantics.Role.Tab) { onSelect(value) }.padding(horizontal = 12.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        icons[value]?.let { Icon(it, null, Modifier.size(18.dp), tint = color) }
                        Text(label, style = WebType.titleMedium.copy(fontSize = 14.sp), color = color)
                    }
                    // matchParentSize: the indicator follows the tab's width instead of stretching it.
                    if (on) {
                        Box(Modifier.matchParentSize(), contentAlignment = Alignment.BottomCenter) {
                            Box(Modifier.fillMaxWidth().height(3.dp).background(MaterialTheme.colorScheme.primary, RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp)))
                        }
                    }
                }
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(MaterialTheme.colorScheme.outlineVariant))
    }
}

/** Like the web's `.section-head`: icon, title and one muted line. */
@Composable
fun SectionHead(icon: ImageVector, title: String, subtitle: String?) {
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 16.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Icon(icon, null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f)) {
            Text(title, style = WebType.titleMedium)
            if (subtitle != null) Text(subtitle, style = WebType.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** The web's `.notice`: a quiet line with an icon. */
@Composable
fun Notice(icon: ImageVector, text: String) {
    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(text, style = WebType.bodyMedium)
        }
    }
}

/** An empty section: centred icon, title, one line and an optional button (the web's `Empty`). */
@Composable
private fun EmptyState(icon: ImageVector, title: String, body: String, button: String? = null, onButton: () -> Unit = {}) {
    GkCard {
        Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            IconTile(icon, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer, 48.dp)
            Spacer(Modifier.height(2.dp))
            Text(title, style = WebType.titleMedium)
            Text(body, style = WebType.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            if (button != null) {
                Spacer(Modifier.height(4.dp))
                SmallButton(button, onButton, filled = false)
            }
        }
    }
}

/** Rounded status banner used for "Strict Mode is off" and "3 settings left". */
@Composable
fun Banner(icon: @Composable () -> Unit, title: String, body: String, action: @Composable () -> Unit) {
    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(start = 16.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            icon()
            Column(Modifier.weight(1f).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(body, style = MaterialTheme.typography.bodySmall)
            }
            action()
        }
    }
}

@Composable
fun ProfileTile(p: Profile, size: androidx.compose.ui.unit.Dp = 48.dp) {
    val type = Describe.profileType(p)
    val (bg, fg) = Describe.typeColors(type, MaterialTheme.colorScheme)
    IconTile(Describe.typeIcon(type), bg, fg, size)
}

/** The web's `.profile-card`: icon, name, contents and a switch; when it blocks underneath. */
@Composable
private fun ProfileCard(
    icon: ImageVector,
    title: String,
    body: String,
    on: Boolean,
    chip: String,
    chipIcon: ImageVector,
    blocks: Int,
    switchEnabled: Boolean,
    onClick: () -> Unit,
    onSwitch: (Boolean) -> Unit,
) {
    Surface(onClick = onClick, shape = RoundedCornerShape(12.dp), color = Gk.colors.card, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                LeadIcon(icon, on)
                Column(Modifier.weight(1f)) {
                    Text(title, style = WebType.titleMedium, color = if (on) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(body, style = WebType.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                GkSwitch(on, onSwitch, enabled = switchEnabled)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                WebChip(chip, chipIcon)
                if (blocks > 0) WebChip("${Describe.count(blocks, "block")} this week", Icons.Outlined.Block)
            }
        }
    }
}

/** The web's `.lead-icon`: 36dp, radius 10, tinted when on. */
@Composable
fun LeadIcon(icon: ImageVector, on: Boolean) {
    Box(
        Modifier.size(36.dp).background(if (on) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(10.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, null, Modifier.size(20.dp), tint = if (on) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** The web's `.status-chip`: 26dp, surface-high, 12/16 Medium with a 14dp icon. */
@Composable
fun WebChip(text: String, icon: ImageVector?) {
    Row(
        Modifier.height(26.dp).background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(8.dp)).padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(text, style = WebType.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The web app's type scale (`.t-tm`, `.t-bm`, `.t-bs`, `.t-lm`), for screens that sit next to web tabs. */
object WebType {
    val titleMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium, letterSpacing = 0.1.sp)
    val bodyMedium = TextStyle(fontSize = 13.sp, lineHeight = 18.sp, letterSpacing = 0.1.sp)
    val bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 0.2.sp)
    val labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium, letterSpacing = 0.3.sp)
}

/** Browser profiles in words, the same as the web (shared/rules.ts describeRule, Blocking.tsx summary). */
object BrowserText {
    private val fields = mapOf("app" to "App", "title" to "Title", "domain" to "Site", "url" to "URL", "page" to "Page text", "ytChannel" to "YouTube channel", "ytCategory" to "YouTube category", "any" to "Anything")
    private val ops = mapOf("contains" to "contains", "equals" to "is", "prefix" to "starts with", "suffix" to "ends with", "regex" to "matches regex")

    private fun cond(r: BrowserRule) = "${fields[r.field] ?: r.field} ${ops[r.op] ?: r.op} “${r.value}”"
    fun rule(r: BrowserRule) = (listOf(r) + r.and).joinToString(" and ") { cond(it) }
    fun rules(c: BrowserConfig) = if (c.block.isEmpty()) "Nothing added yet" else c.block.joinToString(" · ") { rule(it) }

    fun summary(c: BrowserConfig): String {
        val parts = mutableListOf<String>()
        parts += if (c.allowanceMinutes > 0) "${c.allowanceMinutes} min a day, then blocked" else "Always blocked"
        val d = c.days + List((7 - c.days.size).coerceAtLeast(0)) { false }
        parts += when {
            d.all { it } -> "every day"
            d.take(5).all { it } && !d[5] && !d[6] -> "weekdays"
            else -> "${d.count { it }} days a week"
        }
        if (c.from != c.to) parts += "${Describe.clock(c.from)}–${Describe.clock(c.to)}"
        return parts.joinToString(" · ")
    }
}

@Composable
fun PauseSheet(name: String, onDismiss: () -> Unit, onPick: (Long) -> Unit) {
    val now = System.currentTimeMillis()
    GkSheet(onDismiss = onDismiss, title = "Pause $name") {
        ListGroup {
            listOf(
                "For 15 minutes" to now + 15 * 60_000L,
                "For 1 hour" to now + 60 * 60_000L,
                "Until I turn it back on" to Long.MAX_VALUE,
            ).forEach { (label, until) ->
                item { GkListItem(label, onClick = { onPick(until) }) }
            }
        }
        Spacer(Modifier.size(8.dp))
    }
}
