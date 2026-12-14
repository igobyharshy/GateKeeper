package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.cloud.StrictCommands
import com.igobyharshy.gatekeeper.model.LockClock
import com.igobyharshy.gatekeeper.model.StrictHours
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockMethod
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.LocalDateTime

/** "Only at certain hours" on the phone, and the Strict Mode changes a computer can send (only ever tighter). */
class StrictHoursTest {
    private val min = 60_000L
    private val now = 1_800_000_000_000L

    @Before fun clocks() { LockClock.elapsed = { 1_000_000L }; LockClock.boot = { 3 } }
    @After fun reset() {
        LockClock.elapsed = { android.os.SystemClock.elapsedRealtime() }
        LockClock.boot = { LockClock.bootCount }
    }

    // 2026-12-14 is a Monday.
    private fun at(day: Int, h: Int, m: Int = 0) = LocalDateTime.of(2026, 12, 13 + day, h, m)

    @Test fun daytimeHours() {
        val h = StrictHours(on = true, days = setOf(1, 2, 3, 4, 5), from = 9 * 60, to = 18 * 60)
        assertTrue(h.covers(at(1, 9)))
        assertTrue(h.covers(at(5, 17, 59)))
        assertFalse(h.covers(at(1, 18)))
        assertFalse(h.covers(at(1, 8, 59)))
        assertFalse(h.covers(at(6, 12))) // Saturday
    }

    @Test fun overnightCarriesIntoTheNextDay() {
        val h = StrictHours(on = true, days = setOf(5), from = 22 * 60, to = 7 * 60) // Friday night
        assertTrue(h.covers(at(5, 23)))
        assertTrue(h.covers(at(6, 6))) // early Saturday, from Friday's range
        assertFalse(h.covers(at(6, 23)))
        assertFalse(h.covers(at(4, 23)))
    }

    @Test fun offAndAllDay() {
        assertTrue(StrictHours(on = false).covers(at(6, 3)))
        assertTrue(StrictHours(on = true, days = setOf(1), from = 0, to = 0).covers(at(1, 3)))
    }

    @Test fun commandsTurnOnWithTheComputersChoices() {
        val cmd = json("""{"action":"on","config":{"method":{"type":"cooldown","minutes":30},"schedule":{"on":true,"days":[true,true,true,true,true,false,false],"from":540,"to":1080}}}""")
        val s = StrictCommands.apply(StrictMode(enabled = false), cmd, now)
        assertTrue(s.enabled)
        assertEquals(UnlockMethod.Cooldown(30), s.method)
        assertEquals(StrictHours(true, setOf(1, 2, 3, 4, 5), 540, 1080), s.hours)
    }

    @Test fun commandsNeverLoosen() {
        // Already on and unlocked: "on" only locks it, and keeps its own method and hours.
        val unlocked = StrictMode(enabled = true, method = UnlockMethod.Pin("x"), unlockedUntil = now + 10 * min)
        val on = StrictCommands.apply(unlocked, json("""{"action":"on","config":{"method":{"type":"cooldown","minutes":1}}}"""), now)
        assertTrue(on.enabled)
        assertNull(on.unlockedUntil)
        assertEquals(UnlockMethod.Pin("x"), on.method)
        // Lock now does nothing to a phone that's off.
        assertFalse(StrictCommands.apply(StrictMode(enabled = false), json("""{"action":"lock"}"""), now).enabled)
        // Unknown actions change nothing.
        assertEquals(unlocked, StrictCommands.apply(unlocked, json("""{"action":"off"}"""), now))
        // Quick Strict locks for its length, even when Strict Mode is off.
        val q = StrictCommands.apply(StrictMode(enabled = false), json("""{"action":"quick","minutes":30}"""), now)
        assertTrue(q.isLocked(now))
    }

    private fun json(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject
}
