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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureScreenRoboImage
import com.igobyharshy.gatekeeper.block.BlockScreen
import com.igobyharshy.gatekeeper.block.QuickStrict
import com.igobyharshy.gatekeeper.block.anchors.Anchor
import com.igobyharshy.gatekeeper.block.anchors.AnchorPlan
import com.igobyharshy.gatekeeper.block.anchors.AnchorStore
import com.igobyharshy.gatekeeper.block.anchors.BREATHE_ID
import com.igobyharshy.gatekeeper.block.anchors.BlockAnchorState
import com.igobyharshy.gatekeeper.block.anchors.BlockAnchors
import com.igobyharshy.gatekeeper.block.anchors.Kind
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.PendingUnlock
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.screens.CooldownScreen
import com.igobyharshy.gatekeeper.ui.theme.FontConfig
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import com.igobyharshy.gatekeeper.ui.theme.Gk
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * "When you're blocked" on the phone's own screens: the block screen with the Instead card (every
 * kind, breathing, feelings, the note), the Strict cooldown with a card, and the worst cases (a
 * 400-character note, text at 130%, a small phone, no motion), light and dark, to build/outputs/roborazzi.
 */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w412dp-h915dp-xxhdpi")
class AnchorScreenshotTest {

    @get:Rule
    val compose = createComposeRule()

    private val dark = mutableStateOf(false)

    @Before
    fun setUp() {
        FontConfig.downloadable = false
        AnchorStore.reset()
    }

    @After
    fun tearDown() = AnchorStore.reset()

    /** [fontScale]: the phone's text size (Settings › Display), as Compose sees it. */
    private fun set(content: @Composable () -> Unit, fontScale: Float = 1f) {
        compose.setContent {
            val snackbar = remember { androidx.compose.material3.SnackbarHostState() }
            val density = LocalDensity.current
            GatekeeperTheme(dark = dark.value) {
                CompositionLocalProvider(LocalSnackbar provides snackbar, LocalDensity provides Density(density.density, density.fontScale * fontScale)) {
                    Box(Modifier.fillMaxSize().background(Gk.colors.background)) { content() }
                }
            }
        }
    }

    private fun capture(name: String) {
        captureScreenRoboImage("build/outputs/roborazzi/${name}_light.png")
        dark.value = true
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(1_000)
        captureScreenRoboImage("build/outputs/roborazzi/${name}_dark.png")
        dark.value = false
    }

    private fun shot(name: String, content: @Composable () -> Unit, before: () -> Unit = {}, fontScale: Float = 1f) {
        set(content, fontScale)
        compose.waitForIdle()
        before()
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(2_000)
        capture(name)
    }

    // Sample plan (made up; never the owner's own) ------------------------------------------------

    private val now = System.currentTimeMillis()
    private val reason = BlockReason("Evenings", "Short videos", "YouTube", BlockReason.Kind.SECTION)
    private fun quick() = QuickStrict(15, null, onLock = { System.currentTimeMillis() + it * 60_000L })

    private val note = Anchor("n1", Kind.NOTE, text = "You wanted to finish the chapter tonight. The feed will still be there tomorrow.")
    private val think = Anchor("t1", Kind.THINK, lines = listOf("A few minutes of something new", "Still scrolling, a bit flat", "Wishing I'd gone to bed earlier"))
    private val water = Anchor("d1", Kind.DO, text = "Drink a glass of water")
    private val call = Anchor("d2", Kind.DO, text = "Call someone you like", feelings = listOf("lonely"))
    private val link = Anchor("l1", Kind.LINK, text = "A calm channel", url = "https://www.youtube.com/@calmchannel")
    private val app = Anchor("a1", Kind.APP, text = "Reader", pkg = "org.example.reader")
    private val breathe = Anchor(BREATHE_ID, Kind.BREATHE, minutes = 3)

    private fun plan(vararg a: Anchor, ask: Boolean = true) = AnchorPlan(anchors = a.toList(), ask = ask)

    private fun state(plan: AnchorPlan) = BlockAnchorState(plan = plan, now = now, journal = emptyList(), entryId = "e1")

    private fun block(plan: AnchorPlan, seconds: Int = 10, quick: QuickStrict? = quick(), reduceMotion: Boolean = false) = @Composable {
        BlockScreen("Gatekeeper kept this closed", reason, true, seconds, quick = quick, anchors = { BlockAnchors(state(plan), reduceMotion = reduceMotion) }) {}
    }

    // The block screen --------------------------------------------------------------------------

    @Test fun a1_note() = shot("10a_anchor_note", block(plan(note, water, breathe)))
    @Test fun a2_think() = shot("10b_anchor_think", block(plan(think, ask = false)))
    @Test fun a3_do() = shot("10c_anchor_do", block(plan(water, note)))
    @Test fun a4_do_chosen() = shot("10d_anchor_do_chosen", block(plan(water, note)), before = { compose.onNodeWithText("I'll do this").performClick() })
    @Test fun a5_link() = shot("10e_anchor_link", block(plan(link, ask = false)))
    @Test fun a6_app() = shot("10f_anchor_app", block(plan(app, note, ask = false)))
    @Test fun a7_breathe() = shot("10g_anchor_breathe", block(plan(breathe, note, ask = false)))
    @Test fun a8_feeling() = shot("10h_anchor_feeling", block(plan(note, call)), before = { compose.onNodeWithText("Lonely").performClick() })
    @Test fun a9_feelings_only() = shot("10i_anchor_feelings_only", block(plan()))
    @Test fun b1_words() = shot("10j_anchor_words", block(plan(note)), before = {
        compose.onNodeWithText("Add a few words").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("A few words").performTextInput("Long day, just want to switch off")
    })
    @Test fun b2_another() = shot("10k_anchor_another", block(plan(note, think, water)), before = { compose.onNodeWithText("Another").performClick() })
    @Test fun b3_ready() = shot("10l_anchor_ready_no_quick", block(plan(note, water), seconds = 0, quick = null))

    /** Breathing, 2.5 seconds in: the circle part-way, "Breathe in", the time left beside Stop. */
    @Test fun c1_breathing() = breathing("10m_anchor_breathing", reduceMotion = false)

    /** Animations removed: the circle stays still and the seconds are written out. */
    @Test fun c2_breathing_still() = breathing("10n_anchor_breathing_still", reduceMotion = true)

    private fun breathing(name: String, reduceMotion: Boolean) {
        set(block(plan(breathe, ask = false), reduceMotion = reduceMotion))
        compose.waitForIdle()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithText("Start").performClick()
        compose.mainClock.advanceTimeBy(2_500)
        capture(name)
    }

    // Worst cases -------------------------------------------------------------------------------

    // Exactly 400 characters, the most a note can hold (the same note as the web dev pages).
    private val long = Anchor("n2", Kind.NOTE, text = "You said you wanted evenings back. Remember how good last Sunday felt: the walk, the long call, " +
        "the book you finally finished. None of it came from scrolling. The feeling right now is real, and it will pass " +
        "in a few minutes whether you open this or not. Put the phone face down, get a glass of water, and give it ten " +
        "minutes. If you still want it after that, decide then, on purpose. You can do this.")

    @Test fun d1_long_note() = shot("10o_anchor_long_note", block(plan(long, water)))

    @Test fun d2_font_130() = shot("10p_anchor_font130", block(plan(long, water)), fontScale = 1.3f)

    @Config(qualifiers = "w360dp-h640dp-xhdpi")
    @Test fun d3_small_phone() = shot("10q_anchor_small_phone", block(plan(note, water)))

    @Config(qualifiers = "w600dp-h960dp-xhdpi")
    @Test fun d4_wide() = shot("10r_anchor_600", block(plan(note, water)))

    @Test fun d5_quick_locked() = shot("10s_anchor_quick_locked", block(plan(note, water), seconds = 0, quick = QuickStrict(15, now + 42 * 60_000L, onLock = { 0L })))

    @Test fun d6_why_open() = shot("10t_anchor_why_open", block(plan(note, water)), before = { compose.onNodeWithText("Why was this blocked?").performClick() })

    // The Strict cooldown -----------------------------------------------------------------------

    @Test fun e1_cooldown() {
        val app = RuntimeEnvironment.getApplication() as Application
        AnchorStore.setPlan(app, plan(note, water, breathe.copy(on = true), link, ask = true))
        val vm = AppViewModel(app)
        vm.store.replace(vm.store.current.copy(strict = StrictMode(enabled = true, pending = PendingUnlock(UnlockAction.UNLOCK_FOR_A_WHILE, System.currentTimeMillis() + 14 * 60_000L))))
        shot("10u_cooldown_anchor", { CooldownScreen(vm) {} })
    }
}
