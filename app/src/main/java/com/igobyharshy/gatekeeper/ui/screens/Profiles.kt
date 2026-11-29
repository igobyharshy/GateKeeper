package com.igobyharshy.gatekeeper.ui.screens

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

@Composable
fun ProfilesTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val locked = state.strict.isLocked()
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val key = resumeKey()
    val settingsLeft = remember(key) { Permissions.checklist.count { !Permissions.granted(context, it) } }
    var pausing by remember { mutableStateOf<Profile?>(null) }
    var deleting by remember { mutableStateOf<Profile?>(null) }

    val profiles = state.profiles
    val on = profiles.count { !it.isPaused() }

    Box(modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            val weekStart = java.time.LocalDate.now().minusDays(6).toString()
            val week = state.stats.blocks.filterKeys { it.substringBefore('|') >= weekStart }
            val weekCount = week.values.sum()
            val byProfile = week.entries.groupBy { it.key.split('|').getOrNull(1).orEmpty() }.mapValues { (_, v) -> v.sumOf { it.value } }
            TabHeader("Blocking", "On this phone" + if (weekCount > 0) " · ${Describe.count(weekCount, "block")} this week" else "")

            if (settingsLeft > 0) {
                Banner(
                    icon = { Icon(Icons.Rounded.Info, null, tint = MaterialTheme.colorScheme.primary) },
                    title = "${Describe.count(settingsLeft, "setting")} left",
                    body = "Blocking needs these to work everywhere",
                    action = { SmallButton("Finish setup", { nav.navigate(Routes.SETUP) }, filled = true) },
                )
            }

            // Strict Mode is the phone's lock on all of this, so it lives here, not in its own tab.
            ListGroup {
                item {
                    GkListItem(
                        "Strict Mode",
                        when {
                            !state.strict.enabled -> "Off · profiles can be changed any time"
                            locked -> "On · profiles are locked"
                            else -> "Unlocked for now · locks again soon"
                        },
                        leading = { IconTile(if (locked) Icons.Rounded.Lock else Icons.Rounded.LockOpen, if (state.strict.enabled) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh, if (state.strict.enabled) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant, 40.dp) },
                        trailing = { Chevron() },
                        onClick = { nav.navigate(Routes.STRICT) },
                    )
                }
            }

            SectionLabel(if (profiles.isEmpty()) "Profiles" else "Profiles · $on of ${profiles.size} on")
            if (profiles.isEmpty()) {
                GkCard {
                    Column(
                        Modifier.fillMaxWidth().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        IconTile(Icons.Rounded.Folder, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer, 56.dp)
                        Text("No profiles yet", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "A profile is what to block (apps, keywords, sites, Reels, Shorts…) and when.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            } else {
                profiles.forEach { p ->
                    ProfileCard(
                        p = p,
                        locked = locked,
                        blocks = byProfile[p.id] ?: 0,
                        onOpen = { nav.navigate(Routes.profile(p.id)) },
                        onEdit = { nav.navigate(Routes.profile(p.id, edit = true)) },
                        onDuplicate = {
                            vm.store.duplicateProfile(p.id)
                            scope.launch { snackbar.showSnackbar("Copy of ${p.name} added, paused") }
                        },
                        onPause = { pausing = p },
                        onResume = {
                            vm.store.pauseProfile(p.id, null)
                            scope.launch { snackbar.showSnackbar("${p.name} is on") }
                        },
                        onDelete = { deleting = p },
                    )
                }
            }

            SectionLabel("On your computers")
            ListGroup {
                item {
                    GkListItem(
                        "Browser block sets",
                        "Sites and YouTube channels in Chrome, Edge and Firefox",
                        leading = { PlainIcon(Icons.Rounded.Public) },
                        trailing = { Chevron() },
                        onClick = { nav.navigate(Routes.web("/blocking", "Browser block sets")) },
                    )
                }
            }
        }

        ExtendedFloatingActionButton(
            onClick = { vm.newDraft(); nav.navigate(Routes.editor(Routes.NEW)) },
            icon = { Icon(Icons.Rounded.Add, null) },
            text = { Text("New profile", style = MaterialTheme.typography.labelLarge) },
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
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
    deleting?.let { p ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete ${p.name}?") },
            text = { Text("Its items and conditions are deleted too.") },
            confirmButton = { TextButton(onClick = { vm.store.deleteProfile(p.id); deleting = null }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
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

@Composable
private fun ProfileCard(
    p: Profile,
    locked: Boolean,
    blocks: Int,
    onOpen: () -> Unit,
    onEdit: () -> Unit,
    onDuplicate: () -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onDelete: () -> Unit,
) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    val paused = p.isPaused()
    Surface(onClick = onOpen, shape = RoundedCornerShape(12.dp), color = Gk.colors.card, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(start = 16.dp, top = 16.dp, bottom = 16.dp, end = 4.dp)) {
            ProfileTile(p)
            Column(Modifier.weight(1f).padding(start = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(p.name, style = MaterialTheme.typography.titleMedium)
                Text(Describe.profileContents(context, p), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                Spacer(Modifier.height(4.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (paused) StatusChip(if (Describe.isPausedForever(p)) "Paused" else "Paused until ${Describe.clockAt(p.pausedUntil ?: 0)}", active = false, icon = Icons.Rounded.Pause)
                    else StatusChip(Describe.whenChip(p), active = true)
                    if (blocks > 0) Text("${Describe.count(blocks, "block")} this week", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Rounded.MoreVert, "More") }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, shape = RoundedCornerShape(16.dp)) {
                    DropdownMenuItem(text = { Text("Edit") }, leadingIcon = { Icon(Icons.Rounded.Edit, null) }, onClick = { menu = false; onEdit() })
                    DropdownMenuItem(text = { Text("Duplicate") }, leadingIcon = { Icon(Icons.Rounded.ContentCopy, null) }, onClick = { menu = false; onDuplicate() })
                    if (paused) {
                        DropdownMenuItem(text = { Text("Resume") }, leadingIcon = { Icon(Icons.Rounded.PlayArrow, null) }, onClick = { menu = false; onResume() })
                    } else {
                        DropdownMenuItem(
                            text = { Text("Pause") },
                            leadingIcon = { Icon(if (locked) Icons.Rounded.Lock else Icons.Rounded.Pause, null) },
                            enabled = !locked,
                            onClick = { menu = false; onPause() },
                        )
                    }
                    DropdownMenuItem(
                        text = { Text("Delete") },
                        leadingIcon = { Icon(if (locked) Icons.Rounded.Lock else Icons.Rounded.Delete, null) },
                        enabled = !locked,
                        onClick = { menu = false; onDelete() },
                    )
                }
            }
        }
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
