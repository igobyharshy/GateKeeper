package com.igobyharshy.gatekeeper.ui.screens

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

@Composable
fun InsightsTab(vm: AppViewModel, modifier: Modifier) {
    val state by vm.state.collectAsStateWithLifecycle()
    val weekStart = LocalDate.now().minusDays(6).toString()
    val week = state.stats.blocks.filterKeys { it.substringBefore('|') >= weekStart }
    val byProfile = week.entries.groupBy { it.key.split('|').getOrNull(1).orEmpty() }.mapValues { (_, v) -> v.sumOf { it.value } }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        TabHeader("Insights", "Last 7 days")
        if (week.isEmpty()) {
            Column(Modifier.fillMaxWidth().padding(top = 72.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ShapeIcon(
                    Icons.Rounded.BarChart, 160.dp, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer,
                    polygon = MaterialShapes.Cookie9Sided, iconSize = 56.dp,
                )
                Spacer(Modifier.height(16.dp))
                Text("Nothing blocked yet", style = MaterialTheme.typography.headlineSmall)
                Text("Blocks from the last 7 days show up here.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            }
            return@Column
        }
        Spacer(Modifier.height(8.dp))
        WeekStatsCard(state, null)
        SectionLabel("By profile")
        ListGroup {
            byProfile.entries.sortedByDescending { it.value }.forEach { (id, count) ->
                val p = state.profiles.firstOrNull { it.id == id }
                item {
                    GkListItem(
                        p?.name ?: if (id == SettingsGuard.PROFILE_ID) "Strict Mode" else "Deleted profile",
                        Describe.count(count, "block"),
                        leading = {
                            if (p != null) ProfileTile(p, 40.dp)
                            else IconTile(Icons.Rounded.Shield, MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurfaceVariant, 40.dp)
                        },
                    )
                }
            }
        }
    }
}

@Composable
fun SettingsTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    // Settings that make blocking weaker stay fixed while Strict Mode is locked.
    val editable = !state.strict.isLocked()
    val key = resumeKey()
    val left = remember(key) { Permissions.checklist.count { !Permissions.granted(context, it) } }
    var unlockLength by remember { mutableStateOf(false) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        TabHeader("Settings", if (editable) null else "Some settings are locked by Strict Mode")
        SectionLabel("Blocking")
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
                GkListItem("Unlock length", "Strict Mode unlocks for ${Describe.duration(s.unlockAgainMinutes)}", leading = { PlainIcon(Icons.Rounded.LockOpen) }, trailing = { Chevron() }, enabled = editable, onClick = { unlockLength = true })
            }
        }
        SectionLabel("Browsers")
        ListGroup {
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
                GkListItem("Setup", if (left == 0) "All set" else "${Describe.count(left, "setting")} left", leading = { PlainIcon(Icons.Rounded.VerifiedUser) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.SETUP) })
            }
            item {
                val version = runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "—"
                GkListItem("Version", version, leading = { PlainIcon(Icons.Rounded.Info) })
            }
        }
    }

    if (unlockLength) {
        GkSheet({ unlockLength = false }, "Unlock length", "How long Strict Mode stays unlocked.") {
            ChoiceChips(listOf(5, 15, 30, 60), s.unlockAgainMinutes, { Describe.duration(it) }) { m ->
                vm.store.updateSettings { it.copy(unlockAgainMinutes = m) }
            }
            Spacer(Modifier.height(8.dp))
            BigButton("Done", { unlockLength = false })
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
