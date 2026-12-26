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
import com.igobyharshy.gatekeeper.service.GatekeeperNotificationListener

enum class Permission {
    ACCESSIBILITY, OVERLAY, BATTERY, USAGE_ACCESS, NOTIFICATION_ACCESS,

    /** Asked for in context, not on the setup checklist. */
    NOTIFICATIONS, LOCATION, DEVICE_ADMIN,
}

object Permissions {

    val required = listOf(Permission.ACCESSIBILITY, Permission.OVERLAY)
    val recommended = listOf(Permission.USAGE_ACCESS, Permission.BATTERY)
    val optional = listOf(Permission.NOTIFICATION_ACCESS)
    val checklist = required + recommended + optional

    fun granted(context: Context, p: Permission): Boolean = when (p) {
        Permission.ACCESSIBILITY -> accessibilityOn(context)
        Permission.OVERLAY -> Settings.canDrawOverlays(context)
        Permission.BATTERY -> (context.getSystemService(Context.POWER_SERVICE) as PowerManager)
            .isIgnoringBatteryOptimizations(context.packageName)
        Permission.USAGE_ACCESS -> usageAccess(context)
        Permission.NOTIFICATION_ACCESS -> notificationAccess(context)
        Permission.NOTIFICATIONS -> Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        Permission.LOCATION -> context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        Permission.DEVICE_ADMIN -> (context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager)
            .isAdminActive(adminComponent(context))
    }

    fun allRequired(context: Context) = required.all { granted(context, it) }

    fun title(p: Permission) = when (p) {
        Permission.ACCESSIBILITY -> "Accessibility"
        Permission.OVERLAY -> "Display over other apps"
        Permission.BATTERY -> "Run in the background"
        Permission.USAGE_ACCESS -> "Usage access"
        Permission.NOTIFICATION_ACCESS -> "Notification access"
        Permission.NOTIFICATIONS -> "Notifications"
        Permission.LOCATION -> "Location"
        Permission.DEVICE_ADMIN -> "Device admin"
    }

    fun subtitle(p: Permission) = when (p) {
        Permission.ACCESSIBILITY -> "Sees which app is open, to track and block it"
        Permission.OVERLAY -> "Shows the block screen over blocked apps"
        Permission.BATTERY -> "Stops Android from closing Gatekeeper"
        Permission.USAGE_ACCESS -> "Screen time reports and usage limits"
        Permission.NOTIFICATION_ACCESS -> "Mutes notifications from blocked apps"
        Permission.NOTIFICATIONS -> "Warns before a limit"
        Permission.LOCATION -> "Reads the Wi‑Fi name"
        Permission.DEVICE_ADMIN -> "Prevents uninstall"
    }

    /** Screen that grants it. Notifications and location are runtime requests instead. */
    fun settingsIntent(context: Context, p: Permission): Intent? = when (p) {
        Permission.ACCESSIBILITY -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        Permission.OVERLAY -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
        Permission.BATTERY -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
        Permission.USAGE_ACCESS -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        Permission.NOTIFICATION_ACCESS -> Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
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

    /** Sideloaded apps on Android 13+ must "Allow restricted settings" here before Accessibility. */
    fun appInfoIntent(context: Context) =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))

    /** True when Android may grey out Accessibility for this install (not from the Play Store). */
    fun mayBeRestricted(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < 33) return false
        val installer = runCatching {
            context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName
        }.getOrNull()
        return installer != "com.android.vending"
    }

    fun adminComponent(context: Context) = ComponentName(context, GatekeeperDeviceAdmin::class.java)

    private fun accessibilityOn(context: Context): Boolean {
        val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        val me = ComponentName(context, GatekeeperAccessibilityService::class.java)
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    private fun notificationAccess(context: Context): Boolean {
        val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
        val me = ComponentName(context, GatekeeperNotificationListener::class.java)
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
