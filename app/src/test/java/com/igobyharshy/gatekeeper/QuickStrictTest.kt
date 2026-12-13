package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.block.quickLength
import com.igobyharshy.gatekeeper.model.LockClock
import com.igobyharshy.gatekeeper.model.PendingUnlock
import com.igobyharshy.gatekeeper.model.QuickLock
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Quick Strict: a lock for a set time, on top of Strict Mode, that nothing ends early. */
class QuickStrictTest {
    private var elapsed = 1_000_000L
    private var boot = 7
    private val start = 1_800_000_000_000L
    private val min = 60_000L

    @Before fun clocks() {
        LockClock.elapsed = { elapsed }
        LockClock.boot = { boot }
    }

    @After fun reset() {
        LockClock.elapsed = { android.os.SystemClock.elapsedRealtime() }
        LockClock.boot = { LockClock.bootCount }
    }

    @Test fun notOfferedWhileStrictModeIsLocked() {
        assertTrue(StrictModeManager.quickOffered(StrictMode(enabled = false), start))
        assertFalse(StrictModeManager.quickOffered(StrictMode(enabled = true), start))
        // Unlocked for a while: offered again.
        assertTrue(StrictModeManager.quickOffered(StrictMode(enabled = true, unlockedUntil = start + 5 * min), start))
        // A Quick Strict lock that's running keeps showing its end time.
        assertTrue(StrictModeManager.quickOffered(StrictModeManager.lockedFor(StrictMode(enabled = true), 15, start), start))
    }

    @Test fun locksEvenWhenStrictIsOff() {
        val s = StrictModeManager.lockedFor(StrictMode(enabled = false), 15, start)
        assertTrue(s.quickActive(start))
        assertTrue(s.isLocked(start))
        assertFalse(s.enabled) // Strict Mode itself isn't changed
    }

    @Test fun endsOnTime() {
        val s = StrictModeManager.lockedFor(StrictMode(), 15, start)
        elapsed += 14 * min
        assertTrue(s.isLocked(start + 14 * min))
        elapsed += 2 * min
        assertFalse(s.isLocked(start + 16 * min))
    }

    @Test fun changingTheClockDoesNotEndItEarly() {
        val s = StrictModeManager.lockedFor(StrictMode(), 60, start)
        elapsed += 5 * min
        // The wall clock jumps a day ahead; the same boot still counts real time.
        assertTrue(s.isLocked(start + 24 * 60 * min))
    }

    @Test fun afterARestartTheWallClockCounts() {
        val s = StrictModeManager.lockedFor(StrictMode(), 60, start)
        boot = 8
        elapsed = 5_000L
        assertTrue(s.isLocked(start + 30 * min))
        assertFalse(s.isLocked(start + 61 * min))
    }

    @Test fun unknownBootUsesTheWallClock() {
        boot = -1
        val s = StrictModeManager.lockedFor(StrictMode(), 10, start)
        assertTrue(s.isLocked(start + 9 * min))
        assertFalse(s.isLocked(start + 11 * min))
    }

    @Test fun neverShortensARunningLock() {
        val long = StrictModeManager.lockedFor(StrictMode(), 60, start)
        val again = StrictModeManager.lockedFor(long, 5, start)
        assertEquals(long.quick, again.quick)
        val longer = StrictModeManager.lockedFor(long, 120, start)
        assertEquals(start + 120 * min, longer.quick!!.until)
    }

    @Test fun endsAnUnlockInProgress() {
        val unlocked = StrictMode(enabled = true, unlockedUntil = start + 10 * min, pending = PendingUnlock(UnlockAction.TURN_OFF, start + min))
        assertFalse(unlocked.isLocked(start))
        val s = StrictModeManager.lockedFor(unlocked, 15, start)
        assertNull(s.unlockedUntil)
        assertNull(s.pending)
        assertTrue(s.isLocked(start))
    }

    @Test fun cappedAtADay() {
        val s = StrictModeManager.lockedFor(StrictMode(), 10_000, start)
        assertEquals(start + 24 * 60 * min, s.quick!!.until)
        val t = StrictModeManager.lockedFor(StrictMode(), 0, start)
        assertEquals(start + min, t.quick!!.until)
    }

    @Test fun anEndedLockLeavesStrictAsItWas() {
        val s = StrictMode(enabled = true, quick = QuickLock(start - min, elapsed - min, boot))
        assertFalse(s.quickActive(start))
        assertTrue(s.isLocked(start)) // Strict Mode is still on and locked
        assertNull(StrictModeManager.quickUntil(s, start))
    }

    @Test fun lengths() {
        assertEquals("5 min", quickLength(5))
        assertEquals("1 hour", quickLength(60))
        assertEquals("1 h 30 min", quickLength(90))
        assertEquals("24 hours", quickLength(1440))
    }
}
