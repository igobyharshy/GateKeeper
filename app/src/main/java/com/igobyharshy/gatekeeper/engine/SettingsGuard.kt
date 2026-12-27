package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.SettingsProtection
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.util.Permission

/**
 * While Strict Mode is locked, closes only the Settings screens that could turn Gatekeeper off
 * ("sniper" mode), or all of Settings if the user chose that.
 *
 * A screen that grants Gatekeeper something it doesn't have yet (device admin, display over apps,
 * usage access, no battery limits) stays open: granting only adds protection, and Strict Mode asks
 * for device admin right after it turns on. Once granted, the same screen is closed again, since
 * from then on it could only take the permission away. [granted] answers for this phone.
 */
class SettingsGuard(
    private val ownAppName: String,
    /** Just tapped Update in Gatekeeper (update/AppUpdate.kt): the installer is updating it, not removing it. */
    private val updating: () -> Boolean = { com.igobyharshy.gatekeeper.update.AppUpdate.installing() },
    private val granted: (Permission) -> Boolean = { true },
) {

    fun check(s: Screen, strict: StrictMode): Decision? {
        if (!strict.isLocked()) return null

        if (s.pkg in INSTALLERS && strict.preventUninstall && s.containsText(ownAppName) && !isOwnUpdate(s, updating)) {
            return block("Uninstall", "Package installer")
        }
        if (s.pkg !in SETTINGS) return null

        val title = s.title().orEmpty()
        grantScreen(s, title)?.let { if (!granted(it)) return null }

        if (strict.settingsProtection == SettingsProtection.ALL_SETTINGS) return block("Settings", "Settings")

        // Gatekeeper's own App info page (Force stop, Uninstall, Permissions).
        if (strict.blockOwnAppInfo && AppInfoPage.isFor(s, ownAppName)) {
            return block("App info", "Settings")
        }
        if (strict.settingsProtection == SettingsProtection.OFF) return null

        val bypass = when {
            BYPASS_TITLES_ALWAYS.any { it in title } -> true
            // Lists that include Gatekeeper and can switch it off.
            BYPASS_TITLES_IF_LISTED.any { it in title } && s.containsText(ownAppName) -> true
            s.className?.let { c -> BYPASS_CLASSES.any { it in c } } == true -> true
            else -> false
        }
        return if (bypass) block(s.title()?.replaceFirstChar { it.uppercase() } ?: "Protected screen", "Settings") else null
    }

    /** The permission this screen grants or takes away, when it's one of Gatekeeper's. */
    private fun grantScreen(s: Screen, title: String): Permission? = when {
        "device admin" in title || s.className?.let { c -> BYPASS_CLASSES.any { it in c } } == true -> Permission.DEVICE_ADMIN
        ("display over other apps" in title || "appear on top" in title) -> Permission.OVERLAY
        "usage access" in title -> Permission.USAGE_ACCESS
        "battery optimization" in title -> Permission.BATTERY
        else -> null
    }

    private fun block(matched: String, where: String) = Decision.Block(
        profileId = PROFILE_ID,
        label = matched,
        reason = BlockReason("Strict Mode", matched, where, BlockReason.Kind.PROTECTED_SETTING),
        action = Decision.Action.BACK,
    )

    companion object {
        const val PROFILE_ID = "strict"
        val SETTINGS = setOf("com.android.settings", "com.samsung.android.settings", "com.miui.securitycenter", "com.coloros.safecenter")
        val INSTALLERS = setOf("com.google.android.packageinstaller", "com.android.packageinstaller")

        /** Android's "Update Gatekeeper?" right after you tapped Update: never the uninstall dialog. */
        fun isOwnUpdate(s: Screen, updating: () -> Boolean) = updating() && !s.containsText("uninstall")

        private val BYPASS_TITLES_ALWAYS = listOf("device admin", "date & time", "date and time", "reset options")
        private val BYPASS_TITLES_IF_LISTED = listOf(
            "accessibility", "installed apps", "downloaded apps", "installed services", "usage access",
            "display over other apps", "appear on top", "special app access", "battery optimization",
        )
        private val BYPASS_CLASSES = listOf("DeviceAdminSettingsActivity", "DeviceAdminAdd")
    }
}
