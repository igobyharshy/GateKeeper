package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import com.igobyharshy.gatekeeper.ui.components.GkTopBar
import com.igobyharshy.gatekeeper.ui.components.segmentShape
import com.igobyharshy.gatekeeper.ui.theme.Gk
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.ChoiceChips
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.NavIcon
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SearchPill
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.util.AppCategory
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.InstalledApp

/** Multi-select app list with search and (optionally) category chips — 2d1a, 2d3 and 2e. */
@Composable
fun AppPicker(
    title: String,
    hint: String?,
    apps: List<InstalledApp>,
    usage: Map<String, Long>,
    initial: Set<String>,
    showCategories: Boolean,
    actionLabel: (Int) -> String,
    allowEmpty: Boolean = false,
    onClose: () -> Unit,
    onConfirm: (Set<String>) -> Unit,
) {
    var selected by remember { mutableStateOf(initial) }
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf<AppCategory?>(null) }
    // Already-chosen apps stay on top in the order they had when the screen opened.
    val pinned = remember { initial }
    val categories = remember(apps) { AppCategory.entries.filter { c -> c != AppCategory.OTHER && apps.any { it.category == c } } }
    val list = apps
        .filter { query.isBlank() || it.label.contains(query, ignoreCase = true) }
        .filter { category == null || it.category == category }
        .sortedWith(compareBy<InstalledApp> { if (it.pkg in pinned) 0 else 1 }.thenByDescending { usage[it.pkg] ?: 0L })

    // Lazy list: only the rows on screen are built, so long app lists stay smooth.
    Scaffold(
        containerColor = Gk.colors.background,
        topBar = {
            GkTopBar(title, onClose, NavIcon.CLOSE, actionLabel(selected.size), allowEmpty || selected.isNotEmpty(), { onConfirm(selected) })
        },
    ) { padding ->
        LazyColumn(
            Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            item(key = "search") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                    SearchPill(query, { query = it })
                    if (showCategories && categories.isNotEmpty()) {
                        ChoiceChips(listOf<AppCategory?>(null) + categories, category, { it?.label ?: "All" }) { category = it }
                    }
                    if (hint != null) Hint(hint)
                    val inView = list.count { it.pkg in selected }
                    SectionLabel(listOfNotNull(category?.label, "$inView selected").joinToString(" · "))
                    if (apps.isEmpty()) Hint("Loading apps…")
                }
            }
            itemsIndexed(list, key = { _, app -> app.pkg }) { i, app ->
                val on = app.pkg in selected
                Surface(shape = segmentShape(i, list.size), color = Gk.colors.card, contentColor = MaterialTheme.colorScheme.onSurface) {
                    GkListItem(
                        app.label,
                        usage[app.pkg]?.let { Describe.usage(it) },
                        leading = { AppIcon(app.pkg, app.label) },
                        trailing = { Checkbox(checked = on, onCheckedChange = { selected = if (it) selected + app.pkg else selected - app.pkg }) },
                        onClick = { selected = if (on) selected - app.pkg else selected + app.pkg },
                    )
                }
            }
        }
    }
}

/** 2e · Choose apps. */
@Composable
fun ChooseAppsEditor(vm: AppViewModel, initial: Item.Apps?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    LaunchedEffect(Unit) { vm.loadApps() }
    val apps by vm.installedApps.collectAsStateWithLifecycle()
    val usage by vm.usageToday.collectAsStateWithLifecycle()
    val start = initial?.packages.orEmpty().toSet()
    AppPicker(
        title = "Choose apps",
        hint = null,
        apps = apps,
        usage = usage,
        initial = start,
        showCategories = true,
        actionLabel = { n -> if (initial == null) (if (n == 0) "Add" else "Add $n") else "Done" },
        allowEmpty = initial != null,
        onClose = onBack,
        onConfirm = { picked -> onSave(if (picked.isEmpty()) null else Item.Apps(picked.toList())) },
    )
}

// Websites -------------------------------------------------------------------------------------------

private fun normalizeSite(raw: String) = raw.trim().lowercase()
    .removePrefix("https://").removePrefix("http://").removePrefix("www.").trimEnd('/')

/** 2f · Websites. */
@Composable
fun WebsitesEditor(initial: Item.Websites?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    var all by remember { mutableStateOf(initial?.entries?.contains("*") == true) }
    var entries by remember { mutableStateOf(initial?.entries.orEmpty().filter { it != "*" }) }
    var text by remember { mutableStateOf("") }
    fun commit() {
        val site = normalizeSite(text)
        if (site.isNotEmpty() && site !in entries) entries = entries + site
        text = ""
    }

    GkScreen(
        title = "Websites",
        onNav = onBack,
        navIcon = NavIcon.CLOSE,
        action = "Done",
        actionEnabled = all || entries.isNotEmpty() || text.isNotBlank() || initial != null,
        onAction = {
            commit()
            val list = if (all) listOf("*") else entries
            onSave(if (list.isEmpty()) null else Item.Websites(list))
        },
    ) {
        if (!all) {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                label = { Text("Add a website") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { commit() }),
                trailingIcon = { IconButton(onClick = ::commit, enabled = text.isNotBlank()) { Icon(Icons.Rounded.Add, "Add") } },
            )
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Info, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Hint("Add a path to block one page, like reddit.com/r/gaming")
            }
            Spacer(Modifier.size(8.dp))
            ListGroup {
                entries.forEach { site ->
                    item {
                        GkListItem(
                            site,
                            leading = { PlainIcon(Icons.Rounded.Public) },
                            trailing = { IconButton(onClick = { entries = entries - site }) { Icon(Icons.Rounded.Delete, "Remove", tint = MaterialTheme.colorScheme.onSurfaceVariant) } },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.size(8.dp))
        ListGroup {
            item {
                GkListItem(
                    "Block every website",
                    "Browsers still open, pages don't",
                    trailing = { GkSwitch(all, { all = it }) },
                    onClick = { all = !all },
                )
            }
        }
        Hint("Websites are blocked in supported browsers.", Modifier.padding(top = 8.dp))
    }
}

// App sections -----------------------------------------------------------------------------------------

/** 4a · App sections, grouped per app; 4b · what a Home feed does instead. */
@Composable
fun SectionsEditor(initial: Item.Sections?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    var rules by remember { mutableStateOf(initial?.sections.orEmpty().associateBy { it.sectionId }) }
    val byApp = remember {
        Catalog.sections.groupBy { it.pkg }.entries.sortedBy { if (Apps.isInstalled(context, it.key)) 0 else 1 }
    }
    val expanded = remember {
        mutableStateMapOf<String, Boolean>().apply {
            val withRules = byApp.filter { (_, defs) -> defs.any { it.id in rules } }.map { it.key }
            (withRules.ifEmpty { listOfNotNull(byApp.firstOrNull()?.key) }).forEach { put(it, true) }
        }
    }
    var homeFeed by remember { mutableStateOf<String?>(null) }

    GkScreen(
        title = "App sections",
        onNav = onBack,
        navIcon = NavIcon.CLOSE,
        action = "Done",
        actionEnabled = rules.isNotEmpty() || initial != null,
        onAction = { onSave(if (rules.isEmpty()) null else Item.Sections(rules.values.toList())) },
    ) {
        Hint("Popular sections only. Tap an app to expand it.", Modifier.padding(top = 4.dp, bottom = 8.dp))
        byApp.forEach { (pkg, defs) ->
            val name = defs.first().appName
            val open = expanded[pkg] == true
            val count = defs.count { it.id in rules }
            val rotation by animateFloatAsState(if (open) 180f else 0f, label = "chevron")
            ListGroup(Modifier.padding(bottom = 8.dp)) {
                item {
                    GkListItem(
                        name,
                        when (count) {
                            0 -> "None blocked"
                            1 -> "${defs.first { it.id in rules }.name} blocked"
                            else -> "$count of ${defs.size} blocked"
                        },
                        leading = { AppIcon(pkg, name) },
                        trailing = { Icon(Icons.Rounded.ExpandMore, null, Modifier.rotate(rotation), tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                        supportingColor = if (count > 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        headlineStyle = MaterialTheme.typography.titleMedium,
                        supportingStyle = MaterialTheme.typography.labelMedium,
                        onClick = { expanded[pkg] = !open },
                    )
                }
                if (open) defs.forEach { def ->
                    item {
                        val rule = rules[def.id]
                        fun toggle(on: Boolean) { rules = if (on) rules + (def.id to SectionRule(def.id)) else rules - def.id }
                        GkListItem(
                            def.name,
                            if (def.isHomeFeed && rule != null) redirectLine(rule.redirect) else null,
                            leading = { Checkbox(checked = rule != null, onCheckedChange = { toggle(it) }, modifier = Modifier.size(24.dp)) },
                            trailing = if (def.isHomeFeed && rule != null) ({ Chevron() }) else null,
                            onClick = { if (def.isHomeFeed && rule != null) homeFeed = def.id else toggle(rule == null) },
                        )
                    }
                }
            }
        }
    }

    homeFeed?.let { id ->
        val rule = rules[id] ?: SectionRule(id)
        GkSheet(onDismiss = { homeFeed = null }, title = "When the Home feed opens") {
            ListGroup {
                Redirect.entries.forEach { r ->
                    item(selected = rule.redirect == r) {
                        GkListItem(
                            redirectLabel(r),
                            if (r == Redirect.OPEN_MESSAGES) "Recommended" else null,
                            leading = { RadioButton(selected = rule.redirect == r, onClick = null) },
                            onClick = { rules = rules + (id to rule.copy(redirect = r)) },
                        )
                    }
                }
            }
            Spacer(Modifier.size(8.dp))
            BigButton("Done", { homeFeed = null })
        }
    }
}

private fun redirectLabel(r: Redirect) = when (r) {
    Redirect.BLOCK_SCREEN -> "Show the block screen"
    Redirect.OPEN_MESSAGES -> "Open Messages"
    Redirect.OPEN_PROFILE -> "Open your profile"
}

private fun redirectLine(r: Redirect) = when (r) {
    Redirect.BLOCK_SCREEN -> "Shows the block screen"
    Redirect.OPEN_MESSAGES -> "Opens Messages instead"
    Redirect.OPEN_PROFILE -> "Opens your profile instead"
}
