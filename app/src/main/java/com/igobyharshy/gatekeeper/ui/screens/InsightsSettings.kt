package com.igobyharshy.gatekeeper.ui.screens

import com.igobyharshy.gatekeeper.ui.theme.ACCENTS
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import com.igobyharshy.gatekeeper.ui.components.GkCard
import com.igobyharshy.gatekeeper.ui.Tab
import androidx.compose.material3.Icon
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.ChoiceChips
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.IconTile
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import com.igobyharshy.gatekeeper.ui.components.TabHeader
import com.igobyharshy.gatekeeper.util.Permissions
import java.time.LocalDate

/** Settings, pushed from the gear in the top bar. */
@Composable
fun SettingsScreen(vm: AppViewModel, nav: NavHostController, web: DashboardWeb? = null) {
    Column(Modifier.fillMaxSize().background(com.igobyharshy.gatekeeper.ui.theme.Gk.colors.background)) {
        com.igobyharshy.gatekeeper.ui.components.GkTopBar("Settings", onNav = { nav.popBackStack() })
        SettingsTab(vm, nav, Modifier.weight(1f), web)
    }
}

/**
 * One Settings for the whole app. Your account and dashboard settings (the same as on the web)
 * open the web pages; theme and colour are native so they apply instantly; the rest is this
 * phone's blocking.
 */
@Composable
fun SettingsTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier, web: DashboardWeb? = null) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    // Settings that make blocking weaker stay fixed while Strict Mode is locked.
    val editable = !state.strict.isLocked()
    val key = resumeKey()
    val left = remember(key) { Permissions.checklist.count { !Permissions.granted(context, it) } }
    val email = remember(key, web?.signedIn) { com.igobyharshy.gatekeeper.cloud.CloudStore(context).session?.user?.email }

    fun setTheme(mode: String? = null, accent: String? = null) {
        ThemePrefs.set(context, mode = mode, accent = accent)
        web?.setAppearance(ThemePrefs.mode, ThemePrefs.accent)
    }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 0.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (!editable) Hint("Some phone settings are locked by Strict Mode.", Modifier.padding(start = 4.dp))

        SectionLabel("Account")
        ListGroup {
            item {
                if (email != null) {
                    GkListItem(email, "Signed in · your dashboard, reports and categories", leading = { PlainIcon(Icons.Rounded.AccountCircle) }, trailing = { Chevron() },
                        onClick = { nav.navigate(Routes.web("/settings/account", "Account")) })
                } else {
                    GkListItem("Sign in", "To see your phone, PC and browsers together", leading = { PlainIcon(Icons.Rounded.AccountCircle) }, trailing = { Chevron() },
                        onClick = { vm.tab = Tab.DASHBOARD; nav.popBackStack() })
                }
            }
            item { GkListItem("Goals and day", "Screen time goal, budget for low-rated time, when your day starts", leading = { PlainIcon(Icons.Rounded.Flag) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.web("/settings/general", "Goals and day")) }) }
            item { GkListItem("Devices", "Phone, PC and browsers on your account", leading = { PlainIcon(Icons.Rounded.Devices) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.web("/settings/devices", "Devices")) }) }
        }

        SectionLabel("Appearance")
        GkCard {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                SegmentedChoice(
                    listOf("light" to "Light", "dark" to "Dark", "system" to "System"),
                    ThemePrefs.mode,
                ) { setTheme(mode = it) }
                AccentGrid(ThemePrefs.accent) { setTheme(accent = it) }
                Hint("The same on the dashboard, the Windows app and the browser extension.")
            }
        }

        SectionLabel("Blocking on this phone")
        ListGroup {
            item {
                GkListItem("Block screen", "Close after ${s.blockCountdownSeconds} s", leading = { PlainIcon(Icons.Rounded.Shield) }, trailing = { Chevron() }, enabled = editable, onClick = { nav.navigate(Routes.BLOCK_SCREEN) })
            }
            item {
                SwitchItem("Mindful edits", "Wait 10 s before editing a profile", Icons.Rounded.SelfImprovement, s.mindfulEdits, editable) { v ->
                    vm.store.updateSettings { it.copy(mindfulEdits = v) }
                }
            }
            item {
                val added = s.addedBrowsers.size
                GkListItem(
                    "Supported browsers",
                    "${Catalog.browsers.size} built in" + if (added > 0) " · $added added" else "",
                    leading = { PlainIcon(Icons.Rounded.Public) },
                    trailing = { Chevron() },
                    onClick = { nav.navigate(Routes.BROWSERS) },
                )
            }
        }

        SectionLabel("App")
        ListGroup {
            item {
                GkListItem("Permissions", if (left == 0) "All set" else "${Describe.count(left, "setting")} left", leading = { PlainIcon(Icons.Rounded.VerifiedUser) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.SETUP) })
            }
            item {
                val version = runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "—"
                GkListItem("Version", version, leading = { PlainIcon(Icons.Rounded.Info) })
            }
        }
    }
}

/** Ontrack's segmented button. */
@Composable
fun SegmentedChoice(options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().height(40.dp).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(20.dp)).clip(RoundedCornerShape(20.dp))) {
        options.forEachIndexed { i, (id, label) ->
            val on = id == selected
            if (i > 0) Box(Modifier.width(1.dp).fillMaxHeight().background(MaterialTheme.colorScheme.outline))
            Row(
                Modifier.weight(1f).fillMaxHeight().background(if (on) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent).clickable { onPick(id) },
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (on) { Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSecondaryContainer); Spacer(Modifier.width(6.dp)) }
                Text(label, style = MaterialTheme.typography.labelLarge, color = if (on) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurface)
            }
        }
    }
}

/** The 12 colour themes as swatches (primary, container and surface of each, in the current mode). */
@Composable
fun AccentGrid(selected: String, onPick: (String) -> Unit) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    androidx.compose.foundation.layout.FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        maxItemsInEachRow = 6,
    ) {
        ACCENTS.forEach { a ->
            val sch = if (dark) a.dark else a.light
            val on = a.id == selected
            Column(Modifier.weight(1f).clickable { onPick(a.id) }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(
                    Modifier.size(40.dp).clip(RoundedCornerShape(14.dp)).background(sch.surface)
                        .border(if (on) 2.dp else 1.dp, if (on) MaterialTheme.colorScheme.onSurface else sch.primaryContainer, RoundedCornerShape(14.dp)),
                ) {
                    Box(Modifier.fillMaxHeight().width(20.dp).background(sch.primary))
                    Box(Modifier.align(Alignment.BottomEnd).size(20.dp).background(sch.primaryContainer))
                    if (on) Icon(Icons.Rounded.Check, null, Modifier.align(Alignment.Center).size(20.dp).background(sch.surface, CircleShape).padding(2.dp), tint = sch.primary)
                }
                Text(a.label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
    }
}

@Composable
fun BlockScreenSettings(vm: AppViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    // A shorter countdown would make blocks easier to skip, so Strict Mode locks this page.
    val editable = !state.strict.isLocked()
    var headline by remember { mutableStateOf(s.blockHeadline) }

    GkScreen(title = "Block screen", onNav = onBack) {
        if (!editable) Hint("Unlock Strict Mode to change these.", Modifier.padding(top = 4.dp))
        OutlinedTextField(
            value = headline,
            onValueChange = { v ->
                headline = v.take(60)
                vm.store.updateSettings { it.copy(blockHeadline = headline.ifBlank { "Gatekeeper kept this closed" }) }
            },
            label = { Text("Headline") },
            singleLine = true,
            enabled = editable,
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        )
        SectionLabel("Close button unlocks after")
        ChoiceChips(listOf(0, 5, 10, 15, 30), s.blockCountdownSeconds, { if (it == 0) "Right away" else "$it s" }, enabled = editable) { sec ->
            vm.store.updateSettings { it.copy(blockCountdownSeconds = sec) }
        }
        Spacer(Modifier.height(8.dp))
        ListGroup {
            item {
                SwitchItem("Show “Why was this blocked?”", "The profile and what matched", null, s.showWhy, editable) { v ->
                    vm.store.updateSettings { it.copy(showWhy = v) }
                }
            }
        }
        Hint("The block screen opens on top, then the app goes to the background.", Modifier.padding(top = 8.dp))
    }
}
