@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.EmptyState
import com.igobyharshy.gatekeeper.ui.components.IconBadge

@Composable
fun ProfilesTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier) {
    val state by vm.state.collectAsStateWithLifecycle()
    val locked = state.strict.isLocked()
    val scroll = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
    var pausing by remember { mutableStateOf<Profile?>(null) }
    var deleting by remember { mutableStateOf<Profile?>(null) }

    Scaffold(
        modifier = modifier.nestedScroll(scroll.nestedScrollConnection),
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            LargeTopAppBar(
                title = { Text("Profiles") },
                scrollBehavior = scroll,
                colors = TopAppBarDefaults.largeTopAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { vm.newDraft(); nav.navigate(Routes.profile(Routes.NEW)) },
                icon = { Icon(Icons.Outlined.Add, null) },
                text = { Text("New profile") },
            )
        },
    ) { padding ->
        if (state.profiles.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                EmptyState(Icons.Outlined.Folder, "No profiles yet", "A profile holds what to block and when.")
            }
            return@Scaffold
        }
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(state.profiles, key = { it.id }) { p ->
                ProfileCard(
                    p = p,
                    locked = locked,
                    onOpen = { vm.editDraft(p.id); nav.navigate(Routes.profile(p.id)) },
                    onDuplicate = { vm.store.duplicateProfile(p.id) },
                    onPause = { pausing = p },
                    onResume = { vm.store.pauseProfile(p.id, null) },
                    onDelete = { deleting = p },
                )
            }
        }
    }

    pausing?.let { p ->
        PauseDialog(onPick = { until -> vm.store.pauseProfile(p.id, until); pausing = null }, onDismiss = { pausing = null })
    }
    deleting?.let { p ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete ${p.name}?") },
            text = { Text("Its items and conditions go too.") },
            confirmButton = { TextButton(onClick = { vm.store.deleteProfile(p.id); deleting = null }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun ProfileCard(
    p: Profile,
    locked: Boolean,
    onOpen: () -> Unit,
    onDuplicate: () -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onDelete: () -> Unit,
) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    val paused = p.isPaused()
    Card(
        onClick = onOpen,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLowest),
        shape = MaterialTheme.shapes.large,
    ) {
        Row(Modifier.padding(start = 16.dp, top = 16.dp, bottom = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBadge(Icons.Outlined.Folder, 48.dp)
            Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
                Text(p.name, style = MaterialTheme.typography.titleMedium)
                Text(
                    Describe.profileStatus(p),
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (paused) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.primary,
                )
                if (p.items.isNotEmpty()) {
                    Text(
                        p.items.joinToString(" · ") { Describe.itemSummary(context, it) },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                    )
                }
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Outlined.MoreVert, "More") }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem(text = { Text("Edit") }, leadingIcon = { Icon(Icons.Outlined.Edit, null) }, onClick = { menu = false; onOpen() })
                    DropdownMenuItem(text = { Text("Duplicate") }, leadingIcon = { Icon(Icons.Outlined.ContentCopy, null) }, onClick = { menu = false; onDuplicate() })
                    if (paused) {
                        DropdownMenuItem(text = { Text("Resume") }, leadingIcon = { Icon(Icons.Outlined.PlayArrow, null) }, onClick = { menu = false; onResume() })
                    } else {
                        DropdownMenuItem(
                            text = { Text("Pause") },
                            leadingIcon = { Icon(if (locked) Icons.Outlined.Lock else Icons.Outlined.Pause, null) },
                            enabled = !locked,
                            onClick = { menu = false; onPause() },
                        )
                    }
                    DropdownMenuItem(
                        text = { Text("Delete") },
                        leadingIcon = { Icon(if (locked) Icons.Outlined.Lock else Icons.Outlined.Delete, null) },
                        enabled = !locked,
                        onClick = { menu = false; onDelete() },
                    )
                }
            }
        }
    }
}

@Composable
private fun PauseDialog(onPick: (Long) -> Unit, onDismiss: () -> Unit) {
    val now = System.currentTimeMillis()
    val options = listOf(
        "15 minutes" to now + 15 * 60_000L,
        "1 hour" to now + 60 * 60_000L,
        "Until I resume" to Long.MAX_VALUE,
    )
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Pause for") },
        text = {
            Column {
                options.forEach { (label, until) ->
                    Text(
                        label,
                        style = MaterialTheme.typography.bodyLarge,
                        modifier = Modifier.fillMaxWidth().clickable { onPick(until) }.padding(vertical = 14.dp),
                    )
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
