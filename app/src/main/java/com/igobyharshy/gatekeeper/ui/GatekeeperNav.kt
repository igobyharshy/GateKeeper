package com.igobyharshy.gatekeeper.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.igobyharshy.gatekeeper.ui.screens.BlockScreenSettings
import com.igobyharshy.gatekeeper.ui.screens.ConditionEditor
import com.igobyharshy.gatekeeper.ui.screens.InsightsTab
import com.igobyharshy.gatekeeper.ui.screens.ItemEditor
import com.igobyharshy.gatekeeper.ui.screens.OnboardingScreen
import com.igobyharshy.gatekeeper.ui.screens.PermissionsScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfileScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfilesTab
import com.igobyharshy.gatekeeper.ui.screens.SettingsTab
import com.igobyharshy.gatekeeper.ui.screens.StrictTab
import com.igobyharshy.gatekeeper.ui.screens.SupportedBrowsersScreen

object Routes {
    const val ONBOARDING = "onboarding"
    const val MAIN = "main"
    const val PROFILE = "profile/{id}"
    const val ITEM = "item/{type}/{index}"
    const val CONDITION = "condition/{type}/{index}"
    const val BLOCK_SCREEN = "settings/block-screen"
    const val BROWSERS = "settings/browsers"
    const val PERMISSIONS = "settings/permissions"

    fun profile(id: String) = "profile/$id"
    fun item(type: String, index: Int = -1) = "item/$type/$index"
    fun condition(type: String, index: Int = -1) = "condition/$type/$index"

    const val NEW = "new"
}

@Composable
fun GatekeeperNav(vm: AppViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    // Decided once: the store loads synchronously, so the first value is the saved one.
    val start = remember { if (state.settings.onboardingDone) Routes.MAIN else Routes.ONBOARDING }

    NavHost(navController = nav, startDestination = start) {
        composable(Routes.ONBOARDING) {
            OnboardingScreen(vm, onDone = {
                vm.store.updateSettings { it.copy(onboardingDone = true) }
                nav.navigate(Routes.MAIN) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
            })
        }
        composable(Routes.MAIN) { MainTabs(vm, nav) }
        composable(Routes.PROFILE, arguments = listOf(navArgument("id") { type = NavType.StringType })) { entry ->
            val id = entry.arguments?.getString("id") ?: Routes.NEW
            ProfileScreen(vm, id, nav)
        }
        composable(
            Routes.ITEM,
            arguments = listOf(navArgument("type") { type = NavType.StringType }, navArgument("index") { type = NavType.IntType }),
        ) { entry ->
            ItemEditor(vm, entry.arguments?.getString("type").orEmpty(), entry.arguments?.getInt("index") ?: -1, onDone = { nav.popBackStack() })
        }
        composable(
            Routes.CONDITION,
            arguments = listOf(navArgument("type") { type = NavType.StringType }, navArgument("index") { type = NavType.IntType }),
        ) { entry ->
            ConditionEditor(vm, entry.arguments?.getString("type").orEmpty(), entry.arguments?.getInt("index") ?: -1, onDone = { nav.popBackStack() })
        }
        composable(Routes.BLOCK_SCREEN) { BlockScreenSettings(vm, onBack = { nav.popBackStack() }) }
        composable(Routes.BROWSERS) { SupportedBrowsersScreen(vm, onBack = { nav.popBackStack() }) }
        composable(Routes.PERMISSIONS) { PermissionsScreen(onBack = { nav.popBackStack() }) }
    }
}

private enum class Tab(val label: String, val icon: ImageVector, val selectedIcon: ImageVector) {
    PROFILES("Profiles", Icons.Outlined.Folder, Icons.Filled.Folder),
    STRICT("Strict Mode", Icons.Outlined.Lock, Icons.Filled.Lock),
    INSIGHTS("Insights", Icons.Outlined.BarChart, Icons.Filled.BarChart),
    SETTINGS("Settings", Icons.Outlined.Settings, Icons.Filled.Settings),
}

@Composable
private fun MainTabs(vm: AppViewModel, nav: NavHostController) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.surface,
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                Tab.entries.forEachIndexed { i, t ->
                    NavigationBarItem(
                        selected = tab == i,
                        onClick = { tab = i },
                        icon = { Icon(if (tab == i) t.selectedIcon else t.icon, null) },
                        label = { Text(t.label) },
                    )
                }
            }
        },
    ) { padding ->
        val m = Modifier.padding(padding)
        when (Tab.entries[tab]) {
            Tab.PROFILES -> ProfilesTab(vm, nav, m)
            Tab.STRICT -> StrictTab(vm, m)
            Tab.INSIGHTS -> InsightsTab(vm, m)
            Tab.SETTINGS -> SettingsTab(vm, nav, m)
        }
    }
}
