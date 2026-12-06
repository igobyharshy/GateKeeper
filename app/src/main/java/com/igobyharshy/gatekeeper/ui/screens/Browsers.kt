package com.igobyharshy.gatekeeper.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.BigTonalButton
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkTopBar
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.NavIcon
import com.igobyharshy.gatekeeper.ui.components.SearchPill
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.segmentShape
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.InstalledApp

/**
 * Settings › This phone › Browsers: where sites, keywords, channels and adult content are blocked.
 * The built-in browsers, plus any browser you add (beta: its address bar may not be found).
 */
@Composable
fun SupportedBrowsersScreen(vm: AppViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    var picking by remember { mutableStateOf(false) }
    val added = state.settings.addedBrowsers.toList()
    val context = LocalContext.current

    if (picking) {
        LaunchedEffect(Unit) { vm.loadApps() }
        val apps by vm.installedApps.collectAsStateWithLifecycle()
        val known = Catalog.browsers.map { it.pkg }.toSet() + added
        BackHandler { picking = false }
        PickApps(
            title = "Add a browser",
            apps = apps.filter { it.pkg !in known },
            onClose = { picking = false },
            onConfirm = { picked ->
                vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers + picked) }
                picking = false
            },
        )
        return
    }

    GkScreen(title = "Browsers", onNav = onBack, bottom = { BigTonalButton("Add a browser", { picking = true }, icon = Icons.Rounded.Add) }) {
        ListGroup {
            Catalog.browsers.forEach { app ->
                item {
                    GkListItem(app.name, if (Apps.isInstalled(context, app.pkg)) null else "Not installed", leading = { AppIcon(app.pkg, app.name) })
                }
            }
        }
        if (added.isNotEmpty()) {
            SectionLabel("Added by you")
            ListGroup {
                added.forEach { pkg ->
                    item {
                        val name = Apps.label(context, pkg)
                        GkListItem(
                            name, "Beta",
                            leading = { AppIcon(pkg, name) },
                            trailing = { IconButton(onClick = { vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers - pkg) } }) { Icon(Icons.Rounded.Close, "Remove") } },
                        )
                    }
                }
            }
        }
    }
}

/** Pick installed apps (a lazy list, so long app lists stay smooth). */
@Composable
private fun PickApps(title: String, apps: List<InstalledApp>, onClose: () -> Unit, onConfirm: (Set<String>) -> Unit) {
    var selected by remember { mutableStateOf(emptySet<String>()) }
    var query by remember { mutableStateOf("") }
    val list = apps.filter { query.isBlank() || it.label.contains(query, ignoreCase = true) }.sortedBy { it.label.lowercase() }
    Scaffold(
        containerColor = Gk.colors.background,
        topBar = { GkTopBar(title, onClose, NavIcon.CLOSE, "Add", selected.isNotEmpty(), { onConfirm(selected) }) },
    ) { padding ->
        LazyColumn(
            Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            item(key = "search") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                    SearchPill(query, { query = it })
                    if (apps.isEmpty()) Hint("Loading apps…")
                }
            }
            itemsIndexed(list, key = { _, app -> app.pkg }) { i, app ->
                val on = app.pkg in selected
                Surface(shape = segmentShape(i, list.size), color = Gk.colors.card, contentColor = MaterialTheme.colorScheme.onSurface) {
                    GkListItem(
                        app.label,
                        leading = { AppIcon(app.pkg, app.label) },
                        trailing = { Checkbox(checked = on, onCheckedChange = { selected = if (it) selected + app.pkg else selected - app.pkg }) },
                        onClick = { selected = if (on) selected - app.pkg else selected + app.pkg },
                    )
                }
            }
        }
    }
}
