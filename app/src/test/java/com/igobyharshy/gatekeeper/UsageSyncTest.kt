package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.AppSession
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.cloud.UsageSync.KEYGUARD_SHOWN
import com.igobyharshy.gatekeeper.cloud.UsageSync.PAUSED
import com.igobyharshy.gatekeeper.cloud.UsageSync.RESUMED
import com.igobyharshy.gatekeeper.cloud.UsageSync.SCREEN_OFF
import com.igobyharshy.gatekeeper.cloud.UsageSync.STOPPED
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UsageSyncTest {
    private val yt = "com.google.android.youtube"
    private val wa = "com.whatsapp"
    private val home = "com.android.launcher3"

    private fun s(vararg e: Triple<Int, String, Long>, now: Long = 100_000) = UsageSync.sessions(e.toList(), now, setOf(home))

    @Test fun switching_apps_makes_sessions() {
        val (done, open) = s(
            Triple(RESUMED, yt, 0L), Triple(PAUSED, yt, 10_000L), Triple(RESUMED, wa, 10_100L),
            Triple(PAUSED, wa, 20_000L), Triple(STOPPED, wa, 20_500L), Triple(RESUMED, home, 20_100L),
        )
        assertEquals(listOf(AppSession(yt, 0, 10_000), AppSession(wa, 10_100, 20_000)), done)
        assertNull(open) // home screen isn't counted
    }

    @Test fun same_app_new_screen_continues() {
        val (done, open) = s(Triple(RESUMED, yt, 0L), Triple(PAUSED, yt, 5_000L), Triple(RESUMED, yt, 5_300L))
        assertEquals(emptyList<AppSession>(), done)
        assertEquals(AppSession(yt, 0, 100_000), open)
    }

    @Test fun screen_off_and_lock_end_it() {
        val (a, _) = s(Triple(RESUMED, yt, 0L), Triple(SCREEN_OFF, "android", 7_000L))
        assertEquals(listOf(AppSession(yt, 0, 7_000)), a)
        val (b, _) = s(Triple(RESUMED, wa, 0L), Triple(PAUSED, wa, 3_000L), Triple(KEYGUARD_SHOWN, "android", 9_000L))
        assertEquals(listOf(AppSession(wa, 0, 3_000)), b)
    }

    @Test fun ids_are_stable() {
        val a = AppSession(yt, 1_000, 2_000)
        assertEquals(UsageSync.idFor("d", a), UsageSync.idFor("d", a.copy(end = 9_000)))
        assertNotEquals(UsageSync.idFor("d", a), UsageSync.idFor("e", a))
    }
}
