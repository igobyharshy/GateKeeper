package com.igobyharshy.gatekeeper.util

import android.Manifest
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import com.igobyharshy.gatekeeper.admin.GatekeeperDeviceAdmin
import com.igobyharshy.gatekeeper.service.GatekeeperAccessibilityService

/** One row of the setup checklist. */
enum class Permission { ACCESSIBILITY, USAGE_ACCESS, OVERLAY, NOTIFICATIONS, BATTERY, LOCATION, DEVICE_ADMIN }

object Permissions {

    /** Required before Gatekeeper can block anything. */
    val required = listOf(Permission.ACCESSIBILITY, Permission.USAGE_ACCESS, Permission.OVERLAY)

    /** Asked for when a feature needs them. */
    val optional = listOf(Permission.NOTIFICATIONS, Permission.BATTERY, Permission.DEVICE_ADMIN, Permission.LOCATION)

    fun granted(context: Context, p: Permission): Boolean = when (p) {
        Permission.ACCESSIBILITY -> accessibilityOn(context)
        Permission.USAGE_ACCESS -> usageAccess(context)
        Permission.OVERLAY -> Settings.canDrawOverlays(context)
        Permission.NOTIFICATIONS -> Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        Permission.BATTERY -> (context.getSystemService(Context.POWER_SERVICE) as PowerManager)
            .isIgnoringBatteryOptimizations(context.packageName)
        Permission.LOCATION -> context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        Permission.DEVICE_ADMIN -> (context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager)
            .isAdminActive(adminComponent(context))
    }

    fun allRequired(context: Context) = required.all { granted(context, it) }

    fun title(p: Permission) = when (p) {
        Permission.ACCESSIBILITY -> "Accessibility"
        Permission.USAGE_ACCESS -> "Usage access"
        Permission.OVERLAY -> "Display over other apps"
        Permission.NOTIFICATIONS -> "Notifications"
        Permission.BATTERY -> "Run in background"
        Permission.LOCATION -> "Location"
        Permission.DEVICE_ADMIN -> "Prevent uninstall"
    }

    fun subtitle(p: Permission) = when (p) {
        Permission.ACCESSIBILITY -> "Sees what's on screen to block it"
        Permission.USAGE_ACCESS -> "Counts time for usage limits"
        Permission.OVERLAY -> "Shows the block screen"
        Permission.NOTIFICATIONS -> "Warns before a limit ends"
        Permission.BATTERY -> "Keeps blocking when the phone sleeps"
        Permission.LOCATION -> "Needed to read the Wi‑Fi name"
        Permission.DEVICE_ADMIN -> "Used by Strict Mode"
    }

    /** Intent that opens the right system screen. Notifications and location are runtime requests instead. */
    fun settingsIntent(context: Context, p: Permission): Intent? = when (p) {
        Permission.ACCESSIBILITY -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        Permission.USAGE_ACCESS -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        Permission.OVERLAY -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
        Permission.BATTERY -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
        Permission.DEVICE_ADMIN -> Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent(context))
            .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Stops Gatekeeper from being uninstalled while Strict Mode is on.")
        Permission.NOTIFICATIONS, Permission.LOCATION -> null
    }

    fun runtimePermission(p: Permission): String? = when (p) {
        Permission.NOTIFICATIONS -> if (Build.VERSION.SDK_INT >= 33) Manifest.permission.POST_NOTIFICATIONS else null
        Permission.LOCATION -> Manifest.permission.ACCESS_FINE_LOCATION
        else -> null
    }

    /** App info, where sideloaded installs must "Allow restricted settings" (Android 13+) before Accessibility. */
    fun appInfoIntent(context: Context) =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))

    fun adminComponent(context: Context) = ComponentName(context, GatekeeperDeviceAdmin::class.java)

    private fun accessibilityOn(context: Context): Boolean {
        val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        val me = ComponentName(context, GatekeeperAccessibilityService::class.java)
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    @Suppress("DEPRECATION")
    private fun usageAccess(context: Context): Boolean {
        val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
            ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }
}
