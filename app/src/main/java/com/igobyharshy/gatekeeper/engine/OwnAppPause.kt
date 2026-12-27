package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.util.Permission

/**
 * The 10-second pause before the screens that could switch Gatekeeper off, the same pause as before
 * changing a profile: Gatekeeper's App info (Uninstall, Force stop, Disable, Permissions), its
 * Accessibility page, its device admin page, and the uninstall dialog.
 *
 * It's the step before Strict Mode: while Strict Mode is locked, SettingsGuard closes these screens
 * outright and this never runs. A screen that grants Gatekeeper something it doesn't have yet (setup)
 * gets no pause. [granted] answers for this phone.
 */
class OwnAppPause(
    private val ownAppName: String,
    private val updating: () -> Boolean = { com.igobyharshy.gatekeeper.update.AppUpdate.installing() },
    private val granted: (Permission) -> Boolean = { true },
) {

    enum class Kind { APP_INFO, UNINSTALL }

    fun check(s: Screen): Kind? {
        if (s.pkg in SettingsGuard.INSTALLERS && s.containsText(ownAppName)) return if (SettingsGuard.isOwnUpdate(s, updating)) null else Kind.UNINSTALL
        if (s.pkg !in SettingsGuard.SETTINGS) return null
        // App info: the app's name in the page's header.
        if (AppInfoPage.isFor(s, ownAppName)) return Kind.APP_INFO
        // Its page in Accessibility ("Use Gatekeeper") is titled with the app's name.
        if (s.title() == ownAppName.lowercase() && granted(Permission.ACCESSIBILITY)) return Kind.APP_INFO
        // Its device admin page, once it is an admin (before that, the page only adds protection).
        if (s.className?.contains("DeviceAdminAdd") == true && s.containsText(ownAppName) && granted(Permission.DEVICE_ADMIN)) return Kind.APP_INFO
        return null
    }

    companion object {
        const val SECONDS = 10
        /** After Continue, the pause stays away while you stay in Settings, for at most this long. */
        const val ALLOW_MS = 10 * 60_000L

        fun line(kind: Kind) = when (kind) {
            Kind.APP_INFO -> "A short pause before you change this. Take a breath."
            Kind.UNINSTALL -> "A short pause before you uninstall it. Take a breath."
        }
    }
}
