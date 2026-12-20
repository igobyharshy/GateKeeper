package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.timer.TimerApps
import com.igobyharshy.gatekeeper.timer.TimerFormat
import com.igobyharshy.gatekeeper.timer.TimerLogic
import com.igobyharshy.gatekeeper.timer.TimerMode
import com.igobyharshy.gatekeeper.timer.TimerSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The floating timer's logic (F-002): which app, which mode, allowance maths, when it may show. */
class FloatingTimerTest {
    private val now = 1_800_000_000_000L
    private val monday = 1
    private val video = "com.example.video"
    private val social = "com.example.social"

    private fun limited(minutes: Int, vararg pkgs: String, perHour: Boolean = false, days: Set<Int> = (1..7).toSet(), paused: Long? = null) =
        Profile(name = "Limit", items = listOf(Item.Apps(pkgs.toList())), conditions = listOf(Condition.UsageLimit(minutes, perHour = perHour, days = days)), pausedUntil = paused)

    @Test fun allowance_found_for_listed_app() {
        val a = TimerLogic.allowanceFor(listOf(limited(30, video, social)), video, monday, now)
        assertEquals(30, a?.minutes)
        assertEquals(setOf(video, social), a?.pkgs)
    }

    @Test fun shortest_allowance_wins() {
        assertEquals(20, TimerLogic.allowanceFor(listOf(limited(45, video), limited(20, video)), video, monday, now)?.minutes)
    }

    @Test fun no_allowance_for_other_apps_hourly_paused_or_other_days() {
        assertNull(TimerLogic.allowanceFor(listOf(limited(30, social)), video, monday, now))
        assertNull(TimerLogic.allowanceFor(listOf(limited(30, video, perHour = true)), video, monday, now))
        assertNull(TimerLogic.allowanceFor(listOf(limited(30, video, paused = now + 60_000)), video, monday, now))
        assertNull(TimerLogic.allowanceFor(listOf(limited(30, video, days = setOf(6, 7))), video, monday, now))
    }

    @Test fun countdown_counts_the_group_and_stops_at_zero() {
        val a = TimerLogic.Allowance(30, setOf(video, social))
        assertEquals(10 * 60_000L, TimerLogic.valueMs(TimerMode.COUNTDOWN, 5 * 60_000L, 0, a, 20 * 60_000L))
        assertEquals(0L, TimerLogic.valueMs(TimerMode.COUNTDOWN, 5 * 60_000L, 0, a, 45 * 60_000L))
    }

    @Test fun countdown_without_allowance_shows_app_time() {
        assertEquals(7_000L, TimerLogic.valueMs(TimerMode.COUNTDOWN, 7_000L, 99_000L, null, 0))
    }

    @Test fun modes_pick_their_number() {
        assertEquals(7_000L, TimerLogic.valueMs(TimerMode.APP, 7_000L, 99_000L, null, 0))
        assertEquals(99_000L, TimerLogic.valueMs(TimerMode.PHONE, 7_000L, 99_000L, null, 0))
    }

    @Test fun formats() {
        assertEquals("0:08:42", TimerLogic.format(522_000L, TimerFormat.CLOCK))
        assertEquals("1:05:09", TimerLogic.format(3_909_000L, TimerFormat.CLOCK))
        assertEquals("1h 05m", TimerLogic.format(3_909_000L, TimerFormat.WORDS))
        assertEquals("8m 42s", TimerLogic.format(522_000L, TimerFormat.WORDS))
        assertEquals("0:00:00", TimerLogic.format(-5L, TimerFormat.CLOCK))
    }

    private val on = TimerSettings(enabled = true)
    private fun sit(pkg: String? = video, hasLimit: Boolean = true) = TimerLogic.Situation(pkg = pkg, hasLimit = hasLimit, now = now)

    @Test fun off_by_default() {
        assertFalse(TimerSettings().enabled)
        assertFalse(TimerLogic.visible(TimerSettings(), sit()))
    }

    /** The owner saw nothing in any app: "Apps with a limit" was the default. Every app is now. */
    @Test fun every_app_by_default() {
        assertEquals(TimerApps.ALL, TimerSettings().apps)
        assertEquals(TimerApps.ALL, TimerApps.of(null))
        assertTrue(TimerLogic.visible(on, sit(hasLimit = false)))
        assertEquals(TimerLogic.Why.SHOWN, TimerLogic.why(on, sit(hasLimit = false)))
    }

    @Test fun apps_with_a_limit_say_why_the_others_show_nothing() {
        val limited = on.copy(apps = TimerApps.LIMITED)
        assertTrue(TimerLogic.visible(limited, sit(hasLimit = true)))
        assertEquals(TimerLogic.Why.NO_LIMIT, TimerLogic.why(limited, sit(hasLimit = false)))
    }

    @Test fun one_switch_per_app_means_the_same_in_every_choice() {
        val all = on.withApp(video, on = false)
        assertEquals(TimerLogic.Why.NOT_CHOSEN, TimerLogic.why(all, sit()))
        assertTrue(TimerLogic.visible(all, sit(pkg = social)))
        assertTrue(TimerLogic.visible(all.withApp(video, on = true), sit()))

        val chosen = on.copy(apps = TimerApps.CHOSEN).withApp(social, on = true)
        assertTrue(TimerLogic.visible(chosen, sit(pkg = social)))
        assertEquals(TimerLogic.Why.NOT_CHOSEN, TimerLogic.why(chosen, sit(pkg = video)))
        // Switching apps off in "Every app" doesn't touch the chosen list, and the other way round.
        assertEquals(setOf(social), chosen.onlyApps)
        assertEquals(setOf(video), all.hiddenApps)
        // Switching one off in "Every app" makes it "Every app except" (Build 50).
        assertEquals(TimerApps.EXCEPT, all.apps)
        assertEquals(TimerLogic.Why.NOT_CHOSEN, TimerLogic.why(on.copy(apps = TimerApps.EXCEPT, hiddenApps = setOf(video)), sit()))
    }

    @Test fun show_it_now_shows_anywhere_but_the_lock_screen() {
        val preview = sit(pkg = "com.igobyharshy.gatekeeper").copy(notAnApp = true, previewUntil = now + 5_000)
        assertEquals(TimerLogic.Why.PREVIEW, TimerLogic.why(TimerSettings(), preview))
        assertTrue(TimerLogic.visible(TimerSettings(), preview))
        assertFalse(TimerLogic.visible(TimerSettings(), preview.copy(locked = true)))
        assertFalse(TimerLogic.visible(TimerSettings(), preview.copy(previewUntil = now - 1)))
    }

    @Test fun every_reason_has_its_name() {
        assertEquals(TimerLogic.Why.OFF, TimerLogic.why(TimerSettings(), sit()))
        assertEquals(TimerLogic.Why.KEYBOARD, TimerLogic.why(on, sit().copy(keyboardOpen = true)))
        assertEquals(TimerLogic.Why.FULLSCREEN, TimerLogic.why(on, sit().copy(fullscreen = true)))
        assertEquals(TimerLogic.Why.HIDDEN_FOR_A_WHILE, TimerLogic.why(on, sit().copy(hiddenUntil = now + 1)))
        assertEquals(TimerLogic.Why.NOT_AN_APP, TimerLogic.why(on, sit(pkg = null)))
    }

    @Test fun the_count_shows_where_the_timer_could_whatever_the_timer_settings() {
        assertTrue(TimerLogic.countVisible(sit(), "12/30 Reels"))
        assertFalse(TimerLogic.countVisible(sit(), null))
        assertFalse(TimerLogic.countVisible(sit().copy(keyboardOpen = true), "12 posts"))
        assertFalse(TimerLogic.countVisible(sit().copy(notAnApp = true), "12 posts"))
        assertEquals("0:08:42 · 12/30 Reels", TimerLogic.chipText("0:08:42", "12/30 Reels"))
        assertEquals("12 posts", TimerLogic.chipText(null, "12 posts"))
    }

    @Test fun hides_for_every_reason() {
        assertFalse(TimerLogic.visible(on, sit().copy(keyboardOpen = true)))
        assertFalse(TimerLogic.visible(on, sit().copy(fullscreen = true)))
        assertFalse(TimerLogic.visible(on, sit().copy(locked = true)))
        assertFalse(TimerLogic.visible(on, sit().copy(screenOn = false)))
        assertFalse(TimerLogic.visible(on, sit().copy(notAnApp = true)))
        assertFalse(TimerLogic.visible(on, sit(pkg = null)))
        assertFalse(TimerLogic.visible(on, sit().copy(hiddenUntil = now + 1)))
        assertTrue(TimerLogic.visible(on, sit().copy(hiddenUntil = now - 1)))
        assertFalse(TimerLogic.visible(on.copy(hiddenApps = setOf(video)), sit()))
    }

    @Test fun settings_are_clamped() {
        val c = TimerSettings(opacityPct = 5, textPct = 500, hideMinutes = 0, xDp = -3).clamped()
        assertEquals(30, c.opacityPct); assertEquals(160, c.textPct); assertEquals(1, c.hideMinutes); assertEquals(0, c.xDp)
    }

    // Build 48: the timer showed in "Show it now" and nowhere else.
    @Test fun bars_never_seen_is_not_fullscreen() {
        // A phone that gives the overlay no bar insets: both read hidden, always.
        assertFalse(TimerLogic.fullscreen(statusBar = false, navBar = false, barsSeen = false))
        assertTrue(TimerLogic.fullscreen(statusBar = false, navBar = false, barsSeen = true))
        assertFalse(TimerLogic.fullscreen(statusBar = true, navBar = false, barsSeen = true))
    }

    @Test fun own_overlay_event_is_not_gatekeeper_in_front() {
        val own = "com.igobyharshy.gatekeeper"
        // The timer's own window appearing over Reddit.
        assertFalse(TimerLogic.ownInFront(own, own, activePkg = "com.reddit.frontpage"))
        assertFalse(TimerLogic.ownInFront(own, own, activePkg = null))
        // Gatekeeper's app opened.
        assertTrue(TimerLogic.ownInFront(own, own, activePkg = own))
        // Any other app.
        assertTrue(TimerLogic.ownInFront("com.reddit.frontpage", own, activePkg = null))
    }
}
