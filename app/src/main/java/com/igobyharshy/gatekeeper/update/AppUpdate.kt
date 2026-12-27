package com.igobyharshy.gatekeeper.update

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.provider.Settings
import android.net.Uri
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

/**
 * Updates from inside the app: Gatekeeper reads a small version file from the public updates
 * repository, and when a newer build is there it offers it (web/src/update.tsx). Update downloads
 * the APK, checks it, and hands it to Android's installer. Every build is signed with the same key
 * (Build 37), so it installs over this one and keeps everything.
 *
 * Android asks "Update this app?" each time, unless Gatekeeper installed the build you have now and
 * the phone runs Android 12 or later: then it updates without asking.
 */
object AppUpdate {
    /** Only the installers and this file are public; the source stays private. */
    const val BASE = "https://github.com/igobyharshy/gatekeeper-updates/releases/download/android/"
    private const val FEED = BASE + "android.json"
    /** On opening the app, look again at most this often. */
    private const val EVERY_MS = 3 * 60 * 60_000L
    /** After Update, the installer's own "Update Gatekeeper?" screen isn't the uninstall dialog (engine/OwnAppPause.kt). */
    private const val INSTALL_WINDOW_MS = 3 * 60_000L

    enum class State(val key: String) {
        IDLE("idle"), CHECKING("checking"), DOWNLOADING("downloading"), INSTALLING("installing"), FAILED("failed")
    }

    data class Latest(val versionCode: Long, val versionName: String, val apk: String, val size: Long, val sha256: String)

    @Volatile var state = State.IDLE; private set
    @Volatile var latest: Latest? = null; private set
    @Volatile var progress = 0f; private set
    @Volatile private var doneBytes = 0L
    @Volatile private var totalBytes = 0L
    @Volatile private var cancelled = false
    @Volatile var error: String? = null; private set
    @Volatile private var checkedAt = 0L
    @Volatile var installStartedAt = 0L; private set
    /** Update was tapped before Gatekeeper could install apps: carry on once that's allowed. */
    @Volatile private var afterAllow = false

    /** Told on every change (the dashboard re-reads [toJson]). Any thread. */
    @Volatile var onChange: (() -> Unit)? = null

    private fun set(s: State, err: String? = null) {
        state = s; error = err
        onChange?.invoke()
    }

    fun current(context: Context): Long = runCatching {
        val p = context.packageManager.getPackageInfo(context.packageName, 0)
        if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else @Suppress("DEPRECATION") p.versionCode.toLong()
    }.getOrDefault(0L)

    fun available(context: Context): Latest? = latest?.takeIf { it.versionCode > current(context) }

    /** Back in the app (MainActivity.onResume): after allowing installs, the update goes on by itself. */
    fun resume(context: Context) {
        if (afterAllow && (Build.VERSION.SDK_INT < 26 || context.packageManager.canRequestPackageInstalls())) install(context)
        else check(context)
    }

    /** The installer screen right after Update is the update, not someone uninstalling Gatekeeper. */
    fun installing(now: Long = System.currentTimeMillis()) = installStartedAt > 0 && now - installStartedAt in 0..INSTALL_WINDOW_MS

    /** Looks for a newer build. [force]: now, even if it looked a moment ago (Settings › Version). */
    fun check(context: Context, force: Boolean = false) {
        if (state == State.CHECKING || state == State.DOWNLOADING || state == State.INSTALLING) return
        if (!force && System.currentTimeMillis() - checkedAt < EVERY_MS) return
        set(State.CHECKING)
        thread(name = "gk-update-check") {
            val found = runCatching { parse(get(FEED)) }
            checkedAt = System.currentTimeMillis()
            found.onSuccess { latest = it; set(State.IDLE) }
                .onFailure { set(if (force) State.FAILED else State.IDLE, if (force) "Couldn’t check for updates. Check your connection." else null) }
        }
    }

    fun parse(json: String): Latest {
        val o = JSONObject(json)
        return Latest(
            versionCode = o.getLong("versionCode"),
            versionName = o.optString("versionName").ifBlank { "Build ${o.getLong("versionCode")}" },
            apk = o.getString("apk"),
            size = o.optLong("size", 0),
            sha256 = o.getString("sha256").lowercase(),
        )
    }

    /** Update: download, check, install. */
    fun install(context: Context) {
        val app = context.applicationContext
        val next = available(app) ?: return
        if (state == State.DOWNLOADING || state == State.INSTALLING) return
        // Android 8+: Gatekeeper may install apps only once you allow it (once, in Settings).
        if (Build.VERSION.SDK_INT >= 26 && !app.packageManager.canRequestPackageInstalls()) {
            afterAllow = true
            runCatching {
                app.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            return
        }
        afterAllow = false
        progress = 0f; doneBytes = 0; totalBytes = next.size; cancelled = false
        set(State.DOWNLOADING)
        thread(name = "gk-update-install") {
            val file = File(app.cacheDir, "update.apk")
            try {
                download(BASE + next.apk, file, next.size)
                if (sha256(file) != next.sha256) throw IllegalStateException("checksum")
                if (cancelled) throw CancelledException()
                set(State.INSTALLING)
                installStartedAt = System.currentTimeMillis()
                // After the update Android closes Gatekeeper; this brings it back (UpdatedReceiver).
                app.getSharedPreferences("update", Context.MODE_PRIVATE).edit().putLong("startedAt", installStartedAt).apply()
                session(app, file)
            } catch (e: CancelledException) {
                file.delete()
                set(State.IDLE)
            } catch (e: Exception) {
                file.delete()
                installStartedAt = 0
                set(State.FAILED, when {
                    e.message == "checksum" -> "The download didn’t check out. Try again."
                    state == State.INSTALLING -> "Android couldn’t start the update. Try again."
                    else -> "Download stopped. Check your connection."
                })
            }
        }
    }

    /** Cancel, while it downloads. */
    fun cancel() {
        if (state == State.DOWNLOADING) cancelled = true
    }

    private class CancelledException : Exception()

    private fun session(app: Context, file: File) {
        val installer = app.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(app.packageName)
            setSize(file.length())
            if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            s.openWrite("gatekeeper.apk", 0, file.length()).use { out ->
                file.inputStream().use { it.copyTo(out) }
                s.fsync(out)
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val pi = PendingIntent.getBroadcast(app, id, Intent(app, InstallResultReceiver::class.java), flags)
            s.commit(pi.intentSender)
        }
    }

    /** Android's answer: ask you first (most updates), or it failed. A success restarts the app. */
    internal fun result(context: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                installStartedAt = System.currentTimeMillis()
                runCatching { context.startActivity(confirm!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                    .onFailure { set(State.FAILED, "Android didn’t open the installer. Try again.") }
            }
            PackageInstaller.STATUS_SUCCESS -> { File(context.cacheDir, "update.apk").delete(); set(State.IDLE) }
            // Cancel in Android's window: the offer stays, so Update is one tap away.
            PackageInstaller.STATUS_FAILURE_ABORTED -> { installStartedAt = 0; set(State.IDLE) }
            PackageInstaller.STATUS_FAILURE_STORAGE -> { installStartedAt = 0; set(State.FAILED, "Not enough space on this phone. Free some up and try again.") }
            else -> { installStartedAt = 0; set(State.FAILED, "Android couldn’t install the update. Try again.") }
        }
    }

    /** For the dashboard (GatekeeperAndroid.update()). */
    fun toJson(context: Context): String = JSONObject().apply {
        put("state", state.key)
        put("current", current(context))
        available(context)?.let { put("latest", JSONObject().put("build", it.versionCode).put("name", it.versionName).put("size", it.size)) }
        if (state == State.DOWNLOADING) { put("progress", progress.toDouble()); put("done", doneBytes); put("total", totalBytes) }
        // Update would first open Android's "Install unknown apps" for Gatekeeper (once).
        if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) put("needsPermission", true)
        put("restarts", true)
        error?.let { put("error", it) }
    }.toString()

    private fun get(url: String): String {
        val c = open(url)
        try {
            if (c.responseCode != 200) throw IllegalStateException("HTTP ${c.responseCode}")
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally { c.disconnect() }
    }

    private fun download(url: String, to: File, expected: Long) {
        val c = open(url)
        try {
            if (c.responseCode != 200) throw IllegalStateException("HTTP ${c.responseCode}")
            val total = c.contentLengthLong.takeIf { it > 0 } ?: expected
            totalBytes = total
            var done = 0L
            var told = 0f
            c.inputStream.use { input ->
                to.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        if (cancelled) throw CancelledException()
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        done += n
                        doneBytes = done
                        if (total > 0) {
                            progress = (done.toFloat() / total).coerceIn(0f, 1f)
                            if (progress - told >= 0.02f) { told = progress; onChange?.invoke() }
                        }
                    }
                }
            }
        } finally { c.disconnect() }
    }

    /** GitHub sends downloads on to its file servers; this follows that. */
    private fun open(url: String): HttpURLConnection {
        var u = URL(url)
        repeat(5) {
            val c = (u.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 30_000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "Gatekeeper-Android")
            }
            val code = c.responseCode
            if (code in 300..399) {
                val loc = c.getHeaderField("Location") ?: return c
                c.disconnect()
                u = URL(u, loc)
            } else return c
        }
        throw IllegalStateException("Too many redirects")
    }

    private fun sha256(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { i -> val b = ByteArray(64 * 1024); while (true) { val n = i.read(b); if (n < 0) break; md.update(b, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }
}

class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = AppUpdate.result(context, intent)
}

/**
 * Android closes Gatekeeper to update it. When the update was started from inside the app a moment
 * ago, open it again, where the dashboard says "Updated to Build N". (Gatekeeper may open itself
 * from the background because it can draw over other apps; without that it simply stays closed.)
 */
class UpdatedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val prefs = context.getSharedPreferences("update", Context.MODE_PRIVATE)
        val started = prefs.getLong("startedAt", 0)
        prefs.edit().remove("startedAt").apply()
        if (started <= 0 || System.currentTimeMillis() - started > 15 * 60_000L) return
        runCatching {
            context.startActivity(Intent(context, com.igobyharshy.gatekeeper.MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
