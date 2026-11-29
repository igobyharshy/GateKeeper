package com.igobyharshy.gatekeeper.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.SpaceDashboard
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SpaceDashboard
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.screens.AdvancedOptionsScreen
import com.igobyharshy.gatekeeper.ui.screens.BlockScreenSettings
import com.igobyharshy.gatekeeper.ui.screens.ConditionEditor
import com.igobyharshy.gatekeeper.ui.screens.DashboardTab
import com.igobyharshy.gatekeeper.ui.screens.DashboardWeb
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.screens.InsightsTab
import com.igobyharshy.gatekeeper.ui.screens.ItemEditor
import com.igobyharshy.gatekeeper.ui.screens.OnboardingFlow
import com.igobyharshy.gatekeeper.ui.screens.ProfileDetailScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfileEditorScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfilesTab
import com.igobyharshy.gatekeeper.ui.screens.SettingsTab
import com.igobyharshy.gatekeeper.ui.screens.SetupScreen
import com.igobyharshy.gatekeeper.ui.screens.StrictTab
import com.igobyharshy.gatekeeper.ui.screens.SupportedAppsScreen
import com.igobyharshy.gatekeeper.ui.screens.UnlockMethodScreen
import com.igobyharshy.gatekeeper.ui.theme.Gk

object Routes {
    const val ONBOARDING = "onboarding"
    const val MAIN = "main"
    const val SETUP = "setup"
    const val PROFILE = "profile/{id}?edit={edit}"
    const val EDITOR = "editor/{id}"
    const val ITEM = "item/{type}/{index}"
    const val CONDITION = "condition/{type}/{index}"
    const val UNLOCK_METHOD = "strict/method"
    const val ADVANCED = "strict/advanced"
    const val COOLDOWN = "strict/cooldown"
    const val BLOCK_SCREEN = "settings/block-screen"
    const val BROWSERS = "settings/browsers"

    fun profile(id: String, edit: Boolean = false) = "profile/$id?edit=$edit"
    fun editor(id: String) = "editor/$id"
    fun item(type: String, index: Int = -1) = "item/$type/$index"
    fun condition(type: String, index: Int = -1) = "condition/$type/$index"

    const val NEW = "new"
}

enum class Tab(val label: String, val icon: ImageVector, val selectedIcon: ImageVector) {
    DASHBOARD("Dashboard", Icons.Outlined.SpaceDashboard, Icons.Rounded.SpaceDashboard),
    PROFILES("Profiles", Icons.Outlined.Folder, Icons.Rounded.Folder),
    STRICT("Strict Mode", Icons.Outlined.Lock, Icons.Rounded.Lock),
    INSIGHTS("Insights", Icons.Outlined.BarChart, Icons.Rounded.BarChart),
    SETTINGS("Settings", Icons.Outlined.Settings, Icons.Rounded.Settings),
}

@Composable
fun GatekeeperRoot(vm: AppViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    val snackbar = remember { androidx.compose.material3.SnackbarHostState() }
    // Decided once: the store loads synchronously, so the first value is the saved one.
    val start = remember { if (state.settings.onboardingDone) Routes.MAIN else Routes.ONBOARDING }

    CompositionLocalProvider(LocalSnackbar provides snackbar) {
        NavHost(navController = nav, startDestination = start) {
            composable(Routes.ONBOARDING) {
                OnboardingFlow(onDone = {
                    vm.store.updateSettings { it.copy(onboardingDone = true) }
                    nav.navigate(Routes.MAIN) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
                })
            }
            composable(Routes.MAIN) { MainTabs(vm, nav) }
            composable(Routes.SETUP) { SetupScreen(onBack = { nav.popBackStack() }) }
            composable(
                Routes.PROFILE,
                arguments = listOf(
                    navArgument("id") { type = NavType.StringType },
                    navArgument("edit") { type = NavType.BoolType; defaultValue = false },
                ),
            ) { e ->
                ProfileDetailScreen(vm, e.arguments?.getString("id").orEmpty(), e.arguments?.getBoolean("edit") ?: false, nav)
            }
            composable(Routes.EDITOR, arguments = listOf(navArgument("id") { type = NavType.StringType })) { e ->
                ProfileEditorScreen(vm, e.arguments?.getString("id") ?: Routes.NEW, nav)
            }
            composable(
                Routes.ITEM,
                arguments = listOf(navArgument("type") { type = NavType.StringType }, navArgument("index") { type = NavType.IntType }),
            ) { e ->
                ItemEditor(vm, e.arguments?.getString("type").orEmpty(), e.arguments?.getInt("index") ?: -1, onDone = { nav.popBackStack() })
            }
            composable(
                Routes.CONDITION,
                arguments = listOf(navArgument("type") { type = NavType.StringType }, navArgument("index") { type = NavType.IntType }),
            ) { e ->
                ConditionEditor(vm, e.arguments?.getString("type").orEmpty(), e.arguments?.getInt("index") ?: -1, onDone = { nav.popBackStack() })
            }
            composable(Routes.UNLOCK_METHOD) { UnlockMethodScreen(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.ADVANCED) { AdvancedOptionsScreen(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.COOLDOWN) { CooldownScreen(vm, onDone = { nav.popBackStack() }) }
            composable(Routes.BLOCK_SCREEN) { BlockScreenSettings(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.BROWSERS) { SupportedAppsScreen(vm, browsers = true, targets = null, onTargets = {}, onBack = { nav.popBackStack() }) }
        }
    }
}

@Composable
private fun MainTabs(vm: AppViewModel, nav: NavHostController) {
    val tab = vm.tab
    // One WebView for the whole session, so switching tabs doesn't reload the dashboard.
    val context = LocalContext.current
    val web = remember { DashboardWeb(context) }
    DisposableEffect(web) { onDispose { web.view.destroy() } }
    Scaffold(
        containerColor = Gk.colors.background,
        snackbarHost = { SnackbarHost(LocalSnackbar.current) },
        bottomBar = {
            NavigationBar(containerColor = Gk.colors.background, tonalElevation = 0.dp) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t,
                        onClick = { vm.tab = t },
                        icon = { Icon(if (tab == t) t.selectedIcon else t.icon, null) },
                        label = { Text(t.label, style = MaterialTheme.typography.labelMedium) },
                        colors = NavigationBarItemDefaults.colors(
                            indicatorColor = MaterialTheme.colorScheme.secondaryContainer,
                            selectedIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                            selectedTextColor = MaterialTheme.colorScheme.onSurface,
                            unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                            unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        ),
                    )
                }
            }
        },
    ) { padding ->
        val m = Modifier.padding(padding)
        when (tab) {
            Tab.DASHBOARD -> DashboardTab(web, m)
            Tab.PROFILES -> ProfilesTab(vm, nav, m)
            Tab.STRICT -> StrictTab(vm, nav, m)
            Tab.INSIGHTS -> InsightsTab(vm, m)
            Tab.SETTINGS -> SettingsTab(vm, nav, m)
        }
    }
}
