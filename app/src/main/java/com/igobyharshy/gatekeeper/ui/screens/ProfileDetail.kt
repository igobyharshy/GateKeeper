package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Label
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.Tab
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.BigNumber
import com.igobyharshy.gatekeeper.ui.components.GkCard
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.IconCircle
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.ListGroupScope
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.StatusChip
import kotlinx.coroutines.launch
import java.time.LocalDate

private const val MINDFUL_SECONDS = 10

/** 3b · A profile: what it blocks, when, and this week's blocks. Editing starts here. */
@Composable
fun ProfileDetailScreen(vm: AppViewModel, id: String, startEdit: Boolean, nav: NavHostController) {
    val state by vm.state.collectAsStateWithLifecycle()
    val p = state.profiles.firstOrNull { it.id == id }
    if (p == null) {
        LaunchedEffect(Unit) { nav.popBackStack() }
        return
    }
    val locked = state.strict.isLocked()
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    var lockedDialog by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var pausing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }

    fun openEditor() {
        vm.editDraft(p.id)
        nav.navigate(Routes.editor(p.id))
    }

    GkScreen(
        title = "",
        onNav = { nav.popBackStack() },
        topActions = {
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Rounded.MoreVert, "More") }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, shape = RoundedCornerShape(16.dp)) {
                    DropdownMenuItem(text = { Text("Duplicate") }, leadingIcon = { Icon(Icons.Rounded.ContentCopy, null) }, onClick = {
                        menu = false; vm.store.duplicateProfile(p.id)
                        scope.launch { snackbar.showSnackbar("Copy of ${p.name} added, paused") }
                    })
                    if (p.isPaused()) {
                        DropdownMenuItem(text = { Text("Resume") }, leadingIcon = { Icon(Icons.Rounded.PlayArrow, null) }, onClick = {
                            menu = false; vm.store.pauseProfile(p.id, null)
                        })
                    } else {
                        DropdownMenuItem(text = { Text("Pause") }, enabled = !locked, leadingIcon = { Icon(Icons.Rounded.Pause, null) }, onClick = {
                            menu = false; pausing = true
                        })
                    }
                    DropdownMenuItem(text = { Text("Delete") }, enabled = !locked, leadingIcon = { Icon(Icons.Rounded.Delete, null) }, onClick = {
                        menu = false; deleting = true
                    })
                }
            }
        },
        bottom = {
            MindfulEditButton(
                mindful = state.settings.mindfulEdits,
                onBlocked = if (locked) ({ lockedDialog = true }) else null,
                onEdit = ::openEditor,
            )
        },
    ) {
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            ProfileTile(p, 56.dp)
            Column(Modifier.padding(start = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(p.name, style = MaterialTheme.typography.headlineMedium)
                if (p.isPaused()) StatusChip("Paused", active = false, icon = Icons.Rounded.Pause)
                else StatusChip("On · ${Describe.whenChip(p)}", active = true, icon = Icons.Rounded.CheckCircle)
            }
        }
        ProfileContents(p)
        SectionLabel("This week")
        WeekStatsCard(state, p.id)
    }

    if (lockedDialog) {
        AlertDialog(
            onDismissRequest = { lockedDialog = false },
            icon = { Icon(Icons.Rounded.Lock, null) },
            title = { Text("Strict Mode is on") },
            text = { Text("Unlock Strict Mode to edit this profile.") },
            confirmButton = { TextButton(onClick = { lockedDialog = false; vm.tab = Tab.STRICT; nav.popBackStack(Routes.MAIN, false) }) { Text("Go to Strict Mode") } },
            dismissButton = { TextButton(onClick = { lockedDialog = false }) { Text("Cancel") } },
        )
    }
    if (pausing) {
        PauseSheet(p.name, onDismiss = { pausing = false }) { until -> vm.store.pauseProfile(p.id, until); pausing = false }
    }
    if (deleting) {
        AlertDialog(
            onDismissRequest = { deleting = false },
            title = { Text("Delete ${p.name}?") },
            text = { Text("Its items and conditions are deleted too.") },
            confirmButton = { TextButton(onClick = { deleting = false; vm.store.deleteProfile(p.id); nav.popBackStack() }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { deleting = false }) { Text("Cancel") } },
        )
    }
}

/** "What it blocks" and "When it blocks", read-only. App sections are listed per app (4c). */
@Composable
fun ProfileContents(p: Profile) {
    val context = LocalContext.current
    SectionLabel(if (p.mode == com.igobyharshy.gatekeeper.model.Mode.ALLOW_ONLY) "Allowed apps" else "What it blocks")
    ListGroup {
        p.items.forEach { item ->
            if (item is Item.Sections) {
                item.sections.mapNotNull { Catalog.section(it.sectionId) }.groupBy { it.pkg }.forEach { (pkg, defs) ->
                    item {
                        GkListItem(
                            defs.first().appName,
                            defs.joinToString(", ") { it.name },
                            leading = { AppIcon(pkg, defs.first().appName) },
                        )
                    }
                }
            } else {
                itemRow(context, item)
            }
        }
        if (p.items.isEmpty()) item { GkListItem("Nothing added yet") }
    }
    SectionLabel("When it blocks")
    ListGroup {
        if (p.conditions.isEmpty()) {
            item { GkListItem("Time", "All day, every day", leading = { ConditionCircle(Icons.Rounded.Schedule) }) }
        }
        p.conditions.forEach { c ->
            item { GkListItem(Describe.conditionTitle(c), Describe.conditionSummary(c), leading = { ConditionCircle(Describe.conditionIcon(c)) }) }
        }
    }
}

private fun ListGroupScope.itemRow(context: android.content.Context, item: Item) = item {
    val type = Describe.itemType(item)
    val (bg, fg) = Describe.typeColors(type, MaterialTheme.colorScheme)
    GkListItem(Describe.itemTitle(item), Describe.itemSummary(context, item), leading = { IconCircle(Describe.itemIcon(item), bg, fg) })
}

@Composable
fun ConditionCircle(icon: ImageVector) {
    val c = MaterialTheme.colorScheme
    IconCircle(icon, c.surfaceContainerHigh, c.onSurfaceVariant)
}

/**
 * "Edit profile": opening a profile starts a 10 s countdown inside the button (no cancel). When it
 * fills up, the button becomes tappable. Strict Mode keeps it locked.
 */
@Composable
fun MindfulEditButton(mindful: Boolean, onBlocked: (() -> Unit)?, onEdit: () -> Unit) {
    val progress = remember { Animatable(if (mindful) 0f else 1f) }
    LaunchedEffect(mindful, onBlocked == null) {
        if (mindful && onBlocked == null) progress.animateTo(1f, tween(MINDFUL_SECONDS * 1000, easing = LinearEasing))
    }
    val ready = onBlocked == null && progress.value >= 1f
    val c = MaterialTheme.colorScheme

    if (onBlocked == null && !ready) {
        Text(
            "Making changes? Take a moment.",
            style = MaterialTheme.typography.bodyMedium,
            color = c.onSurfaceVariant,
            modifier = Modifier.padding(bottom = 4.dp),
        )
    }
    Button(
        onClick = { if (onBlocked != null) onBlocked() else if (ready) onEdit() },
        shapes = ButtonDefaults.shapes(),
        colors = ButtonDefaults.buttonColors(containerColor = if (ready) c.primary else c.primaryContainer),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
        modifier = Modifier.fillMaxWidth().height(56.dp),
    ) {
        Box(Modifier.fillMaxWidth().fillMaxHeight(), contentAlignment = Alignment.Center) {
            if (!ready && onBlocked == null) {
                Box(Modifier.align(Alignment.CenterStart).fillMaxWidth(progress.value).fillMaxHeight().background(c.primary.copy(alpha = 0.35f)))
            }
            val fg = if (ready) c.onPrimary else c.onPrimaryContainer
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(if (onBlocked != null) Icons.Rounded.Lock else Icons.Rounded.Edit, null, Modifier.size(24.dp), tint = fg)
                Spacer(Modifier.width(8.dp))
                Text(if (onBlocked != null) "Strict Mode is on" else "Edit profile", style = MaterialTheme.typography.titleMedium, color = fg)
            }
        }
    }
}

// Stats ---------------------------------------------------------------------------------------------

private data class StatRow(val day: String, val profileId: String, val label: String, val count: Int)

/** 41 blocks, the week as bars (today highlighted) and the top items. */
@Composable
fun WeekStatsCard(state: AppState, profileId: String?) {
    val today = LocalDate.now()
    val week = (6 downTo 0).map { today.minusDays(it.toLong()) }
    val keys = week.map { it.toString() }.toSet()
    val rows = state.stats.blocks.mapNotNull { (k, v) ->
        val parts = k.split('|')
        if (parts.size == 3 && parts[0] in keys && (profileId == null || parts[1] == profileId)) StatRow(parts[0], parts[1], parts[2], v) else null
    }
    val perDay = week.map { d -> rows.filter { it.day == d.toString() }.sumOf { it.count } }
    val total = perDay.sum()
    val top = rows.groupBy { it.label }.mapValues { (_, v) -> v.sumOf { it.count } }.entries.sortedByDescending { it.value }.take(5)
    val keywords = state.profiles.flatMap { p -> p.items.filterIsInstance<Item.Keywords>().flatMap { it.words } }.map { it.lowercase() }.toSet()
    val sites = state.profiles.flatMap { p -> p.items.filterIsInstance<Item.Websites>().flatMap { it.entries } }.toSet()

    GkCard {
        Column(Modifier.padding(20.dp)) {
            BigNumber("$total", if (total == 1) "block" else "blocks")
            WeekBars(perDay, week.map { Describe.dayName(it.dayOfWeek.value).take(1) })
            if (top.isNotEmpty()) {
                Text("Top items", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 24.dp, bottom = 8.dp))
                top.forEach { (label, count) ->
                    val isKeyword = label.lowercase() in keywords
                    val icon = when {
                        isKeyword -> Icons.AutoMirrored.Rounded.Label
                        label in sites || label == "All websites" -> Icons.Rounded.Public
                        Catalog.sections.any { "${it.appName} ${it.name}" == label } -> Icons.Rounded.VideoLibrary
                        rows.any { it.label == label && it.profileId == SettingsGuard.PROFILE_ID } -> Icons.Rounded.Lock
                        else -> Icons.Rounded.Apps
                    }
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        IconCircle(icon, MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurfaceVariant, 32.dp)
                        Text(if (isKeyword) "“$label”" else label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(start = 12.dp))
                        Text("$count", style = MaterialTheme.typography.titleSmall)
                    }
                }
            }
        }
    }
}

@Composable
private fun WeekBars(values: List<Int>, labels: List<String>) {
    val max = (values.maxOrNull() ?: 0).coerceAtLeast(1)
    Row(Modifier.fillMaxWidth().padding(top = 24.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        values.forEachIndexed { i, v ->
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val color: Color = if (i == values.lastIndex) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.primaryContainer
                Box(Modifier.width(24.dp).height(16.dp + 56.dp * (v.toFloat() / max)).clip(CircleShape).background(color))
                Text(labels[i], style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
