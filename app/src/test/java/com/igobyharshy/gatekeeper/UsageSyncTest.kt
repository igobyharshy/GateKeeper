package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.AppSession
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.cloud.UsageSync.KEYGUARD_HIDDEN
import com.igobyharshy.gatekeeper.cloud.UsageSync.KEYGUARD_SHOWN
import com.igobyharshy.gatekeeper.cloud.UsageSync.PAUSED
import com.igobyharshy.gatekeeper.cloud.UsageSync.RESUMED
import com.igobyharshy.gatekeeper.cloud.UsageSync.SCREEN_OFF
import com.igobyharshy.gatekeeper.cloud.UsageSync.SCREEN_ON
import com.igobyharshy.gatekeeper.cloud.UsageSync.STOPPED
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.count.SeenMark
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UsageSyncTest {
    private val yt = "com.google.android.youtube"
    private val wa = "com.whatsapp"
    private val ff = "org.mozilla.firefox"
    private val bw = "com.x8bit.bitwarden"
    private val teams = "com.microsoft.teams"
    private val home = "com.android.launcher3"
    private val perm = "com.android.permissioncontroller"
    private val apps = setOf(yt, wa, ff, bw, teams)

    private fun s(vararg e: Triple<Int, String, Long>, now: Long = 100_000) = UsageSync.sessions(e.toList(), now) { it in apps }

    @Test fun switching_apps_makes_sessions() {
        val r = s(
            Triple(RESUMED, yt, 0L), Triple(PAUSED, yt, 10_000L), Triple(RESUMED, wa, 10_100L),
            Triple(PAUSED, wa, 20_000L), Triple(STOPPED, wa, 20_500L), Triple(RESUMED, home, 20_100L),
        )
        assertEquals(listOf(AppSession(yt, 0, 10_000), AppSession(wa, 10_100, 20_000)), r.done)
        assertNull(r.open) // the home screen isn't counted
    }

    @Test fun same_app_new_screen_continues() {
        val r = s(Triple(RESUMED, yt, 0L), Triple(PAUSED, yt, 5_000L), Triple(RESUMED, yt, 5_300L))
        assertEquals(emptyList<AppSession>(), r.done)
        assertEquals(AppSession(yt, 0, 100_000), r.open)
    }

    @Test fun autofill_popup_counts_toward_the_app_underneath() {
        val r = s(
            Triple(RESUMED, ff, 0L), Triple(PAUSED, ff, 30_000L), Triple(RESUMED, bw, 30_100L),
            Triple(PAUSED, bw, 36_000L), Triple(RESUMED, ff, 36_100L), Triple(PAUSED, ff, 60_000L), Triple(RESUMED, home, 60_100L),
        )
        assertEquals(listOf(AppSession(ff, 0, 60_000)), r.done)
    }

    @Test fun system_dialogs_are_not_apps() {
        val r = s(Triple(RESUMED, perm, 0L), Triple(PAUSED, perm, 4_000L), Triple(RESUMED, home, 4_100L))
        assertEquals(emptyList<AppSession>(), r.done)
    }

    @Test fun nothing_counts_behind_the_lock_screen() {
        val r = s(
            Triple(RESUMED, yt, 0L), Triple(SCREEN_OFF, "android", 7_000L), Triple(KEYGUARD_SHOWN, "android", 7_000L),
            Triple(RESUMED, teams, 20_000L), Triple(PAUSED, teams, 40_000L), // a call screen while locked
            Triple(SCREEN_ON, "android", 50_000L), Triple(KEYGUARD_HIDDEN, "android", 55_000L),
            Triple(RESUMED, wa, 56_000L), Triple(PAUSED, wa, 70_000L), Triple(RESUMED, home, 70_100L),
        )
        assertEquals(listOf(AppSession(yt, 0, 7_000), AppSession(wa, 56_000, 70_000)), r.done)
        assertEquals(7_000L, r.boundary)
    }

    @Test fun flashes_are_dropped() {
        val r = s(Triple(RESUMED, teams, 0L), Triple(PAUSED, teams, 900L), Triple(RESUMED, home, 1_000L))
        assertEquals(emptyList<AppSession>(), r.done)
    }

    @Test fun ids_are_stable() {
        val a = AppSession(yt, 1_000, 2_000)
        assertEquals(UsageSync.idFor("d", a), UsageSync.idFor("d", a.copy(end = 9_000)))
        assertNotEquals(UsageSync.idFor("d", a), UsageSync.idFor("e", a))
    }

    private fun e(type: Int, pkg: String, t: Long, screen: String) = UsageSync.Event(type, pkg, t, screen)

    @Test fun a_new_screen_inside_the_app_never_ends_its_session() {
        // Android stops the old screen after the new one is already in front (Build 52).
        val ig = "com.instagram.android"
        val r = UsageSync.sessionsOf(listOf(
            e(RESUMED, ig, 0L, "LauncherActivity"), e(PAUSED, ig, 300L, "LauncherActivity"),
            e(RESUMED, ig, 350L, "MainActivity"), e(STOPPED, ig, 700L, "LauncherActivity"),
            e(PAUSED, ig, 60_000L, "MainActivity"), e(RESUMED, ig, 60_050L, "ModalActivity"), e(STOPPED, ig, 60_400L, "MainActivity"),
            e(PAUSED, ig, 3_600_000L, "ModalActivity"), e(RESUMED, home, 3_600_100L, "Launcher"),
        ), 4_000_000L) { it == ig }
        assertEquals(listOf(AppSession(ig, 0, 3_600_000)), r.done)
    }

    @Test fun leaving_from_a_second_screen_ends_the_session_there() {
        val r = UsageSync.sessionsOf(listOf(
            e(RESUMED, yt, 0L, "Main"), e(PAUSED, yt, 10_000L, "Main"), e(RESUMED, yt, 10_050L, "Watch"), e(STOPPED, yt, 10_400L, "Main"),
            e(PAUSED, yt, 50_000L, "Watch"), e(RESUMED, wa, 50_100L, "Home"), e(STOPPED, yt, 50_500L, "Watch"),
        ), 100_000L) { it in apps }
        assertEquals(listOf(AppSession(yt, 0, 50_000)), r.done)
        assertEquals(AppSession(wa, 50_100, 100_000), r.open)
    }

    @Test fun reddit_as_seen_on_a_pixel() {
        // Captured order (26 Dec 2026): screens hand over, the old one stops 1–3 s later, MainActivity opens again.
        val rd = "com.reddit.frontpage"
        val r = UsageSync.sessionsOf(listOf(
            e(RESUMED, rd, 0L, "MainActivity"), e(PAUSED, rd, 2_000L, "MainActivity"), e(RESUMED, rd, 2_050L, "IntroductionActivity"), e(STOPPED, rd, 2_400L, "MainActivity"),
            e(PAUSED, rd, 13_000L, "IntroductionActivity"), e(RESUMED, rd, 13_050L, "SessionChangeActivity"), e(STOPPED, rd, 14_000L, "IntroductionActivity"),
            e(PAUSED, rd, 15_000L, "SessionChangeActivity"), e(RESUMED, rd, 15_050L, "MainActivity"), e(STOPPED, rd, 18_000L, "SessionChangeActivity"),
            e(PAUSED, rd, 110_000L, "MainActivity"), e(RESUMED, rd, 110_050L, "FbpActivity"), e(STOPPED, rd, 111_000L, "MainActivity"),
            e(PAUSED, rd, 126_000L, "FbpActivity"), e(RESUMED, rd, 126_050L, "MainActivity"), e(STOPPED, rd, 127_000L, "FbpActivity"),
            e(PAUSED, rd, 240_000L, "MainActivity"), e(STOPPED, rd, 241_000L, "MainActivity"), e(RESUMED, home, 240_100L, "Launcher"),
        ), 300_000L) { it == rd }
        assertEquals(listOf(AppSession(rd, 0, 240_000)), r.done)
    }

    @Test fun an_older_copy_of_the_same_screen_stopping_late_changes_nothing() {
        val r = UsageSync.sessionsOf(listOf(
            e(RESUMED, yt, 0L, "Main"), e(PAUSED, yt, 1_000L, "Main"), e(RESUMED, yt, 1_050L, "Main"), e(STOPPED, yt, 4_000L, "Main"),
        ), 100_000L) { it in apps }
        assertEquals(AppSession(yt, 0, 100_000), r.open)
    }

    // Build 54: Build 53's first upload with Reels and posts failed every time ("ON CONFLICT DO
    // UPDATE command cannot affect row a second time"): two posts counted in one look, with no
    // creator or title on screen, had the same id. Nothing reached the dashboard after that.
    @Test fun two_posts_counted_in_one_look_get_their_own_ids() {
        val ig = "com.instagram.android"
        val marks = listOf(
            SeenMark(ig, 5_000, CountKind.POSTS, "feed", null, null),
            SeenMark(ig, 5_000, CountKind.POSTS, "feed", null, null),
            SeenMark(ig, 5_000, CountKind.POSTS, "feed", null, null),
            SeenMark(ig, 5_000, CountKind.POSTS, "feed", "a_creator", null),
        )
        val ids = UsageSync.seenIds("dev", marks)
        assertEquals(4, ids.toSet().size)
        // The first keeps the id it always had, so rows already sent are replaced, not doubled.
        assertEquals(ids, UsageSync.seenIds("dev", marks))
        assertEquals(ids[0], UsageSync.seenIds("dev", marks.take(1))[0])
    }

    @Test fun one_row_per_id_and_the_longer_stays() {
        fun row(id: String, d: Int) = buildJsonObject { put("id", id); put("duration_s", d) }
        val out = UsageSync.distinctById(listOf(row("a", 10), row("b", 5), row("a", 40), row("a", 20)))
        assertEquals(listOf("a" to 40L, "b" to 5L), out.map { it["id"]!!.jsonPrimitive.content to it["duration_s"]!!.jsonPrimitive.long })
    }
}
