package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.engine.OwnAppPause
import com.igobyharshy.gatekeeper.engine.OwnAppPause.Kind
import com.igobyharshy.gatekeeper.engine.Screen
import com.igobyharshy.gatekeeper.util.Permission
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The pause before Gatekeeper's own App info, Accessibility page, device admin page and uninstall dialog. */
class OwnAppPauseTest {
    private class S(
        override val pkg: String,
        private val header: String? = null,
        private val title: String? = null,
        private val visible: List<String> = emptyList(),
        override val className: String? = null,
    ) : Screen {
        override val eventTexts: List<String> = emptyList()
        override val windowChange = true
        override fun url(): String? = null
        override fun title() = title?.lowercase()
        override fun containsText(phrase: String) = visible.any { phrase.lowercase() in it.lowercase() }
        override fun hasViewId(fullId: String) = false
        override fun isTabSelected(label: String) = false
        override fun entityHeader() = header
    }

    private val pause = OwnAppPause("Gatekeeper")
    private val settings = "com.android.settings"

    @Test fun ownAppInfo() = assertEquals(Kind.APP_INFO, pause.check(S(settings, header = "Gatekeeper")))
    @Test fun anotherAppsInfo() = assertNull(pause.check(S(settings, header = "YouTube")))
    @Test fun uninstallDialog() =
        assertEquals(Kind.UNINSTALL, pause.check(S("com.google.android.packageinstaller", visible = listOf("Do you want to uninstall Gatekeeper?"))))
    @Test fun uninstallingSomethingElse() =
        assertNull(pause.check(S("com.google.android.packageinstaller", visible = listOf("Do you want to uninstall YouTube?"))))
    @Test fun ownAccessibilityPage() = assertEquals(Kind.APP_INFO, pause.check(S(settings, title = "Gatekeeper")))
    @Test fun otherSettings() = assertNull(pause.check(S(settings, title = "Network & internet")))
    @Test fun notSettings() = assertNull(pause.check(S("com.google.android.youtube", header = "Gatekeeper")))

    @Test fun setupScreensGetNoPause() {
        val setup = OwnAppPause("Gatekeeper") { it != Permission.ACCESSIBILITY && it != Permission.DEVICE_ADMIN }
        assertNull(setup.check(S(settings, title = "Gatekeeper")))
        assertNull(setup.check(S(settings, className = "com.android.settings.DeviceAdminAdd", visible = listOf("Gatekeeper"))))
        val admin = OwnAppPause("Gatekeeper")
        assertEquals(Kind.APP_INFO, admin.check(S(settings, className = "com.android.settings.DeviceAdminAdd", visible = listOf("Gatekeeper"))))
    }
}
