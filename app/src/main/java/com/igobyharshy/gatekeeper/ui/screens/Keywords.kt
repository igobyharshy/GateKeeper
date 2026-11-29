package com.igobyharshy.gatekeeper.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.InputChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.catalog.KnownApp
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.AddRow
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.BigTonalButton
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.NavIcon
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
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
        "apps" -> ChooseAppsEditor(vm, existing as? Item.Apps, ::save, onDone)
        "websites" -> WebsitesEditor(existing as? Item.Websites, ::save, onDone)
        "sections" -> SectionsEditor(existing as? Item.Sections, ::save, onDone)
        else -> LaunchedEffect(Unit) { onDone() }
    }
}

private enum class KwPage { MAIN, BROWSERS, SOCIAL, YOUR_APPS, ADD_YOUR_APPS }

private val COMMON = setOf("game", "games", "news", "video", "videos", "music", "app", "the", "and", "free", "live", "love", "funny", "best", "new", "top")

/** 2d · Keywords, with its sub-pages (2d1 browsers, 2d2 social media, 2d3/2d5 your apps). */
@Composable
private fun KeywordsEditor(vm: AppViewModel, initial: Item.Keywords?, onSave: (Item?) -> Unit, onBack: () -> Unit) {
    var words by remember { mutableStateOf(initial?.words.orEmpty()) }
    var t by remember { mutableStateOf(initial?.targets ?: KeywordTargets()) }
    var page by remember { mutableStateOf(KwPage.MAIN) }
    val state by vm.state.collectAsStateWithLifecycle()
    BackHandler(enabled = page != KwPage.MAIN) { page = if (page == KwPage.ADD_YOUR_APPS && t.customApps.isNotEmpty()) KwPage.YOUR_APPS else KwPage.MAIN }

    when (page) {
        KwPage.BROWSERS -> {
            SupportedAppsScreen(vm, browsers = true, targets = t, onTargets = { t = it }, onBack = { page = KwPage.MAIN })
            return
        }
        KwPage.SOCIAL -> {
            SupportedAppsScreen(vm, browsers = false, targets = t, onTargets = { t = it }, onBack = { page = KwPage.MAIN })
            return
        }
        KwPage.ADD_YOUR_APPS -> {
            LaunchedEffect(Unit) { vm.loadApps() }
            val apps by vm.installedApps.collectAsStateWithLifecycle()
            val known = (Catalog.browsers + Catalog.social).map { it.pkg }.toSet() + state.settings.addedBrowsers
            AppPicker(
                title = "Add your apps",
                hint = "Keywords will also be blocked in these apps. Add Settings to block Settings pages by their title.",
                apps = apps.filter { it.pkg !in known && it.pkg !in t.customApps },
                usage = emptyMap(),
                initial = emptySet(),
                showCategories = false,
                actionLabel = { n -> if (n == 0) "Add" else "Add $n" },
                onClose = { page = if (t.customApps.isEmpty()) KwPage.MAIN else KwPage.YOUR_APPS },
                onConfirm = { picked -> t = t.copy(customApps = t.customApps + picked); page = KwPage.MAIN },
            )
            return
        }
        KwPage.YOUR_APPS -> {
            YourAppsPage(t, onTargets = { t = it }, onAdd = { page = KwPage.ADD_YOUR_APPS }, onBack = { page = KwPage.MAIN })
            return
        }
        KwPage.MAIN -> Unit
    }

    var text by remember { mutableStateOf("") }
    fun commit() {
        val parts = text.split(',').map { it.trim() }.filter { it.isNotEmpty() && words.none { w -> w.equals(it, true) } }
        if (parts.isNotEmpty()) words = words + parts
        text = ""
    }
    val common = text.trim().lowercase().let { it in COMMON || (it.length in 1..3) }

    GkScreen(
        title = "Keywords",
        onNav = onBack,
        navIcon = NavIcon.CLOSE,
        action = "Done",
        actionEnabled = words.isNotEmpty() || text.isNotBlank() || initial != null,
        onAction = {
            commit()
            onSave(if (words.isEmpty()) null else Item.Keywords(words.distinct(), t))
        },
    ) {
        OutlinedTextField(
            value = text,
            onValueChange = { if (it.endsWith(',')) { text = it; commit() } else text = it },
            label = { Text("Add a keyword") },
            singleLine = true,
            isError = common && text.isNotBlank(),
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { commit() }),
            trailingIcon = { IconButton(onClick = ::commit, enabled = text.isNotBlank()) { Icon(Icons.Rounded.Add, "Add") } },
        )
        if (common && text.isNotBlank()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Warning, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.error)
                Hint("“${text.trim()}” is very common. Try a phrase like “${text.trim()} trailer”.", color = MaterialTheme.colorScheme.error)
            }
        } else if (words.isEmpty()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Info, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Hint("Add words, phrases or a creator's channel name.")
            }
        }
        if (words.isNotEmpty()) {
            FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(0.dp)) {
                words.forEach { w ->
                    InputChip(
                        selected = false,
                        onClick = { words = words - w },
                        label = { Text(w, style = MaterialTheme.typography.labelLarge) },
                        trailingIcon = { Icon(Icons.Rounded.Close, "Remove $w", Modifier.size(18.dp)) },
                        colors = InputChipDefaults.inputChipColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0f)),
                    )
                }
            }
        }

        SectionLabel("Block these keywords in")
        val browsers = Catalog.browsers.map { it.pkg } + state.settings.addedBrowsers
        val browsersOn = if (t.browsersOn) browsers.count { it !in t.disabledBrowsers } else 0
        val socialOn = if (t.socialOn) Catalog.social.count { it.pkg !in t.disabledSocial } else 0
        fun coverage(on: Int, total: Int, noun: String) = when (on) {
            0 -> "Off"
            total -> "All $total $noun"
            else -> "$on of $total $noun"
        }
        val yours = t.customApps.filter { it !in t.disabledCustomApps }
        val context = LocalContext.current
        ListGroup {
            item {
                GkListItem("Supported browsers", coverage(browsersOn, browsers.size, "browsers"), leading = { PlainIcon(Icons.Rounded.Public) }, trailing = { Chevron() }, onClick = { page = KwPage.BROWSERS })
            }
            item {
                GkListItem("Supported social media", coverage(socialOn, Catalog.social.size, "apps"), leading = { PlainIcon(Icons.Rounded.Person) }, trailing = { Chevron() }, onClick = { page = KwPage.SOCIAL })
            }
            item {
                if (t.customApps.isEmpty()) AddRow("Add your apps") { page = KwPage.ADD_YOUR_APPS }
                else GkListItem(
                    "Your apps",
                    Describe.names(yours.map { Apps.label(context, it) }).let { if (yours.isEmpty()) "All paused" else it },
                    leading = { PlainIcon(Icons.Rounded.Add) },
                    trailing = { Chevron() },
                    onClick = { page = KwPage.YOUR_APPS },
                )
            }
        }
    }
}

/**
 * 2d1 / 2d2 · Supported browsers or social media. With [targets] the checkboxes choose where a
 * profile's keywords apply; without (Settings) it just lists them. Browsers can be added (2d1a).
 */
@Composable
fun SupportedAppsScreen(vm: AppViewModel, browsers: Boolean, targets: KeywordTargets?, onTargets: (KeywordTargets) -> Unit, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    var picking by remember { mutableStateOf(false) }
    val added = if (browsers) state.settings.addedBrowsers.toList() else emptyList()

    if (picking) {
        LaunchedEffect(Unit) { vm.loadApps() }
        val apps by vm.installedApps.collectAsStateWithLifecycle()
        val known = Catalog.browsers.map { it.pkg }.toSet() + added
        BackHandler { picking = false }
        AppPicker(
            title = "Choose a browser",
            hint = "Installed apps that aren't supported yet.",
            apps = apps.filter { it.pkg !in known },
            usage = emptyMap(),
            initial = emptySet(),
            showCategories = false,
            actionLabel = { "Add" },
            onClose = { picking = false },
            onConfirm = { picked ->
                vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers + picked) }
                picking = false
            },
        )
        return
    }

    val catalog: List<KnownApp> = if (browsers) Catalog.browsers else Catalog.social
    val groupOn = targets?.let { if (browsers) it.browsersOn else it.socialOn } ?: true
    val disabled = targets?.let { if (browsers) it.disabledBrowsers else it.disabledSocial } ?: emptySet()
    fun setGroup(on: Boolean) = targets?.let { onTargets(if (browsers) it.copy(browsersOn = on) else it.copy(socialOn = on)) }
    fun setApp(pkg: String, on: Boolean) = targets?.let { t ->
        val next = if (on) disabled - pkg else disabled + pkg
        onTargets(if (browsers) t.copy(disabledBrowsers = next, browsersOn = true) else t.copy(disabledSocial = next, socialOn = true))
    }
    val context = LocalContext.current

    GkScreen(
        title = if (browsers) "Supported browsers" else "Supported social media",
        onNav = onBack,
        bottom = if (browsers) ({ BigTonalButton("Make any browser supported", { picking = true }, icon = Icons.Rounded.Add) }) else null,
    ) {
        if (targets != null) {
            ListGroup {
                item {
                    GkListItem(
                        if (browsers) "All supported browsers" else "All supported social media",
                        trailing = { Checkbox(checked = groupOn, onCheckedChange = { setGroup(it) }) },
                        onClick = { setGroup(!groupOn) },
                    )
                }
            }
        }
        ListGroup {
            catalog.forEach { app ->
                item {
                    val installed = Apps.isInstalled(context, app.pkg)
                    GkListItem(
                        app.name,
                        if (installed) null else "Not installed",
                        leading = { AppIcon(app.pkg, app.name) },
                        trailing = if (targets == null) null else ({
                            Checkbox(checked = groupOn && app.pkg !in disabled, onCheckedChange = { setApp(app.pkg, it) }, enabled = groupOn)
                        }),
                        onClick = if (targets == null || !groupOn) null else ({ setApp(app.pkg, app.pkg in disabled) }),
                    )
                }
            }
        }
        if (browsers) {
            SectionLabel("Added by you")
            if (added.isEmpty()) {
                Hint("Add a browser that isn't on the list.", Modifier.padding(top = 4.dp))
            } else {
                ListGroup {
                    added.forEach { pkg ->
                        item {
                            val name = Apps.label(context, pkg)
                            GkListItem(
                                name,
                                "Beta. Some pages may slip through.",
                                leading = { AppIcon(pkg, name) },
                                trailing = {
                                    if (targets != null) Checkbox(checked = groupOn && pkg !in disabled, onCheckedChange = { setApp(pkg, it) }, enabled = groupOn)
                                    else IconButton(onClick = { vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers - pkg) } }) { Icon(Icons.Rounded.Close, "Remove") }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

/** 2d5 · Your apps: untick to pause an app, long-press to remove it. */
@Composable
private fun YourAppsPage(t: KeywordTargets, onTargets: (KeywordTargets) -> Unit, onAdd: () -> Unit, onBack: () -> Unit) {
    val context = LocalContext.current
    GkScreen(title = "Your apps", onNav = onBack, bottom = { BigTonalButton("Add apps", onAdd, icon = Icons.Rounded.Add) }) {
        Hint("Untick to pause an app here.", Modifier.padding(bottom = 8.dp))
        ListGroup {
            t.customApps.forEach { pkg ->
                item {
                    val on = pkg !in t.disabledCustomApps
                    val name = Apps.label(context, pkg)
                    GkListItem(
                        name,
                        leading = { AppIcon(pkg, name) },
                        trailing = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = on, onCheckedChange = { v ->
                                    onTargets(t.copy(disabledCustomApps = if (v) t.disabledCustomApps - pkg else t.disabledCustomApps + pkg))
                                })
                                androidx.compose.material3.IconButton(onClick = {
                                    onTargets(t.copy(customApps = t.customApps - pkg, disabledCustomApps = t.disabledCustomApps - pkg))
                                }) { Icon(androidx.compose.material.icons.Icons.Rounded.Close, "Remove $name", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
                            }
                        },
                        onClick = { onTargets(t.copy(disabledCustomApps = if (on) t.disabledCustomApps + pkg else t.disabledCustomApps - pkg)) },
                    )
                }
            }
        }
    }
}
