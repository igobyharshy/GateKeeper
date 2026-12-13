package com.igobyharshy.gatekeeper.engine

/**
 * Is this Settings screen an app's App info page (Open, Uninstall, Force stop)?
 *
 * Older Settings name the app in a header view with a fixed id. Newer Android draws App info with
 * Settings' newer page framework, where that id is gone: there the app's name stands alone near the
 * top, above the Uninstall and Force stop buttons.
 */
object AppInfoPage {
    private val BUTTONS = listOf("force stop", "uninstall")

    fun isFor(s: Screen, appName: String): Boolean {
        if (s.entityHeader()?.equals(appName, ignoreCase = true) == true) return true
        val name = appName.trim().lowercase()
        if (name.isEmpty()) return false
        val labels = s.labels()
        val named = labels.any { it.text == name && it.top < TOP_PART }
        return named && labels.any { l -> BUTTONS.any { b -> l.text == b } }
    }

    /** The app's name sits in the top part of the page (0 = top, 1 = bottom). */
    private const val TOP_PART = 0.5f
}
