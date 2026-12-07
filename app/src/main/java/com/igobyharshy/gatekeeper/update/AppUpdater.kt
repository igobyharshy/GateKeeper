package com.igobyharshy.gatekeeper.update

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import com.igobyharshy.gatekeeper.cloud.Cloud
import com.igobyharshy.gatekeeper.data.Store
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Build 37: updates the app from inside the app. CI publishes every build to the `latest` release
 * on GitHub; this looks there when the app opens, and when there's a newer build it downloads it
 * and hands it to Android's installer, which asks once ("Update") and replaces this install.
 * Because every build is signed with the same permanent key, nothing is lost: settings,
 * accessibility and the device all stay.
 */
object AppUpdater {
    private const val RELEASE_URL = "https://api.github.com/repos/igobyharshy/GateKeeper/releases/tags/latest"
    private const val CHECK_EVERY_MS = 5 * 60_000L

    /** CI names the APK `Gatekeeper-build-<versionCode>-<commit>.apk`; `Gatekeeper.apk` has no number. */
    private val APK_NAME = Regex("""^Gatekeeper-build-(\d+)-.*\.apk$""")

    data class Update(val build: Int, val url: String)

    sealed interface State {
        data object Idle : State
        data class Available(val update: Update, val installed: Int) : State
        data class NeedsPermission(val update: Update, val installed: Int) : State
        data class Downloading(val update: Update, val percent: Int) : State
        data class Installing(val update: Update) : State
        data class Failed(val update: Update?, val message: String) : State
    }

    val state = MutableStateFlow<State>(State.Idle)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var lastCheck = 0L
    private var dismissedBuild = 0

    @Serializable
    internal data class Release(val assets: List<Asset> = emptyList())

    @Serializable
    internal data class Asset(val name: String, val browser_download_url: String)

    /** The numbered APK in a release's JSON, or null when there isn't one. */
    internal fun parse(body: String): Update? {
        val release = runCatching { Cloud.json.decodeFromString(Release.serializer(), body) }.getOrNull() ?: return null
        return release.assets.firstNotNullOfOrNull { a ->
            APK_NAME.find(a.name)?.groupValues?.get(1)?.toIntOrNull()?.let { Update(it, a.browser_download_url) }
        }
    }

    fun installedBuild(context: Context): Int {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        @Suppress("DEPRECATION")
        return if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
    }

    /** Looks for a newer build, at most every few minutes. Called when the app opens or comes back. */
    fun checkSoon(context: Context) {
        val app = context.applicationContext
        // Back from Android's "install unknown apps" screen: the same update, ready to go.
        (state.value as? State.NeedsPermission)?.let {
            if (app.packageManager.canRequestPackageInstalls()) state.value = State.Available(it.update, it.installed)
        }
        when (state.value) {
            is State.Downloading, is State.Installing -> return
            else -> Unit
        }
        val now = SystemClock.elapsedRealtime()
        if (lastCheck != 0L && now - lastCheck < CHECK_EVERY_MS) return
        lastCheck = now
        scope.launch {
            val latest = fetchLatest() ?: return@launch
            val installed = installedBuild(app)
            val current = state.value
            if (latest.build > installed && latest.build != dismissedBuild) {
                if (current is State.Idle || current is State.Failed) state.value = State.Available(latest, installed)
            } else if (current is State.Available) {
                state.value = State.Idle
            }
        }
    }

    private fun fetchLatest(): Update? = runCatching {
        val c = URL(RELEASE_URL).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 10_000
            c.readTimeout = 15_000
            c.setRequestProperty("Accept", "application/vnd.github+json")
            c.setRequestProperty("User-Agent", "Gatekeeper-Android")
            // CI replaces the release on every build, so it can be briefly missing: no update this time.
            if (c.responseCode != 200) null else parse(c.inputStream.bufferedReader().use { it.readText() })
        } finally {
            c.disconnect()
        }
    }.getOrNull()

    /** "Later": not again until a newer build, or the next time the app starts. */
    fun dismiss() {
        (state.value as? State.Available)?.let { dismissedBuild = it.update.build }
        state.value = State.Idle
    }

    fun openInstallSettings(context: Context) {
        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }

    /** Downloads the update and gives it to Android's installer. */
    fun install(context: Context) {
        val app = context.applicationContext
        val update = when (val s = state.value) {
            is State.Available -> s.update
            is State.NeedsPermission -> s.update
            is State.Failed -> s.update ?: return
            else -> return
        }
        val strict = Store.get(app).current.strict
        if (strict.isLocked() && strict.preventUninstall) {
            state.value = State.Failed(update, "Strict Mode is locked, and it closes Android's installer. Unlock it, then update.")
            return
        }
        if (!app.packageManager.canRequestPackageInstalls()) {
            state.value = State.NeedsPermission(update, installedBuild(app))
            return
        }
        state.value = State.Downloading(update, 0)
        scope.launch {
            try {
                val file = download(app, update) { state.value = State.Downloading(update, it) }
                commit(app, file)
                state.value = State.Installing(update)
            } catch (e: Exception) {
                state.value = State.Failed(update, e.message ?: "The update didn't download.")
            }
        }
    }

    private fun download(context: Context, update: Update, onPercent: (Int) -> Unit): File {
        val dir = File(context.cacheDir, "update").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val file = File(dir, "Gatekeeper-${update.build}.apk")
        val c = URL(update.url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", "Gatekeeper-Android")
            check(c.responseCode == 200) { "The download failed (${c.responseCode})." }
            val total = c.contentLengthLong
            c.inputStream.use { input ->
                file.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    var done = 0L
                    var last = -1
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        done += n
                        if (total > 0) {
                            val p = (done * 100 / total).toInt()
                            if (p != last) { last = p; onPercent(p) }
                        }
                    }
                }
            }
        } finally {
            c.disconnect()
        }
        return file
    }

    private fun commit(context: Context, file: File) {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(context.packageName)
        // After the first update through here, Android may apply the next ones without asking.
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            file.inputStream().use { input ->
                session.openWrite("Gatekeeper.apk", 0, file.length()).use { out ->
                    input.copyTo(out)
                    session.fsync(out)
                }
            }
            val result = PendingIntent.getBroadcast(
                context, id,
                Intent(context, UpdateReceiver::class.java).setPackage(context.packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
            )
            session.commit(result.intentSender)
        }
    }

    /** What Android's installer reported (UpdateReceiver). A good install restarts the app, so success rarely arrives. */
    internal fun onInstallResult(context: Context, status: Int, message: String?) {
        val update = when (val s = state.value) {
            is State.Installing -> s.update
            is State.Downloading -> s.update
            is State.Failed -> s.update
            else -> null
        }
        state.value = when (status) {
            PackageInstaller.STATUS_SUCCESS -> State.Idle
            // They closed Android's window: the update is still there to try again.
            PackageInstaller.STATUS_FAILURE_ABORTED -> update?.let { State.Available(it, installedBuild(context)) } ?: State.Idle
            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ->
                State.Failed(update, "Android won't update over this install because it was signed with a different key. Uninstall Gatekeeper once and install this build; every update after that is one tap.")
            else -> State.Failed(update, message ?: "Android couldn't install the update.")
        }
    }
}
