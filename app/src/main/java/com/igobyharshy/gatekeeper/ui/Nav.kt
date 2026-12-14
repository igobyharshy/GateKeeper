package com.igobyharshy.gatekeeper.ui

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.screens.AdvancedOptionsScreen
import com.igobyharshy.gatekeeper.ui.screens.AppWeb
import com.igobyharshy.gatekeeper.ui.screens.BlockScreenSettings
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.screens.DashboardWeb
import com.igobyharshy.gatekeeper.ui.screens.OnboardingFlow
import com.igobyharshy.gatekeeper.ui.screens.SetupScreen
import com.igobyharshy.gatekeeper.ui.screens.StrictScreen
import com.igobyharshy.gatekeeper.ui.screens.SupportedBrowsersScreen
import com.igobyharshy.gatekeeper.ui.screens.UnlockMethodScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map

object Routes {
    const val ONBOARDING = "onboarding"
    const val MAIN = "main"
    const val SETUP = "setup"
    const val UNLOCK_METHOD = "strict/method"
    const val ADVANCED = "strict/advanced"
    const val COOLDOWN = "strict/cooldown"
    const val BLOCK_SCREEN = "settings/block-screen"
    const val BROWSERS = "settings/browsers"
    const val STRICT = "strict"
}

/**
 * Build 26: the phone app is the web app (Dashboard, Blocking, Partners, Settings), the same pages
 * as on a computer. What only this phone has opens as its own screen on top, from those pages:
 * its Strict Mode, permissions, block screen and browsers (web/src/phone.ts openPhone).
 */
@Composable
fun GatekeeperRoot(vm: AppViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    val snackbar = remember { SnackbarHostState() }
    // Decided once: the store loads synchronously, so the first value is the saved one.
    val start = remember { if (state.settings.onboardingDone) Routes.MAIN else Routes.ONBOARDING }
    // One WebView for the app's lifetime.
    val context = LocalContext.current
    val web = remember { DashboardWeb(context) }
    DisposableEffect(web) { onDispose { web.destroy() } }
    // Back from Settings (or any other app): the permissions card reads the phone again.
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    DisposableEffect(web, lifecycle) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, e -> if (e == androidx.lifecycle.Lifecycle.Event.ON_RESUME) web.permissionsChanged() }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }

    // The phone's own screens, asked for by the page (GatekeeperAndroid.open).
    DisposableEffect(web, nav) {
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        val screens = mapOf(
            "/phone/strict" to Routes.STRICT,
            "/phone/setup" to Routes.SETUP,
            "/phone/block-screen" to Routes.BLOCK_SCREEN,
            "/phone/browsers" to Routes.BROWSERS,
        )
        web.opener = { path ->
            val route = screens[path.substringBefore('?').substringBefore('#').trimEnd('/')]
            if (route != null) main.post { nav.navigate(route) { launchSingleTop = true } }
            route != null
        }
        onDispose { web.opener = null }
    }

    // Strict Mode changes on the phone reach the dashboard a moment after they're made.
    LaunchedEffect(web) {
        vm.store.state.map { it.strict }.distinctUntilChanged().drop(1).collectLatest {
            // The page's lock state follows at once (it reads the phone's Strict Mode again); the sync follows in a moment.
            web.refreshPage()
            delay(2_000)
            web.syncProfiles()
            web.refreshPage()
        }
    }

    CompositionLocalProvider(LocalSnackbar provides snackbar) {
        // The same motion as the web pages it sits among (phone.css page-push / page-pop): the new
        // screen slides 32 dp in from the side it comes from and fades in, 250 ms, standard easing.
        val slide = with(LocalDensity.current) { 32.dp.roundToPx() }
        val ease = CubicBezierEasing(0.2f, 0f, 0f, 1f)
        NavHost(
            navController = nav,
            startDestination = start,
            enterTransition = { fadeIn(tween(250, easing = ease)) + slideInHorizontally(tween(250, easing = ease)) { slide } },
            exitTransition = { fadeOut(tween(100)) },
            popEnterTransition = { fadeIn(tween(250, easing = ease)) + slideInHorizontally(tween(250, easing = ease)) { -slide } },
            popExitTransition = { fadeOut(tween(100)) },
        ) {
            composable(Routes.ONBOARDING) {
                OnboardingFlow(onDone = {
                    vm.store.updateSettings { it.copy(onboardingDone = true) }
                    nav.navigate(Routes.MAIN) { popUpTo(Routes.ONBOARDING) { inclusive = true } }
                })
            }
            composable(Routes.MAIN) { AppWeb(web) }
            composable(Routes.STRICT) { StrictScreen(vm, nav) }
            composable(Routes.SETUP) { SetupScreen(onBack = { nav.popBackStack() }) }
            composable(Routes.UNLOCK_METHOD) { UnlockMethodScreen(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.ADVANCED) { AdvancedOptionsScreen(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.COOLDOWN) { CooldownScreen(vm, onDone = { nav.popBackStack() }) }
            composable(Routes.BLOCK_SCREEN) { BlockScreenSettings(vm, onBack = { nav.popBackStack() }) }
            composable(Routes.BROWSERS) { SupportedBrowsersScreen(vm, onBack = { nav.popBackStack() }) }
        }
    }
}
