@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.igobyharshy.gatekeeper.catalog.KnownApp
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.ChipInput
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SubScreen
import com.igobyharshy.gatekeeper.ui.components.SwitchRow
import com.igobyharshy.gatekeeper.util.Apps

/** Opens the editor for one item of the draft profile. [index] = -1 adds a new one. */
@Composable
fun ItemEditor(vm: AppViewModel, type: String, index: Int, onDone: () -> Unit) {
    val draft by vm.draft.collectAsStateWithLifecycle()
    val existing = draft?.items?.getOrNull(index)
    fun save(item: Item?) {
        if (item != null) vm.putItem(index, item) else if (existing != null) vm.removeItem(index)
        onDone()
    }
    when (type) {
        "keywords" -> KeywordsEditor(vm, existing as? Item.Keywords, ::save, onDone)
        "apps" -> AppsEditor(vm, existing as? Item.Apps, ::save, onDone)
        "websites" -> WebsitesEditor(existing as? Item.Websites, ::save, onDone)
        "sections" -> SectionsEditor(existing as? Item.Sections, ::save, onDone)
        else -> LaunchedEffect(Unit) { onDone() }
    }
}

@Composable
private fun DoneBar(enabled: Boolean = true, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
        Button(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth()) { Text("Done") }
    }
}

// Keywords ----------------------------------------------------------------------------------

@Composable
private fun KeywordsEditor(vm: AppViewModel, initial: Item.Keywords?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    var words by remember { mutableStateOf(initial?.words.orEmpty()) }
    var t by remember { mutableStateOf(initial?.targets ?: KeywordTargets()) }
    var pickApp by remember { mutableStateOf(false) }
    val context = LocalContext.current

    SubScreen("Keywords", onBack, bottomBar = {
        DoneBar(enabled = words.isNotEmpty() || initial != null) {
            onSave(if (words.isEmpty()) null else Item.Keywords(words, t))
        }
    }) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ChipInput(words, { words = it }, label = "Add a keyword", modifier = Modifier.padding(top = 8.dp))

            SectionHeader("Where to look")
            Group {
                AppGroup(
                    title = "Browsers",
                    apps = Catalog.browsers.filter { Apps.isInstalled(context, it.pkg) }.ifEmpty { Catalog.browsers },
                    on = t.browsersOn,
                    disabled = t.disabledBrowsers,
                    onToggle = { t = t.copy(browsersOn = it) },
                    onToggleApp = { pkg, enabled ->
                        t = t.copy(disabledBrowsers = if (enabled) t.disabledBrowsers - pkg else t.disabledBrowsers + pkg)
                    },
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.surfaceContainer)
                AppGroup(
                    title = "Social media",
                    apps = Catalog.social.filter { Apps.isInstalled(context, it.pkg) }.ifEmpty { Catalog.social },
                    on = t.socialOn,
                    disabled = t.disabledSocial,
                    onToggle = { t = t.copy(socialOn = it) },
                    onToggleApp = { pkg, enabled ->
                        t = t.copy(disabledSocial = if (enabled) t.disabledSocial - pkg else t.disabledSocial + pkg)
                    },
                )
            }

            SectionHeader("Your apps")
            Group {
                t.customApps.forEach { pkg ->
                    ListRow(
                        Apps.label(context, pkg),
                        leading = { AppIcon(pkg) },
                        trailing = { IconButton(onClick = { t = t.copy(customApps = t.customApps - pkg) }) { Icon(Icons.Outlined.Close, "Remove") } },
                    )
                }
                ListRow("Add app", icon = Icons.Outlined.Add, onClick = { pickApp = true })
            }
        }
    }

    if (pickApp) {
        AppPickerSheet(
            vm = vm,
            exclude = (Catalog.browsers + Catalog.social).map { it.pkg }.toSet() + t.customApps,
            onDismiss = { pickApp = false },
            onPick = { pkg -> t = t.copy(customApps = t.customApps + pkg); pickApp = false },
        )
    }
}

/** A group switch with its apps under it; shows three, then "+N more". */
@Composable
private fun AppGroup(
    title: String,
    apps: List<KnownApp>,
    on: Boolean,
    disabled: Set<String>,
    onToggle: (Boolean) -> Unit,
    onToggleApp: (String, Boolean) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val active = apps.count { it.pkg !in disabled }
    SwitchRow(title, on, onToggle, subtitle = "$active of ${apps.size} apps")
    if (!on) return
    val shown = if (expanded) apps else apps.take(3)
    shown.forEach { app ->
        ListRow(
            app.name,
            leading = { AppIcon(app.pkg, 32.dp) },
            trailing = { Checkbox(checked = app.pkg !in disabled, onCheckedChange = { onToggleApp(app.pkg, it) }) },
            onClick = { onToggleApp(app.pkg, app.pkg in disabled) },
        )
    }
    if (apps.size > 3) {
        TextButton(onClick = { expanded = !expanded }, modifier = Modifier.padding(start = 56.dp, bottom = 8.dp)) {
            Text(if (expanded) "Show less" else "+${apps.size - 3} more")
        }
    }
}

// Apps --------------------------------------------------------------------------------------

@Composable
private fun AppsEditor(vm: AppViewModel, initial: Item.Apps?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    LaunchedEffect(Unit) { vm.loadApps() }
    val apps by vm.installedApps.collectAsStateWithLifecycle()
    var selected by remember { mutableStateOf(initial?.packages.orEmpty().toSet()) }
    var query by remember { mutableStateOf("") }
    // Selected apps stay on top in the order they were when the screen opened.
    val pinned = remember { initial?.packages.orEmpty().toSet() }
    val list = apps
        .filter { query.isBlank() || it.label.contains(query, ignoreCase = true) }
        .sortedBy { if (it.pkg in pinned) 0 else 1 }

    SubScreen("Apps", onBack, bottomBar = {
        DoneBar(enabled = selected.isNotEmpty() || initial != null) {
            onSave(if (selected.isEmpty()) null else Item.Apps(selected.toList()))
        }
    }) { padding ->
        Column(Modifier.padding(padding)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                leadingIcon = { Icon(Icons.Outlined.Search, null) },
                placeholder = { Text("Search apps") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
            )
            Text(
                "${selected.size} selected",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            )
            LazyColumn {
                items(list, key = { it.pkg }) { app ->
                    val checked = app.pkg in selected
                    ListRow(
                        app.label,
                        leading = { AppIcon(app.pkg) },
                        trailing = { Checkbox(checked = checked, onCheckedChange = { selected = if (it) selected + app.pkg else selected - app.pkg }) },
                        onClick = { selected = if (checked) selected - app.pkg else selected + app.pkg },
                    )
                }
            }
        }
    }
}

@Composable
fun AppPickerSheet(vm: AppViewModel, exclude: Set<String>, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    LaunchedEffect(Unit) { vm.loadApps() }
    val apps by vm.installedApps.collectAsStateWithLifecycle()
    var query by remember { mutableStateOf("") }
    ModalBottomSheet(onDismissRequest = onDismiss) {
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            leadingIcon = { Icon(Icons.Outlined.Search, null) },
            placeholder = { Text("Search apps") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
        )
        LazyColumn(Modifier.padding(bottom = 24.dp)) {
            items(apps.filter { it.pkg !in exclude && (query.isBlank() || it.label.contains(query, true)) }, key = { it.pkg }) { app ->
                ListRow(app.label, leading = { AppIcon(app.pkg) }, onClick = { onPick(app.pkg) })
            }
        }
    }
}

// Websites ----------------------------------------------------------------------------------

@Composable
private fun WebsitesEditor(initial: Item.Websites?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    var all by remember { mutableStateOf(initial?.entries?.contains("*") == true) }
    var entries by remember { mutableStateOf(initial?.entries.orEmpty().filter { it != "*" }) }

    SubScreen("Websites", onBack, bottomBar = {
        DoneBar(enabled = all || entries.isNotEmpty() || initial != null) {
            val list = if (all) listOf("*") else entries
            onSave(if (list.isEmpty()) null else Item.Websites(list))
        }
    }) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            Group { SwitchRow("Block all websites", all, { all = it }, subtitle = "In supported browsers") }
            if (!all) {
                SectionHeader("Sites")
                ChipInput(entries, { entries = it }, label = "example.com")
            }
        }
    }
}

// App sections ------------------------------------------------------------------------------

@Composable
private fun SectionsEditor(initial: Item.Sections?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    var rules by remember { mutableStateOf(initial?.sections.orEmpty().associateBy { it.sectionId }) }
    val byApp = remember {
        Catalog.sections.groupBy { it.pkg }.entries.sortedBy { if (Apps.isInstalled(context, it.key)) 0 else 1 }
    }

    SubScreen("App sections", onBack, bottomBar = {
        DoneBar(enabled = rules.isNotEmpty() || initial != null) {
            onSave(if (rules.isEmpty()) null else Item.Sections(rules.values.toList()))
        }
    }) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            byApp.forEach { (pkg, defs) ->
                SectionHeader(defs.first().appName)
                Group {
                    defs.forEach { def ->
                        val rule = rules[def.id]
                        ListRow(
                            def.name,
                            subtitle = if (def.isHomeFeed && rule != null) redirectLabel(rule.redirect) else null,
                            leading = { AppIcon(pkg, 32.dp) },
                            trailing = {
                                Checkbox(checked = rule != null, onCheckedChange = { on ->
                                    rules = if (on) rules + (def.id to SectionRule(def.id)) else rules - def.id
                                })
                            },
                            onClick = { rules = if (rule == null) rules + (def.id to SectionRule(def.id)) else rules - def.id },
                        )
                        if (def.isHomeFeed && rule != null) {
                            RedirectPicker(rule.redirect) { r -> rules = rules + (def.id to rule.copy(redirect = r)) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RedirectPicker(current: Redirect, onPick: (Redirect) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.padding(start = 64.dp, bottom = 8.dp)) {
        TextButton(onClick = { open = true }) { Text("Instead: ${redirectLabel(current)}") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Redirect.entries.forEach { r ->
                DropdownMenuItem(text = { Text(redirectLabel(r)) }, onClick = { onPick(r); open = false })
            }
        }
    }
}

private fun redirectLabel(r: Redirect) = when (r) {
    Redirect.BLOCK_SCREEN -> "Show block screen"
    Redirect.OPEN_MESSAGES -> "Open messages"
    Redirect.OPEN_PROFILE -> "Open profile"
}
