package com.igobyharshy.gatekeeper

import com.igobyharshy.gatekeeper.engine.OwnAppPause
import com.igobyharshy.gatekeeper.engine.OwnAppPause.Kind
import com.igobyharshy.gatekeeper.engine.Label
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
        private val labels: List<Label> = emptyList(),
    ) : Screen {
        override val eventTexts: List<String> = emptyList()
        override val windowChange = true
        override fun url(): String? = null
        override fun title() = title?.lowercase()
        override fun containsText(phrase: String) = visible.any { phrase.lowercase() in it.lowercase() }
        override fun hasViewId(fullId: String) = false
        override fun isTabSelected(label: String) = false
        override fun entityHeader() = header
        override fun labels() = labels
    }

    private val pause = OwnAppPause("Gatekeeper")
    private val settings = "com.android.settings"

    @Test fun ownAppInfo() = assertEquals(Kind.APP_INFO, pause.check(S(settings, header = "Gatekeeper")))
    /** Newer Android draws App info without the header view: the name stands alone above Uninstall and Force stop. */
    private fun newAppInfo(name: String) = S(settings, labels = listOf(Label("app info", null, 0.05f), Label(name.lowercase(), null, 0.2f), Label("open", null, 0.3f), Label("uninstall", null, 0.3f), Label("force stop", null, 0.3f)))
    @Test fun ownAppInfoOnNewerAndroid() = assertEquals(Kind.APP_INFO, pause.check(newAppInfo("Gatekeeper")))
    @Test fun anotherAppsInfoOnNewerAndroid() = assertNull(pause.check(newAppInfo("YouTube")))
    @Test fun appListWithGatekeeperInItIsNotAppInfo() =
        assertNull(pause.check(S(settings, labels = listOf(Label("all apps", null, 0.05f), Label("gatekeeper", null, 0.3f), Label("youtube", null, 0.4f)))))
    @Test fun anotherAppsInfo() = assertNull(pause.check(S(settings, header = "YouTube")))
    @Test fun uninstallDialog() =
        assertEquals(Kind.UNINSTALL, pause.check(S("com.google.android.packageinstaller", visible = listOf("Do you want to uninstall Gatekeeper?"))))
    @Test fun uninstallingSomethingElse() =
        assertNull(pause.check(S("com.google.android.packageinstaller", visible = listOf("Do you want to uninstall YouTube?"))))
    /** Right after Update in Gatekeeper, Android's "Update Gatekeeper?" gets no pause; uninstalling still does. */
    @Test fun ownUpdateGetsNoPause() {
        val updating = OwnAppPause("Gatekeeper", updating = { true })
        assertNull(updating.check(S("com.google.android.packageinstaller", visible = listOf("Gatekeeper", "Do you want to update this app?"))))
        assertEquals(Kind.UNINSTALL, updating.check(S("com.google.android.packageinstaller", visible = listOf("Do you want to uninstall Gatekeeper?"))))
        assertEquals(Kind.UNINSTALL, pause.check(S("com.google.android.packageinstaller", visible = listOf("Gatekeeper", "Do you want to update this app?"))))
    }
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
