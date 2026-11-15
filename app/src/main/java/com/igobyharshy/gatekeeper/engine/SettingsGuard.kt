package com.igobyharshy.gatekeeper.engine

import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.model.SettingsProtection
import com.igobyharshy.gatekeeper.model.StrictMode

/**
 * While Strict Mode is locked, closes only the Settings screens that could turn Gatekeeper off
 * ("sniper" mode), or all of Settings if the user chose that.
 */
class SettingsGuard(private val ownAppName: String) {

    fun check(s: ScreenSnapshot, strict: StrictMode): Decision? {
        if (!strict.isLocked()) return null

        if (s.pkg in INSTALLERS && strict.preventUninstall && s.texts.any { ownAppName.lowercase() in it }) {
            return block("Uninstall", "Package installer")
        }
        if (s.pkg !in SETTINGS) return null

        if (strict.settingsProtection == SettingsProtection.ALL_SETTINGS) return block("Settings", "Settings")

        val title = s.pageTitle?.lowercase().orEmpty()
        val mentionsUs = s.texts.any { ownAppName.lowercase() in it }

        // Gatekeeper's own App info page (Force stop, Uninstall, Permissions).
        if (strict.blockOwnAppInfo && s.entityHeader?.equals(ownAppName, ignoreCase = true) == true) {
            return block("App info", "Settings")
        }
        if (strict.settingsProtection == SettingsProtection.OFF) return null

        val bypass = when {
            BYPASS_TITLES_ALWAYS.any { it in title } -> true
            // Lists that include Gatekeeper and can switch it off.
            BYPASS_TITLES_IF_LISTED.any { it in title } && mentionsUs -> true
            s.className?.let { c -> BYPASS_CLASSES.any { it in c } } == true -> true
            else -> false
        }
        return if (bypass) block(s.pageTitle ?: "Protected screen", "Settings") else null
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

        private val BYPASS_TITLES_ALWAYS = listOf("device admin", "date & time", "date and time", "reset options")
        private val BYPASS_TITLES_IF_LISTED = listOf(
            "accessibility", "installed apps", "downloaded apps", "installed services", "usage access",
            "display over other apps", "appear on top", "special app access", "battery optimization",
        )
        private val BYPASS_CLASSES = listOf("DeviceAdminSettingsActivity", "DeviceAdminAdd")
    }
}
