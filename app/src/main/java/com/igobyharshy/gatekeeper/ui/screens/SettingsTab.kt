@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.SelfImprovement
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.NavRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SubScreen
import com.igobyharshy.gatekeeper.ui.components.SwitchRow
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.Permissions

@Composable
fun SettingsTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    // Settings that would make blocking easier stay fixed while Strict Mode is locked.
    val editable = !state.strict.isLocked()
    val missing = Permissions.required.count { !Permissions.granted(context, it) }
    val scroll = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()

    Scaffold(
        modifier = modifier.nestedScroll(scroll.nestedScrollConnection),
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            LargeTopAppBar(
                title = { Text("Settings") },
                scrollBehavior = scroll,
                colors = TopAppBarDefaults.largeTopAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
            Group {
                NavRow("Block screen", "Close after ${s.blockCountdownSeconds} s", Icons.Outlined.Shield, enabled = editable) {
                    nav.navigate(Routes.BLOCK_SCREEN)
                }
                SwitchRow(
                    "Mindful edits",
                    s.mindfulEdits,
                    { v -> vm.store.updateSettings { it.copy(mindfulEdits = v) } },
                    subtitle = "Wait 10 s before editing a profile",
                    icon = Icons.Outlined.SelfImprovement,
                    enabled = editable,
                )
                UnlockLengthRow(s.unlockAgainMinutes, editable) { v -> vm.store.updateSettings { it.copy(unlockAgainMinutes = v) } }
            }
            SectionHeader("Browsers")
            Group {
                NavRow("Supported browsers", "${Catalog.browsers.size + s.addedBrowsers.size} browsers", Icons.Outlined.Language) {
                    nav.navigate(Routes.BROWSERS)
                }
            }
            SectionHeader("App")
            Group {
                NavRow("Permissions", if (missing == 0) "All set" else "$missing missing", Icons.Outlined.VerifiedUser) {
                    nav.navigate(Routes.PERMISSIONS)
                }
                ListRow("Version", subtitle = appVersion(context), icon = Icons.Outlined.Info)
            }
        }
    }
}

@Composable
private fun UnlockLengthRow(minutes: Int, enabled: Boolean, onChange: (Int) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        ListRow("Unlock length", subtitle = "Strict Mode unlocks for ${Describe.duration(minutes)}", icon = Icons.Outlined.LockOpen, enabled = enabled, onClick = { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            listOf(5, 15, 30, 60).forEach { m ->
                DropdownMenuItem(text = { Text(Describe.duration(m)) }, onClick = { onChange(m); open = false })
            }
        }
    }
}

@Composable
fun BlockScreenSettings(vm: AppViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    var headline by remember { mutableStateOf(s.blockHeadline) }
    var seconds by remember { mutableStateOf(s.blockCountdownSeconds.toFloat()) }

    SubScreen("Block screen", onBack) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            SectionHeader("Headline")
            OutlinedTextField(
                value = headline,
                onValueChange = { v ->
                    headline = v.take(60)
                    vm.store.updateSettings { it.copy(blockHeadline = headline.ifBlank { "Gatekeeper kept this closed" }) }
                },
                singleLine = true,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            )
            SectionHeader("Close after ${seconds.toInt()} s")
            Slider(
                value = seconds,
                onValueChange = { seconds = it },
                onValueChangeFinished = { vm.store.updateSettings { it.copy(blockCountdownSeconds = seconds.toInt()) } },
                valueRange = 0f..30f,
                steps = 5,
                modifier = Modifier.padding(horizontal = 24.dp),
            )
            SectionHeader("Details")
            Group {
                SwitchRow("Show “Why was this blocked?”", s.showWhy, { v -> vm.store.updateSettings { it.copy(showWhy = v) } })
            }
        }
    }
}

@Composable
fun SupportedBrowsersScreen(vm: AppViewModel, onBack: () -> Unit) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val added = state.settings.addedBrowsers
    var picking by remember { mutableStateOf(false) }

    SubScreen("Supported browsers", onBack) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            SectionHeader("Added by you · beta")
            Group {
                added.forEach { pkg ->
                    ListRow(
                        Apps.label(context, pkg),
                        leading = { AppIcon(pkg) },
                        trailing = {
                            IconButton(onClick = { vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers - pkg) } }) {
                                Icon(Icons.Outlined.Close, "Remove")
                            }
                        },
                    )
                }
                ListRow("Make any browser supported", icon = Icons.Outlined.Add, onClick = { picking = true })
            }
            SectionHeader("Built in")
            Group {
                Catalog.browsers.forEach { b -> ListRow(b.name, leading = { AppIcon(b.pkg) }) }
            }
        }
    }

    if (picking) {
        AppPickerSheet(
            vm = vm,
            exclude = Catalog.browsers.map { it.pkg }.toSet() + added,
            onDismiss = { picking = false },
            onPick = { pkg -> vm.store.updateSettings { it.copy(addedBrowsers = it.addedBrowsers + pkg) }; picking = false },
        )
    }
}

private fun appVersion(context: android.content.Context): String =
    runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "—"
