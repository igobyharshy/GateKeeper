package com.igobyharshy.gatekeeper

import android.app.Application
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.navigation.compose.rememberNavController
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureScreenRoboImage
import com.igobyharshy.gatekeeper.block.BlockScreen
import com.igobyharshy.gatekeeper.block.PauseScreen
import com.igobyharshy.gatekeeper.engine.OwnAppPause
import com.igobyharshy.gatekeeper.block.QuickStrict
import com.igobyharshy.gatekeeper.timer.FloatingTimerChip
import com.igobyharshy.gatekeeper.timer.TimerFace
import com.igobyharshy.gatekeeper.timer.CountFace
import com.igobyharshy.gatekeeper.timer.CountIcon
import com.igobyharshy.gatekeeper.timer.ChipMenu
import com.igobyharshy.gatekeeper.block.CheckScreen
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.PendingUnlock
import com.igobyharshy.gatekeeper.model.QuickLock
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.Stats
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.TimeRange
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.model.WEEKDAYS
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.screens.AdvancedOptionsScreen
import com.igobyharshy.gatekeeper.ui.screens.BlockScreenSettings
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.screens.OnboardingFlow
import com.igobyharshy.gatekeeper.cloud.CloudStore
import com.igobyharshy.gatekeeper.ui.screens.StrictTab
import com.igobyharshy.gatekeeper.ui.screens.SupportedBrowsersScreen
import com.igobyharshy.gatekeeper.ui.screens.UnlockMethodScreen
import com.igobyharshy.gatekeeper.ui.screens.WelcomeScreen
import com.igobyharshy.gatekeeper.ui.theme.FontConfig
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import com.igobyharshy.gatekeeper.ui.theme.Gk
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.LocalDate

/** Renders the phone's own screens (the rest is the web app) in light and dark to build/outputs/roborazzi. */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w412dp-h915dp-xxhdpi")
class ScreenshotTest {

    @get:Rule
    val compose = createComposeRule()

    private lateinit var vm: AppViewModel
    private val dark = mutableStateOf(false)

    @Before
    fun setUp() {
        FontConfig.downloadable = false
        val app = RuntimeEnvironment.getApplication() as Application
        vm = AppViewModel(app)
        vm.store.replace(sample())
        CloudStore(app).session = null
    }

    private fun shot(name: String, content: @Composable () -> Unit, before: () -> Unit = {}) {
        compose.setContent {
            val snackbar = remember { androidx.compose.material3.SnackbarHostState() }
            GatekeeperTheme(dark = dark.value) {
                CompositionLocalProvider(LocalSnackbar provides snackbar) {
                    Box(Modifier.fillMaxSize().background(Gk.colors.background)) { content() }
                }
            }
        }
        compose.waitForIdle()
        before()
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(2_000)
        captureScreenRoboImage("build/outputs/roborazzi/${name}_light.png")
        dark.value = true
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(1_000)
        captureScreenRoboImage("build/outputs/roborazzi/${name}_dark.png")
        dark.value = false
    }

    private fun strict() = @Composable {
        StrictTab(vm, rememberNavController(), Modifier)
    }

    /** The flow timer (Build 52): a timer pill, and a separate Reels pill that pops up in Reels; its tap menu; at 160%. */
    private fun timer(
        menu: Boolean, scale: Float, timer: TimerFace? = TimerFace("0:08:42", 0.1f), count: CountFace? = null,
    ) = @Composable {
        Box(Modifier.padding(16.dp)) {
            FloatingTimerChip(timer = timer, count = count, spoken = "8 minutes in this app today", opacity = 0.92f, textScale = scale,
                menuOpen = menu, menu = ChipMenu(app = "Reddit", hideMinutes = 5, canHideInApp = timer != null, strict = true),
                onTap = {}, onHold = {}, onBlockHour = {}, onBlockToday = {}, onHideForAWhile = {}, onHideInApp = {}, onStrict = {},
                onDrag = { _, _ -> }, onDragEnd = {})
        }
    }
    private val reels = CountFace("14", "Reels", CountIcon.REELS, null)
    @Test fun t1_floating_timer() = shot("9a_floating_timer", timer(menu = false, scale = 1f))
    @Test fun t2_floating_timer_menu() = shot("9b_floating_timer_menu", timer(menu = true, scale = 1f, timer = TimerFace("0:24:10", 0.6f), count = reels))
    @Test fun t3_floating_timer_large() = shot("9c_floating_timer_large", timer(menu = false, scale = 1.6f, count = reels))
    @Test fun t4_timer_and_reels() = shot("9d_timer_and_reels", timer(menu = false, scale = 1f, timer = TimerFace("0:24:10", 0.6f), count = reels))
    @Test fun t5_reels_alone_menu() = shot("9e_reels_alone_menu", timer(menu = true, scale = 1f, timer = null, count = CountFace("0", "Reels left", CountIcon.REELS, 1.05f)))
    @Test fun t6_over_large() = shot("9f_over_large", timer(menu = false, scale = 1.6f, timer = TimerFace("+0:12:00", 1f, over = true), count = CountFace("0", "Reels left", CountIcon.REELS, 1.05f)))
    @Test fun t7c_posts_in_a_feed() = shot("9k_posts_in_a_feed", timer(menu = false, scale = 1f, timer = TimerFace("0:06:10", 0.2f), count = CountFace("37", "posts", CountIcon.POSTS, null)))
    @Test fun t7d_reels_left() = shot("9l_reels_left", timer(menu = false, scale = 1f, timer = TimerFace("0:09:40", 0.3f), count = CountFace("18", "Reels left", CountIcon.REELS, 0.4f)))
    @Test fun t7b_scroll_limit() = shot("9j_scroll_limit", timer(menu = false, scale = 1f, timer = TimerFace("0:12:30", 0.35f), count = CountFace("12", "left", CountIcon.POSTS, 0.4f)))
    @Test fun t7_count_warning() = shot("9g_count_warning", timer(menu = false, scale = 1f, timer = TimerFace("0:31:02", 0.8f), count = CountFace("5", "Reels left", CountIcon.REELS, 0.83f, warning = true)))

    /** The check after 30 minutes in one app (Build 47). */
    @Test fun t8_check() = shot("9h_check", { CheckScreen("Reddit", 30, "42 posts", onClose = {}, onMore = {}, onBlock = {}) })
    @Test fun t9_check_long() = shot("9i_check_long", { CheckScreen("YouTube", 75, null, onClose = {}, onMore = {}, onBlock = {}) })

    @Test fun a1_welcome() = shot("1a_welcome", { WelcomeScreen {} })
    @Test fun a2_checklist() = shot("1b_checklist", { OnboardingFlow {} }, before = { compose.onNodeWithText("Get started").performClick() })

    @Test fun c2_browsers() = shot("2d1_browsers", { SupportedBrowsersScreen(vm) {} })

    @Test fun e1_strict_off() = shot("5a_strict_off", strict())
    @Test fun e2_turn_on_dialog() = shot("5e_turn_on", strict(), before = { compose.onNodeWithText("Turn on").performClick() })
    @Test fun e3_unlock_method() = shot("5b_unlock_method", { UnlockMethodScreen(vm) {} })
    @Test fun e4_advanced() = shot("5c_advanced", { AdvancedOptionsScreen(vm) {} })
    @Test fun e5_strict_on() { strictOn(); shot("5f_strict_on", strict()) }
    @Test fun e6_unlock_sheet() { strictOn(); shot("6a_unlock_sheet", strict(), before = { compose.onNodeWithText("Unlock").performClick() }) }

    @Test fun e7_cooldown() {
        strictOn()
        vm.store.replace(vm.store.current.copy(strict = vm.store.current.strict.copy(pending = PendingUnlock(UnlockAction.UNLOCK_FOR_A_WHILE, System.currentTimeMillis() + 14 * 60_000L))))
        shot("6b_cooldown", { CooldownScreen(vm) {} })
    }

    @Test fun f1_strict_teal() { ThemePrefs.accent = "teal"; try { shot("5h_strict_teal", strict()) } finally { ThemePrefs.accent = "purple" } }
    @Test fun f3_block_settings() = shot("settings_block_screen", { BlockScreenSettings(vm) {} })

    @Test fun g1_block_screen() = shot("7a_block_screen", {
        BlockScreen("Gatekeeper kept this closed", BlockReason("Creators I avoid", "Daily Drama", "YouTube", BlockReason.Kind.KEYWORD), true, 10) {}
    })

    private val blocked = BlockReason("Creators I avoid", "Daily Drama", "YouTube", BlockReason.Kind.KEYWORD)
    private fun quick(minutes: Int = 15, until: Long? = null) = QuickStrict(minutes, until, onLock = { System.currentTimeMillis() + it * 60_000L })

    @Test fun g2_block_quick() = shot("7b_block_quick", { BlockScreen("Gatekeeper kept this closed", blocked, true, 10, quick()) {} })
    @Test fun g3_block_quick_ready() = shot("7c_block_quick_ready", { BlockScreen("Gatekeeper kept this closed", blocked, true, 0, quick(60)) {} })
    @Test fun g4_block_quick_open() = shot("7d_block_quick_open", { BlockScreen("Gatekeeper kept this closed", blocked, true, 10, quick(), startOpen = true) {} })
    @Test fun g5_block_quick_other() = shot("7e_block_quick_other", { BlockScreen("Gatekeeper kept this closed", blocked, true, 10, quick(90), startOpen = true) {} })
    @Test fun g6_block_quick_locked() = shot("7f_block_quick_locked", {
        BlockScreen("Gatekeeper kept this closed", blocked, true, 0, quick(until = System.currentTimeMillis() + 42 * 60_000L)) {}
    })
    @Test fun g7_block_quick_tap() = shot("7g_block_quick_tapped", { BlockScreen("Gatekeeper kept this closed", blocked, true, 10, quick()) {} },
        before = { compose.onNodeWithContentDescription("Lock for 15 min. Turns on Strict Mode.").performClick() })

    @Test fun h1_pause_app_info() = shot("8a_pause_app_info", {
        PauseScreen("Gatekeeper", OwnAppPause.line(OwnAppPause.Kind.APP_INFO), 10, quick(), onContinue = {}, onLeave = {})
    })
    @Test fun h2_pause_uninstall_ready() = shot("8b_pause_uninstall_ready", {
        PauseScreen("Gatekeeper", OwnAppPause.line(OwnAppPause.Kind.UNINSTALL), 0, quick(), onContinue = {}, onLeave = {})
    })

    @Test fun e8_strict_quick() {
        val now = System.currentTimeMillis()
        vm.store.replace(vm.store.current.copy(strict = StrictMode(quick = QuickLock(now + 42 * 60_000L, 0L, -1))))
        shot("5i_strict_quick", strict())
    }

    // Sample data --------------------------------------------------------------------------------

    private fun strictOn() {
        vm.store.replace(vm.store.current.copy(strict = StrictMode(enabled = true)))
    }

    private fun games() = Profile(
        id = GAMES,
        name = "Games",
        items = listOf(
            Item.Apps(listOf("com.supercell.clashroyale", "com.mojang.minecraftpe", "com.kiloo.subwaysurf", "com.chess", "com.king.candycrushsaga", "com.gameloft.android.ANMP.GloftA9HM")),
            Item.Keywords(listOf("Minecraft", "speedrun", "gameplay", "Fortnite", "patch notes")),
            Item.Websites(listOf("poki.com", "reddit.com/r/gaming", "store.steampowered.com")),
        ),
        conditions = listOf(Condition.UsageLimit(45)),
    )

    private fun sample(): AppState {
        val creators = Profile(
            id = CREATORS,
            name = "Creators I avoid",
            items = listOf(
                Item.Keywords(listOf("Hype Hustle", "Daily Drama", "Prank Kings", "Crypto Chad", "Rage Reacts", "Gossip Tonight")),
                Item.Websites(listOf("reddit.com/r/drama")),
                Item.Sections(listOf(SectionRule("yt_shorts"))),
            ),
        )
        val shorts = Profile(
            id = SHORTS,
            name = "Short videos",
            items = listOf(Item.Sections(listOf(SectionRule("ig_reels"), SectionRule("ig_explore"), SectionRule("ig_home", Redirect.OPEN_MESSAGES), SectionRule("yt_shorts"), SectionRule("sc_spotlight")))),
            conditions = listOf(Condition.Time(listOf(TimeRange(9 * 60, 18 * 60)), WEEKDAYS)),
            pausedUntil = Long.MAX_VALUE,
        )
        val today = LocalDate.now()
        val blocks = mutableMapOf<String, Int>()
        listOf(3, 6, 4, 11, 5, 9, 2).forEachIndexed { i, n ->
            val day = today.minusDays((6 - i).toLong())
            blocks["$day|$CREATORS|Daily Drama"] = n
            blocks["$day|$CREATORS|YouTube Shorts"] = n / 2
            blocks["$day|$GAMES|Minecraft"] = n / 3
        }
        return AppState(profiles = listOf(creators, games(), shorts), stats = Stats(blocks = blocks)).let {
            it.copy(settings = it.settings.copy(onboardingDone = true))
        }
    }

    private companion object {
        const val CREATORS = "creators"
        const val GAMES = "games"
        const val SHORTS = "shorts"
    }
}
