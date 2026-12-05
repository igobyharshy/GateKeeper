package com.igobyharshy.gatekeeper

import android.app.Application
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.navigation.compose.rememberNavController
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureScreenRoboImage
import com.igobyharshy.gatekeeper.block.BlockScreen
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.PendingUnlock
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.Stats
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.TimeRange
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.model.WEEKDAYS
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Tab
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.screens.AdvancedOptionsScreen
import com.igobyharshy.gatekeeper.ui.screens.BlockScreenSettings
import com.igobyharshy.gatekeeper.ui.screens.ConditionEditor
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.screens.ItemEditor
import com.igobyharshy.gatekeeper.ui.screens.OnboardingFlow
import com.igobyharshy.gatekeeper.ui.screens.ProfileDetailScreen
import com.igobyharshy.gatekeeper.ui.screens.ProfileEditorScreen
import com.igobyharshy.gatekeeper.ui.screens.BlockingTab
import com.igobyharshy.gatekeeper.ui.BlockingSide
import com.igobyharshy.gatekeeper.ui.screens.SettingsScreen
import com.igobyharshy.gatekeeper.ui.MainShell
import com.igobyharshy.gatekeeper.cloud.BrowserConfig
import com.igobyharshy.gatekeeper.cloud.BrowserProfile
import com.igobyharshy.gatekeeper.cloud.BrowserRule
import com.igobyharshy.gatekeeper.cloud.CloudSession
import com.igobyharshy.gatekeeper.cloud.CloudStore
import com.igobyharshy.gatekeeper.cloud.CloudUser
import com.igobyharshy.gatekeeper.cloud.PcStrict
import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.cloud.Remote
import com.igobyharshy.gatekeeper.ui.screens.StrictTab
import com.igobyharshy.gatekeeper.ui.screens.SupportedAppsScreen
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

/** Renders every main screen in light and dark to build/outputs/roborazzi for design review. */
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
        vm.blockingSide = BlockingSide.PHONE
        CloudStore(app).session = null
        ProfileSync.showForTest(app, Remote())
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

    private fun tabs(tab: Tab) = @Composable {
        vm.tab = tab
        val nav = rememberNavController()
        when (tab) {
            Tab.BLOCKING -> BlockingTab(vm, nav, Modifier)
            else -> Unit // web pages in a WebView
        }
    }

    /** The whole shell: logo top bar, the Profiles tab, the bottom bar. */
    private fun shell() = @Composable {
        val nav = rememberNavController()
        MainShell(Tab.BLOCKING, onTab = {}, onSettings = {}) { m -> BlockingTab(vm, nav, m) }
    }

    private fun settings() = @Composable { SettingsScreen(vm, rememberNavController()) }

    /** Signed in (an expired token, so nothing syncs in tests) with two browser profiles and the PC locked. */
    private fun signedIn(pcLocked: Boolean = false) {
        val app = RuntimeEnvironment.getApplication()
        CloudStore(app).session = CloudSession("t", "r", 0, CloudUser("u", "harshy@example.com"))
        ProfileSync.showForTest(
            app,
            Remote(
                browserProfiles = listOf(
                    BrowserProfile("b1", "YouTube rabbit holes", true, 0, BrowserConfig(allowanceMinutes = 30, block = listOf(BrowserRule("ytChannel", "equals", "@AsmonTV"), BrowserRule("domain", "contains", "youtube.com", and = listOf(BrowserRule("page", "contains", "corridor")))))),
                    BrowserProfile("b2", "Anime on Pinterest", false, 1, BrowserConfig(from = 9 * 60, to = 18 * 60, days = listOf(true, true, true, true, true, false, false), block = listOf(BrowserRule("domain", "contains", "pinterest.com", and = listOf(BrowserRule("page", "contains", "anime")))))),
                ),
                pcStrict = PcStrict(enabled = true, method = "cooldown", locked = pcLocked),
                at = 1,
            ),
        )
    }

    @Test fun a1_welcome() = shot("1a_welcome", { WelcomeScreen {} })
    @Test fun a2_checklist() = shot("1b_checklist", { OnboardingFlow {} }, before = { compose.onNodeWithText("Get started").performClick() })

    @Test fun b0_home_empty() { vm.store.replace(AppState()); shot("1f_home_empty", tabs(Tab.BLOCKING)) }
    @Test fun b1_home() = shot("2a_home", tabs(Tab.BLOCKING))
    @Test fun b1a_shell() { signedIn(); shot("0a_shell_profiles", shell()) }
    @Test fun b1b_blocking_strict() { signedIn(pcLocked = true); strictOn(); shot("2a2_blocking_phone_strict", tabs(Tab.BLOCKING)) }
    @Test fun b1c_blocking_computer() { signedIn(pcLocked = true); vm.blockingSide = BlockingSide.COMPUTER; shot("2a3_blocking_computer", tabs(Tab.BLOCKING)) }
    @Test fun b1d_blocking_computer_signed_out() { vm.blockingSide = BlockingSide.COMPUTER; shot("2a4_blocking_computer_signed_out", tabs(Tab.BLOCKING)) }

    @Test fun b2_new_profile() {
        vm.newDraft(); vm.updateDraft { it.copy(name = "Games") }
        shot("2b_new_profile", { ProfileEditorScreen(vm, "new", rememberNavController()) })
    }

    @Test fun b3_add_item_sheet() {
        vm.newDraft(); vm.updateDraft { it.copy(name = "Games") }
        shot("2c_add_item", { ProfileEditorScreen(vm, "new", rememberNavController()) }, before = { compose.onNodeWithText("Add item").performClick() })
    }

    @Test fun b4_profile_ready() {
        vm.newDraft()
        vm.updateDraft { games().copy(id = it.id) }
        shot("2h_profile_ready", { ProfileEditorScreen(vm, "new", rememberNavController()) })
    }

    @Test fun c1_keywords() {
        vm.editDraft(CREATORS)
        shot("2d_keywords", { ItemEditor(vm, "keywords", 0) {} })
    }

    @Test fun c2_browsers() = shot("2d1_browsers", {
        SupportedAppsScreen(vm, browsers = true, targets = com.igobyharshy.gatekeeper.model.KeywordTargets(), onTargets = {}, onBack = {})
    })

    @Test fun c3_websites() { vm.editDraft(CREATORS); shot("2f_websites", { ItemEditor(vm, "websites", 1) {} }) }
    @Test fun c4_sections() { vm.editDraft(SHORTS); shot("4a_sections", { ItemEditor(vm, "sections", 0) {} }) }
    @Test fun c5_time() { vm.editDraft(SHORTS); shot("2g1_time", { ConditionEditor(vm, "time", 0) {} }) }
    @Test fun c6_usage() { vm.editDraft(GAMES); shot("2g2_usage", { ConditionEditor(vm, "usage", 0) {} }) }
    @Test fun c7_launch() { vm.newDraft(); shot("2g3_launch", { ConditionEditor(vm, "launch", -1) {} }) }
    @Test fun c8_wifi() { vm.newDraft(); shot("2g5_wifi", { ConditionEditor(vm, "wifi", -1) {} }) }

    @Test fun d1_profile_detail() = shot("3b_profile", { ProfileDetailScreen(vm, CREATORS, false, rememberNavController()) })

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

    @Test fun f1_settings_teal() { ThemePrefs.accent = "teal"; try { shot("settings_teal", settings()) } finally { ThemePrefs.accent = "purple" } }
    @Test fun f2_settings() = shot("settings", settings())
    @Test fun e8_strict_pc() { signedIn(pcLocked = true); shot("5g_strict_with_pc", strict()) }
    @Test fun f3_block_settings() = shot("settings_block_screen", { BlockScreenSettings(vm) {} })

    @Test fun g1_block_screen() = shot("7a_block_screen", {
        BlockScreen("Gatekeeper kept this closed", BlockReason("Creators I avoid", "Daily Drama", "YouTube", BlockReason.Kind.KEYWORD), true, 10) {}
    })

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
