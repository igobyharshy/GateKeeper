package com.igobyharshy.gatekeeper.util

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Drawable
import android.provider.Settings
import android.telecom.TelecomManager
import java.util.concurrent.ConcurrentHashMap

data class InstalledApp(val pkg: String, val label: String)

/** Package helpers shared by the service and the UI. */
object Apps {

    private val labels = ConcurrentHashMap<String, String>()

    fun label(context: Context, pkg: String): String = labels.getOrPut(pkg) {
        val pm = context.packageManager
        runCatching { pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
    }

    fun icon(context: Context, pkg: String): Drawable? =
        runCatching { context.packageManager.getApplicationIcon(pkg) }.getOrNull()

    fun isInstalled(context: Context, pkg: String): Boolean =
        runCatching { context.packageManager.getPackageInfo(pkg, 0); true }.getOrDefault(false)

    /** Apps with a launcher icon, sorted by name, excluding Gatekeeper itself. */
    fun launchable(context: Context): List<InstalledApp> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(intent, 0)
            .map { it.activityInfo.packageName }
            .distinct()
            .filter { it != context.packageName }
            .map { InstalledApp(it, label(context, it)) }
            .sortedBy { it.label.lowercase() }
    }

    /** Never blocked: Gatekeeper, the home screen, the keyboard, the phone app and system UI. */
    fun essentials(context: Context): Set<String> {
        val pm = context.packageManager
        val set = mutableSetOf(context.packageName, "com.android.systemui", "android")
        pm.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
            ?.activityInfo?.packageName?.let(set::add)
        Settings.Secure.getString(context.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)
            ?.substringBefore('/')?.let(set::add)
        runCatching {
            (context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage
        }.getOrNull()?.let(set::add)
        return set
    }
}
