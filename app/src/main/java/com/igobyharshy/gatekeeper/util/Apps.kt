package com.igobyharshy.gatekeeper.util

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.drawable.Drawable
import android.provider.Settings
import android.telecom.TelecomManager
import java.util.concurrent.ConcurrentHashMap

data class InstalledApp(val pkg: String, val label: String, val category: AppCategory = AppCategory.OTHER)

enum class AppCategory(val label: String) { GAMES("Games"), SOCIAL("Social"), VIDEO("Video"), NEWS("News"), OTHER("Other") }

/** Package helpers shared by the service and the UI. */
object Apps {

    private val labels = ConcurrentHashMap<String, String>()

    fun label(context: Context, pkg: String): String = labels.getOrPut(pkg) {
        val pm = context.packageManager
        runCatching { pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString() }.getOrElse { pretty(pkg) }
    }

    /** "com.supercell.clashroyale" → "Clashroyale", for apps that aren't installed: never show a package name. */
    fun pretty(pkg: String): String {
        val skip = setOf("com", "org", "net", "android", "app", "apps", "mobile", "free", "lite", "pro", "main")
        val part = pkg.split('.').lastOrNull { it.lowercase() !in skip && it.isNotBlank() } ?: pkg
        return part.replaceFirstChar { it.uppercase() }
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
            .map { InstalledApp(it, label(context, it), category(context, it)) }
            .sortedBy { it.label.lowercase() }
    }

    fun category(context: Context, pkg: String): AppCategory {
        val info = runCatching { context.packageManager.getApplicationInfo(pkg, 0) }.getOrNull() ?: return AppCategory.OTHER
        return when (info.category) {
            ApplicationInfo.CATEGORY_GAME -> AppCategory.GAMES
            ApplicationInfo.CATEGORY_SOCIAL -> AppCategory.SOCIAL
            ApplicationInfo.CATEGORY_VIDEO -> AppCategory.VIDEO
            ApplicationInfo.CATEGORY_NEWS -> AppCategory.NEWS
            else -> AppCategory.OTHER
        }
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
