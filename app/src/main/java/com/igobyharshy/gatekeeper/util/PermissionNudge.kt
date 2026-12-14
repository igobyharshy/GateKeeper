package com.igobyharshy.gatekeeper.util

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.AppOpsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import com.igobyharshy.gatekeeper.service.GatekeeperAccessibilityService

/**
 * The dashboard's permissions card (web: activity/PermissionCard.tsx): the one problem that matters
 * most right now, what it breaks in plain words, and how many more there are. Pure, so it's tested
 * (PermissionNudgeTest); [read] fills it from the phone and [open] goes to the exact screen.
 *
 * Order: Accessibility off, then Accessibility on but stopped by Android, then Display over other
 * apps (these three mean blocking doesn't work: the card can't be put away), then Usage access and
 * battery limits (it can be put away for a while).
 */
object PermissionNudge {

    data class State(
        /** Turned on in Settings › Accessibility. */
        val accessibilityOn: Boolean,
        /** The service is actually running (bound by Android and connected). */
        val serviceRunning: Boolean,
        val overlay: Boolean,
        val usageAccess: Boolean,
        val battery: Boolean,
        /** Android 13+ greys out Accessibility for this install until "Allow restricted settings". */
        val restricted: Boolean = false,
    )

    enum class Id(val key: String) { ACCESSIBILITY("accessibility"), STOPPED("stopped"), OVERLAY("overlay"), USAGE("usage"), BATTERY("battery"), APP_INFO("appInfo") }

    data class Nudge(
        val id: Id,
        val title: String,
        /** What doesn't work without it. */
        val breaks: String,
        /** The button: one tap to the screen that fixes it. */
        val action: String,
        /** Blocking doesn't work until it's fixed: no way to put the card away. */
        val critical: Boolean,
        /** Other problems after this one. */
        val more: Int,
        /** Accessibility may be greyed out: how to allow it, and a second button to App info. */
        val restrictedHelp: String? = null,
    )

    fun missing(s: State): List<Id> = buildList {
        if (!s.accessibilityOn) add(Id.ACCESSIBILITY) else if (!s.serviceRunning) add(Id.STOPPED)
        if (!s.overlay) add(Id.OVERLAY)
        if (!s.usageAccess) add(Id.USAGE)
        if (!s.battery) add(Id.BATTERY)
    }

    /** Blocking can't work: what the card can't be put away for. */
    fun critical(id: Id) = id == Id.ACCESSIBILITY || id == Id.STOPPED || id == Id.OVERLAY

    fun pick(s: State): Nudge? {
        val all = missing(s)
        val id = all.firstOrNull() ?: return null
        val more = all.size - 1
        return when (id) {
            Id.ACCESSIBILITY -> Nudge(
                id, "Turn on Accessibility for Gatekeeper",
                "Without it, nothing is blocked and this phone’s screen time isn’t tracked.", "Turn on", true, more,
                if (s.restricted) "Greyed out? Open App info, tap ⋮ at the top, then Allow restricted settings. Then come back." else null,
            )
            Id.STOPPED -> Nudge(
                id, "Android stopped Gatekeeper",
                "Blocking and tracking are off until it runs again. In Accessibility, turn Gatekeeper off and on.", "Open Accessibility", true, more,
            )
            Id.OVERLAY -> Nudge(id, "Allow Display over other apps", "Without it, the block screen can’t cover a blocked app.", "Allow", true, more)
            Id.USAGE -> Nudge(id, "Allow Usage access", "Without it, usage limits and this phone’s screen time can be off.", "Allow", false, more)
            Id.BATTERY -> Nudge(id, "Let Gatekeeper run in the background", "Without it, Android may stop blocking to save battery.", "Allow", false, more)
            Id.APP_INFO -> null
        }
    }

    // On the phone ---------------------------------------------------------------------------------

    /** After the app starts, the service gets a moment to connect before it counts as stopped. */
    private const val GRACE_MS = 8_000L

    fun read(context: Context): State {
        val on = Permissions.granted(context, Permission.ACCESSIBILITY)
        return State(
            accessibilityOn = on,
            serviceRunning = !on || serviceRunning(context),
            overlay = Permissions.granted(context, Permission.OVERLAY),
            usageAccess = Permissions.granted(context, Permission.USAGE_ACCESS),
            battery = Permissions.granted(context, Permission.BATTERY),
            restricted = !on && restricted(context),
        )
    }

    /**
     * Turned on but not running: Android lists running services in AccessibilityManager; a service
     * that crashed or was killed by a battery manager stays "on" in Settings but drops off that
     * list, or never connects in this process.
     */
    private fun serviceRunning(context: Context): Boolean {
        val me = ComponentName(context, GatekeeperAccessibilityService::class.java)
        val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
        val listed = runCatching {
            am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
                .any { ComponentName(it.resolveInfo.serviceInfo.packageName, it.resolveInfo.serviceInfo.name) == me }
        }.getOrDefault(true)
        if (!listed) return false
        return GatekeeperAccessibilityService.connected || SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime() < GRACE_MS
    }

    /** Android 13+: Accessibility is blocked for this install until "Allow restricted settings". */
    private fun restricted(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < 33) return false
        val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = runCatching { ops.unsafeCheckOpNoThrow("android:access_restricted_settings", Process.myUid(), context.packageName) }.getOrNull()
        return when (mode) {
            AppOpsManager.MODE_ALLOWED -> false
            AppOpsManager.MODE_ERRORED, AppOpsManager.MODE_IGNORED -> true
            else -> Permissions.mayBeRestricted(context) // can't tell: say how, in case
        }
    }

    /**
     * Opens the screen that fixes [key]: the most exact one this phone has, then plainer ones
     * (some makers remove or rename screens), and App info last, which every phone has.
     */
    fun open(context: Context, key: String): Boolean {
        val pkg = context.packageName
        val me = ComponentName(context, GatekeeperAccessibilityService::class.java).flattenToString()
        val appInfo = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))
        val candidates: List<Intent> = when (key) {
            Id.ACCESSIBILITY.key, Id.STOPPED.key -> listOf(
                // Gatekeeper's own page in Accessibility (Android 11+, most makers).
                Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS").putExtra(Intent.EXTRA_COMPONENT_NAME, me),
                // The list, scrolled to Gatekeeper and highlighted where the Settings app supports it.
                Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).putExtra(":settings:fragment_args_key", me)
                    .putExtra(":settings:show_fragment_args", Bundle().apply { putString(":settings:fragment_args_key", me) }),
                Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS),
            )
            Id.OVERLAY.key -> listOfNotNull(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$pkg")),
                // Xiaomi / Redmi / POCO keep it in their own permission editor.
                if (Build.MANUFACTURER.equals("xiaomi", true)) Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", pkg) else null,
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
            )
            Id.USAGE.key -> listOf(
                Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:$pkg")),
                Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS),
            )
            Id.BATTERY.key -> listOf(
                Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$pkg")),
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
            )
            else -> emptyList()
        } + appInfo
        // Tried in turn: a screen this phone doesn't have throws, and the next is tried (no
        // resolveActivity: Android 11+ hides other apps' screens from it).
        for (i in candidates) {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (runCatching { context.startActivity(i) }.isSuccess) return true
        }
        return false
    }
}
