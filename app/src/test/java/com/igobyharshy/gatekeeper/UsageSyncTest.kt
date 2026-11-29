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
}
