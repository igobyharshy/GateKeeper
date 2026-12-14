package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.util.PermissionNudge
import com.igobyharshy.gatekeeper.util.PermissionNudge.Id
import com.igobyharshy.gatekeeper.util.PermissionNudge.State
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The dashboard's permissions card: which problem it shows, and whether it can be put away. */
class PermissionNudgeTest {
    private val all = State(accessibilityOn = true, serviceRunning = true, overlay = true, usageAccess = true, battery = true)

    @Test fun nothingMissingNoCard() = assertNull(PermissionNudge.pick(all))

    @Test fun accessibilityFirstAndCritical() {
        val n = PermissionNudge.pick(all.copy(accessibilityOn = false, overlay = false, battery = false))!!
        assertEquals(Id.ACCESSIBILITY, n.id)
        assertTrue(n.critical)
        assertEquals(2, n.more) // overlay, battery
        assertTrue(n.breaks.contains("nothing is blocked"))
    }

    @Test fun stoppedServiceWhenOnButNotRunning() {
        val n = PermissionNudge.pick(all.copy(serviceRunning = false))!!
        assertEquals(Id.STOPPED, n.id)
        assertTrue(n.critical)
        assertEquals(0, n.more)
    }

    @Test fun notRunningDoesNotCountWhenItIsOff() {
        // Off in Settings: that's the problem, not "stopped" as well.
        assertEquals(listOf(Id.ACCESSIBILITY), PermissionNudge.missing(all.copy(accessibilityOn = false, serviceRunning = false)))
    }

    @Test fun overlayIsCritical() {
        val n = PermissionNudge.pick(all.copy(overlay = false, usageAccess = false))!!
        assertEquals(Id.OVERLAY, n.id)
        assertTrue(n.critical)
        assertEquals(1, n.more)
    }

    @Test fun usageAndBatteryCanBePutAway() {
        val u = PermissionNudge.pick(all.copy(usageAccess = false, battery = false))!!
        assertEquals(Id.USAGE, u.id)
        assertFalse(u.critical)
        assertEquals(1, u.more)
        val b = PermissionNudge.pick(all.copy(battery = false))!!
        assertEquals(Id.BATTERY, b.id)
        assertFalse(b.critical)
    }

    @Test fun restrictedSettingsHelpOnlyWithAccessibility() {
        assertNotNull(PermissionNudge.pick(all.copy(accessibilityOn = false, restricted = true))!!.restrictedHelp)
        assertNull(PermissionNudge.pick(all.copy(accessibilityOn = false))!!.restrictedHelp)
        assertNull(PermissionNudge.pick(all.copy(overlay = false, restricted = true))!!.restrictedHelp)
    }

    @Test fun orderIsFixed() {
        val none = State(accessibilityOn = false, serviceRunning = false, overlay = false, usageAccess = false, battery = false)
        assertEquals(listOf(Id.ACCESSIBILITY, Id.OVERLAY, Id.USAGE, Id.BATTERY), PermissionNudge.missing(none))
        assertEquals(3, PermissionNudge.pick(none)!!.more)
    }
}
