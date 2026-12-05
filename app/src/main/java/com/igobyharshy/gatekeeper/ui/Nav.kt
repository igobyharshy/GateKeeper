package com.igobyharshy.gatekeeper.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.IconButton
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Insights
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.SpaceDashboard
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Insights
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
import com.igobyharshy.gatekeeper.ui.screens.DashboardWeb
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.screens.ItemEditor
import com.igobyharshy.gatekeeper.ui.screens.OnboardingFlow
import com.igobyharshy.gatekeeper.ui.screens.ProfileDetailScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfileEditorScreen
import com.igobyharshy.gatekeeper.ui.screens.BlockingTab
import com.igobyharshy.gatekeeper.ui.screens.SettingsScreen
import com.igobyharshy.gatekeeper.ui.screens.SetupScreen
import com.igobyharshy.gatekeeper.ui.screens.StrictScreen
import com.igobyharshy.gatekeeper.ui.screens.WebPane
import com.igobyharshy.gatekeeper.ui.screens.WebScreen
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
    const val STRICT = "strict"
    const val SETTINGS = "settings"
    const val WEB = "web?path={path}&title={title}"

    fun profile(id: String, edit: Boolean = false) = "profile/$id?edit=$edit"
    fun editor(id: String) = "editor/$id"
    fun item(type: String, index: Int = -1) = "item/$type/$index"
    fun condition(type: String, index: Int = -1) = "condition/$type/$index"
    fun web(path: String, title: String) = "web?path=${android.net.Uri.encode(path)}&title=${android.net.Uri.encode(title)}"

    const val NEW = "new"
}

/** Which device's blocking the Blocking tab shows. The phone's own comes first. */
enum class BlockingSide { PHONE, COMPUTER }

/**
 * The same four tabs as the web app on a phone. Dashboard, Reports and Categories are web pages
 * (one shared WebView); Blocking is native. Settings opens from the gear in the top bar.
 */
enum class Tab(val label: String, val icon: ImageVector, val selectedIcon: ImageVector, val path: String?) {
    DASHBOARD("Dashboard", Icons.Outlined.SpaceDashboard, Icons.Rounded.SpaceDashboard, "/"),
    REPORTS("Reports", Icons.Outlined.Insights, Icons.Rounded.Insights, "/reports"),
    BLOCKING("Blocking", Icons.Outlined.Block, Icons.Rounded.Block, null),
    CATEGORIES("Categories", Icons.Outlined.Category, Icons.Rounded.Category, "/categories"),
}

@Composable
fun GatekeeperRoot(vm: AppViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    val snackbar = remember { androidx.compose.material3.SnackbarHostState() }
    // Decided once: the store loads synchronously, so the first value is the saved one.
    val start = remember { if (state.settings.onboardingDone) Routes.MAIN else Routes.ONBOARDING }
    // One WebView for the app's lifetime, shared by the web tabs and pushed web screens.
    val context = LocalContext.current
    val web = remember { DashboardWeb(context) }
    DisposableEffect(web) { onDispose { web.destroy() } }

    // Addresses the page hands over (GatekeeperAndroid.open): Blocking and phone profiles are native.
    DisposableEffect(web, nav) {
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        val phoneEditor = Regex("^/(?:blocking|profiles)/phone/([^/]+)/([^/?#]+)")
        val browserEditor = Regex("^/(?:blocking|profiles)/browser/[^/?#]+")
        web.opener = { path ->
            val clean = path.substringBefore('?').substringBefore('#').trimEnd('/')
            val ph = phoneEditor.find(clean)
            when {
                clean == "/blocking" || clean == "/blocking/phone" || clean == "/profiles" -> {
                    main.post {
                        // From a web screen (an editor's back or save), go back to the tab underneath.
                        if (nav.currentBackStackEntry?.destination?.route == Routes.WEB) nav.popBackStack()
                        vm.blockingSide = if (clean == "/blocking") BlockingSide.COMPUTER else BlockingSide.PHONE
                        vm.tab = Tab.BLOCKING
                    }
                    true
                }
                ph != null && ph.groupValues[1] == com.igobyharshy.gatekeeper.cloud.CloudStore(context).deviceId -> {
                    val id = ph.groupValues[2]
                    main.post {
                        if (id == Routes.NEW) {
                            vm.newDraft()
                            nav.navigate(Routes.editor(Routes.NEW))
                        } else if (vm.store.current.profiles.any { it.id == id }) nav.navigate(Routes.profile(id))
                    }
                    true
                }
                // An editor opened from the Dashboard tab gets its own screen with a back arrow.
                browserEditor.containsMatchIn(clean) && !web.pushed -> {
                    main.post { nav.navigate(Routes.web(clean, if (clean.endsWith("/new")) "New browser profile" else "Browser profile")) }
                    true
                }
                else -> false
            }
        }
        onDispose { web.opener = null }
    }

    // Profile and Strict Mode changes reach the dashboard a moment after they're made.
    LaunchedEffect(web) {
        vm.store.state.map { it.profiles to it.strict }.distinctUntilChanged().drop(1).collectLatest {
            delay(2_000)
            web.syncProfiles()
        }
    }

    CompositionLocalProvider(LocalSnackbar provides snackbar) {
        NavHost(navController = nav, startDestination = start) {
            composable(Routes.ONBOARDING) {
                OnboardingFlow(onDone = {
                    vm.store.updateSettings { it.copy(onboardingDone = true) }
                    nav.navigate(Routes.MAIN) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
                })
            }
            composable(Routes.MAIN) { MainTabs(vm, nav, web) }
            composable(Routes.STRICT) { StrictScreen(vm, nav) }
            composable(Routes.SETTINGS) { SettingsScreen(vm, nav, web) }
            composable(
                Routes.WEB,
                arguments = listOf(navArgument("path") { type = NavType.StringType }, navArgument("title") { type = NavType.StringType; defaultValue = "" }),
            ) { e ->
                WebScreen(web, e.arguments?.getString("path") ?: "/", e.arguments?.getString("title").orEmpty(), onBack = { nav.popBackStack() })
            }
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
private fun MainTabs(vm: AppViewModel, nav: NavHostController, web: DashboardWeb) {
    MainShell(vm.tab, onTab = { vm.tab = it }, onSettings = { nav.navigate(Routes.SETTINGS) }) { m ->
        val path = vm.tab.path
        if (path != null) WebPane(web, path, m) else BlockingTab(vm, nav, m)
    }
}

/** Top bar, the four tabs at the bottom, and the selected tab in between. */
@Composable
fun MainShell(tab: Tab, onTab: (Tab) -> Unit, onSettings: () -> Unit, content: @Composable (Modifier) -> Unit) {
    Scaffold(
        containerColor = Gk.colors.background,
        snackbarHost = { SnackbarHost(LocalSnackbar.current) },
        topBar = { AppTopBar(onSettings = onSettings) },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer, tonalElevation = 0.dp) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t,
                        onClick = { onTab(t) },
                        icon = { Icon(if (tab == t) t.selectedIcon else t.icon, null) },
                        label = { Text(t.label, style = MaterialTheme.typography.labelMedium, maxLines = 1) },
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
    ) { padding -> content(Modifier.padding(padding)) }
}

/** Like the web app's phone header: the Gatekeeper mark and name, Settings on the right. */
@Composable
fun AppTopBar(onSettings: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(Gk.colors.background).statusBarsPadding().height(56.dp).padding(start = 12.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(30.dp).clip(RoundedCornerShape(9.dp)).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.Shield, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onPrimary)
        }
        Spacer(Modifier.width(10.dp))
        Text("Gatekeeper", style = MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium), modifier = Modifier.weight(1f))
        IconButton(onClick = onSettings) { Icon(Icons.Outlined.Settings, "Settings", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}
