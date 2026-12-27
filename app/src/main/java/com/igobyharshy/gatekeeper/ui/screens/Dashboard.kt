package com.igobyharshy.gatekeeper.ui.screens

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color as AColor
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.foundation.layout.imePadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.igobyharshy.gatekeeper.cloud.Cloud
import com.igobyharshy.gatekeeper.cloud.CloudSession
import com.igobyharshy.gatekeeper.cloud.CloudStore
import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.ui.components.BigButton
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.GkTopBar
import com.igobyharshy.gatekeeper.ui.components.IconTile
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The web app (dashboard, usage reports, categories, account settings) inside the phone app. One
 * WebView for the whole app: the native tabs and screens tell it which page to show, so it never
 * reloads, and the web app's own navigation is hidden. It's the hosted web app, so it updates
 * without a new APK, and it hands over its sign-in and theme through [Bridge].
 */
class DashboardWeb(context: Context) {
    var offline by mutableStateOf(false)
    var canGoBack by mutableStateOf(false)
    /** Set by the app: handles `GatekeeperAndroid.open(path)`. Called on a WebView thread. */
    @Volatile var opener: ((String) -> Boolean)? = null

    /** A confirm() or alert() from the page, shown as the app's own dialog. */
    var dialog by mutableStateOf<JsDialog?>(null)
    /** Signed in on the web side (the account). */
    var signedIn by mutableStateOf(CloudStore(context).session != null)
    private val app = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var loaded = false
    private var pending: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    val view: WebView = WebView(context).apply {
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(AColor.TRANSPARENT)
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = true
        settings.setSupportMultipleWindows(false)
        // An app, not a web page: no pinch zoom, no double-tap zoom, text at the phone's own size.
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = false
        settings.userAgentString = settings.userAgentString + " GatekeeperAndroid"
        addJavascriptInterface(Bridge(), "GatekeeperAndroid")
        // Without this, the page's confirm() quietly returns false, so "Delete" did nothing on the phone.
        webChromeClient = object : WebChromeClient() {
            override fun onJsConfirm(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
                dialog = JsDialog(message.orEmpty(), confirm = true, result = result)
                return true
            }

            override fun onJsAlert(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
                dialog = JsDialog(message.orEmpty(), confirm = false, result = result)
                return true
            }
        }
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.toString().startsWith(Cloud.WEB_URL)) return false
                runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) offline = true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                applyInsets()
                pending?.let { p -> pending = null; navigate(p) }
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                canGoBack = view.canGoBack()
            }
        }
    }

    /** Shows [path] (e.g. "/reports"). The first call loads the app; later ones switch pages in place. */
    fun go(path: String) {
        if (!loaded || offline) {
            loaded = true
            offline = false
            // Offline: show the last copy if there is one; the phone keeps counting either way.
            view.settings.cacheMode = if (online()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
            view.loadUrl("${Cloud.WEB_URL}$path${if (path.contains('?')) "&" else "?"}embed=android")
            return
        }
        navigate(path)
    }

    private var insets = 0f to 0f

    /** The status and gesture bars' heights, for the page to pad its top bar and navigation by. */
    fun setInsets(top: Float, bottom: Float) {
        insets = top to bottom
        applyInsets()
    }

    private fun applyInsets() {
        val (t, b) = insets
        view.evaluateJavascript("(function(s){s.setProperty('--sat','${t}px');s.setProperty('--sab','${b}px')})(document.documentElement.style)", null)
    }

    /** Loads the app the first time; coming back from a phone screen keeps the page you were on. */
    fun start(path: String) {
        if (!loaded || offline) go(path)
    }

    private fun navigate(path: String) {
        // The web app replaces the page instead of adding history, so Back stays meaningful.
        view.evaluateJavascript("window.gkNavigate ? (window.gkNavigate(${JSONObject.quote(path)}, true), 1) : 0") { r ->
            if (r != "1") pending = path
        }
    }

    fun retry(path: String) {
        loaded = false
        go(path)
    }

    /** Applies a theme chosen in the native Settings to the account (the web app saves it). */
    fun setAppearance(mode: String, accent: String) {
        view.evaluateJavascript("window.gkSetAppearance && window.gkSetAppearance(${JSONObject.quote(JSONObject(mapOf("theme" to mode, "accent" to accent)).toString())})", null)
    }

    private fun online(): Boolean {
        val cm = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /** Syncs this phone's usage and profiles, and tells the page to refresh when something changed. */
    fun sync() {
        scope.launch {
            val sent = UsageSync.sync(app)
            val profiles = ProfileSync.sync(app)
            if ((sent != null && sent > 0) || profiles) refreshPage()
        }
    }

    /** After a profile or Strict Mode change on the phone. */
    fun syncProfiles() {
        scope.launch { if (ProfileSync.sync(app)) refreshPage() }
    }

    /** The page reloads its data (usage, phone profiles, devices). */
    fun refreshPage() {
        view.evaluateJavascript("window.dispatchEvent(new Event('gatekeeper:synced'))", null)
    }

    /** The page re-reads this phone's permissions (back from Settings, or one changed). */
    fun permissionsChanged() {
        view.evaluateJavascript("window.dispatchEvent(new Event('gatekeeper:permissions'))", null)
    }

    // Accessibility turned on or off (here, in Settings, or by Android): the card follows at once.
    private val watcher = object : android.database.ContentObserver(android.os.Handler(android.os.Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) = permissionsChanged()
    }

    init {
        // The update card follows the check and the download as they happen.
        com.igobyharshy.gatekeeper.update.AppUpdate.onChange = {
            view.post { view.evaluateJavascript("window.dispatchEvent(new Event('gatekeeper:update'))", null) }
        }
        runCatching {
            app.contentResolver.registerContentObserver(android.provider.Settings.Secure.getUriFor(android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES), false, watcher)
            app.contentResolver.registerContentObserver(android.provider.Settings.Secure.getUriFor(android.provider.Settings.Secure.ACCESSIBILITY_ENABLED), false, watcher)
        }
    }

    fun destroy() {
        com.igobyharshy.gatekeeper.update.AppUpdate.onChange = null
        runCatching { app.contentResolver.unregisterContentObserver(watcher) }
        view.destroy()
    }

    /** What the web app calls (see web/src/supabase.ts and theme.ts). Runs on a WebView thread. */
    inner class Bridge {
        @JavascriptInterface
        fun setSession(json: String) {
            val store = CloudStore(app)
            val next = runCatching { Cloud.json.decodeFromString(CloudSession.serializer(), json) }.getOrNull()
            val prev = store.session
            if (prev?.user?.id != next?.user?.id) {
                // Signed out or another account: start over for that account.
                store.registered = false
                store.syncFrom = 0
                store.deviceKey = null
                store.reportedSig = null
                store.algo = 0
            }
            store.session = next
            view.post {
                signedIn = next != null
                if (next != null) sync()
            }
        }

        @JavascriptInterface
        fun setTheme(json: String) {
            val o = runCatching { JSONObject(json) }.getOrNull() ?: return
            val mode = o.optString("theme").ifBlank { null }
            val accent = o.optString("accent").ifBlank { null }
            view.post { ThemePrefs.set(app, mode = mode, accent = accent) }
        }

        /**
         * A haptic the page asks for (web/src/ui/haptic.ts): "tick" for a toggle, "confirm" for a
         * firmer yes, "milestone" for the rare day-sealed moment. Uses the view's own haptics, so it
         * follows the phone's touch-feedback setting and needs no permission.
         */
        @JavascriptInterface
        fun haptic(kind: String) {
            val constant = when (kind) {
                "milestone", "confirm" ->
                    if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS
                else -> HapticFeedbackConstants.CLOCK_TICK
            }
            view.post { view.performHapticFeedback(constant) }
        }

        /** The floating timer's settings (this phone only; never synced), for Settings → This phone → Floating timer. */
        @JavascriptInterface
        fun getFloatingTimer(): String =
            com.igobyharshy.gatekeeper.timer.TimerPrefs.toJson(
                com.igobyharshy.gatekeeper.timer.TimerPrefs.load(app),
                com.igobyharshy.gatekeeper.timer.TimerStatus.last,
            ) { com.igobyharshy.gatekeeper.util.Apps.label(app, it) }

        /** "Show it now": the timer shows for a few seconds wherever you are. False when the accessibility service isn't running. */
        @JavascriptInterface
        fun previewFloatingTimer(): Boolean {
            val show = com.igobyharshy.gatekeeper.timer.TimerPrefs.onPreview ?: return false
            view.post { show() }
            return true
        }

        /** This phone's apps you can open, for the floating timer's app list: [{pkg, label}]. */
        @JavascriptInterface
        fun phoneApps(): String = org.json.JSONArray().also { a ->
            runCatching { com.igobyharshy.gatekeeper.util.Apps.launchable(app) }.getOrDefault(emptyList())
                .filter { it.pkg != app.packageName }
                .forEach { a.put(org.json.JSONObject().put("pkg", it.pkg).put("label", it.label)) }
        }.toString()

        /** Today's Reels and posts on this phone, and the counter's settings (Settings → This phone → Reels and posts). */
        @JavascriptInterface
        fun getCounts(): String = com.igobyharshy.gatekeeper.count.Counts.get(app).toJson { com.igobyharshy.gatekeeper.util.Apps.label(app, it) }

        /** Changes the counter's settings: {"counter": "limit" | "always" | "never"}, {"diagnostics": true}. */
        @JavascriptInterface
        fun setCounting(json: String): Boolean = com.igobyharshy.gatekeeper.count.Counts.get(app).set(json)

        /** While you scroll (top of Blocking): this phone's scroll limits, quick blocks and the check (focus/FocusPrefs.kt). */
        @JavascriptInterface
        fun getFocus(): String = com.igobyharshy.gatekeeper.focus.FocusPrefs.toJson(app)

        /** One change to them ({"limit": …}, {"block": …}, {"checkOn": …}…); returns the state after it. */
        @JavascriptInterface
        fun setFocus(json: String): String = com.igobyharshy.gatekeeper.focus.FocusPrefs.apply(app, json)

        /** Changes some of them (a JSON object with only the keys that change); the timer follows at once. */
        @JavascriptInterface
        fun setFloatingTimer(json: String): Boolean {
            val prefs = com.igobyharshy.gatekeeper.timer.TimerPrefs
            val next = prefs.fromJson(json, prefs.load(app)) ?: return false
            prefs.save(app, next)
            return true
        }

        /**
         * The page asks to go somewhere the app shows natively (Blocking, a phone profile, a
         * browser profile's editor). True when the app took it; otherwise the page navigates itself.
         */
        @JavascriptInterface
        fun open(path: String): Boolean = opener?.invoke(path) ?: false

        /** How this phone is doing, for the web's Blocking and Settings › This phone (web/src/phone.ts). */
        @JavascriptInterface
        fun info(): String {
            val cloud = CloudStore(app)
            val st = com.igobyharshy.gatekeeper.data.Store.get(app).current
            // Optional ones (notification access) never make blocking "not fully on" (Build 52).
            val left = com.igobyharshy.gatekeeper.util.Permissions.let { it.required + it.recommended }.count { !com.igobyharshy.gatekeeper.util.Permissions.granted(app, it) }
            val version = runCatching { app.packageManager.getPackageInfo(app.packageName, 0).versionName }.getOrNull() ?: ""
            return JSONObject().apply {
                put("platform", "android")
                put("deviceId", cloud.deviceId)
                put("lastSyncAt", cloud.lastSyncAt)
                put("version", version)
                put("permissionsLeft", left)
                // The dashboard's permissions card (util/PermissionNudge.kt): the one problem that matters most.
                val state = com.igobyharshy.gatekeeper.util.PermissionNudge.read(app)
                val missing = com.igobyharshy.gatekeeper.util.PermissionNudge.missing(state)
                put("blockingOff", missing.any { com.igobyharshy.gatekeeper.util.PermissionNudge.critical(it) })
                com.igobyharshy.gatekeeper.util.PermissionNudge.pick(state)?.let { n ->
                    put("nudge", JSONObject().apply {
                        put("id", n.id.key)
                        put("title", n.title)
                        put("breaks", n.breaks)
                        put("action", n.action)
                        put("critical", n.critical)
                        put("more", n.more)
                        n.restrictedHelp?.let { put("restrictedHelp", it) }
                    })
                }
                put("blockSeconds", st.settings.blockCountdownSeconds)
                put("browsers", com.igobyharshy.gatekeeper.catalog.Catalog.browsers.size + st.settings.addedBrowsers.size)
                put("strict", JSONObject().apply {
                    put("on", st.strict.enabled)
                    put("locked", st.strict.isLocked())
                    put("method", ProfileSync.methodName(st.strict.method))
                    st.strict.unlockedUntil?.takeIf { it > System.currentTimeMillis() }?.let { put("unlockedUntil", it) }
                    com.igobyharshy.gatekeeper.strict.StrictModeManager.quickUntil(st.strict)?.let { put("quickUntil", it) }
                    put("free", st.strict.outsideHours())
                    if (st.strict.hours.on) put("schedule", JSONObject().apply {
                        put("on", true)
                        put("days", org.json.JSONArray().apply { (1..7).forEach { d -> put(d in st.strict.hours.days) } })
                        put("from", st.strict.hours.from)
                        put("to", st.strict.hours.to)
                    })
                })
            }.toString()
        }

        /** The permissions card's button: the screen that fixes [id] ("accessibility", "overlay", "appInfo"…). */
        @JavascriptInterface
        fun openPermission(id: String): Boolean = com.igobyharshy.gatekeeper.util.PermissionNudge.open(app, id)

        /** Quick Strict from the web's wait screen: lock this phone for [minutes]. Returns the end time. */
        @JavascriptInterface
        fun quickLock(minutes: Int): Long =
            com.igobyharshy.gatekeeper.strict.StrictModeManager.quickLock(com.igobyharshy.gatekeeper.data.Store.get(app), minutes)

        /** The 10-second pause setting (Settings › Blocking), so App info and uninstalling pause the same way. */
        @JavascriptInterface
        fun setPause(on: Boolean) {
            CloudStore(app).pauseOn = on
        }

        /** Updates from inside the app (update/AppUpdate.kt): {state, current, latest?, progress?, error?}. */
        @JavascriptInterface
        fun update(): String = com.igobyharshy.gatekeeper.update.AppUpdate.toJson(app)

        /** Look for a newer build now (Settings › Version). */
        @JavascriptInterface
        fun checkUpdate() = com.igobyharshy.gatekeeper.update.AppUpdate.check(app, force = true)

        /** Update: download the newer build and install it. */
        @JavascriptInterface
        fun installUpdate() = com.igobyharshy.gatekeeper.update.AppUpdate.install(app)

        /** Cancel the download. */
        @JavascriptInterface
        fun cancelUpdate() = com.igobyharshy.gatekeeper.update.AppUpdate.cancel()

        /** A profile or setting changed on the web: pick it up now. */
        @JavascriptInterface
        fun syncNow() {
            view.post { syncProfiles() }
        }
    }
}

class JsDialog(val message: String, val confirm: Boolean, val result: JsResult)

/** The page's confirm()/alert(), as a bottom sheet like the rest of the app (never a pop-up in the middle). */
@Composable
private fun JsDialogHost(web: DashboardWeb) {
    val d = web.dialog ?: return
    fun close(ok: Boolean) {
        web.dialog = null
        if (ok) d.result.confirm() else d.result.cancel()
    }
    GkSheet({ close(false) }, d.message) {
        BigButton(if (d.confirm) (if (d.message.startsWith("Delete")) "Delete" else "OK") else "OK", { close(true) })
        if (d.confirm) TextButton(onClick = { close(false) }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Cancel") }
    }
}

/**
 * The whole app (Build 26): the web app's own phone layout, the same as on a computer, between the
 * status bar and the gesture bar. Back goes back through its pages, then leaves the app.
 */
@Composable
fun AppWeb(web: DashboardWeb, start: String = "/") {
    LaunchedEffect(Unit) { web.start(start) }
    BackHandler(enabled = web.canGoBack && !web.offline) { web.view.goBack() }
    // The page draws behind the status and gesture bars (its top bar and bottom navigation reach the
    // screen's edges); it pads itself by these, in CSS pixels (--sat / --sab).
    val density = LocalDensity.current
    val top = WindowInsets.statusBars.getTop(density) / density.density
    val bottom = WindowInsets.navigationBars.getBottom(density) / density.density
    LaunchedEffect(top, bottom) { web.setInsets(top, bottom) }
    // Light or dark system-bar icons, to match the page.
    val view = LocalView.current
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    SideEffect {
        val window = (view.context as? android.app.Activity)?.window ?: return@SideEffect
        val c = androidx.core.view.WindowCompat.getInsetsController(window, view)
        c.isAppearanceLightStatusBars = !dark
        c.isAppearanceLightNavigationBars = !dark
    }
    Box(Modifier.fillMaxSize().background(Gk.colors.background).imePadding()) {
        AndroidView(
            factory = { (web.view.parent as? ViewGroup)?.removeView(web.view); web.view },
            modifier = Modifier.fillMaxSize(),
        )
        if (web.offline) OfflinePane(onRetry = { web.retry(start) })
    }
    JsDialogHost(web)
}

@Composable
private fun OfflinePane(onRetry: () -> Unit) {
    Column(
        Modifier.fillMaxSize().background(Gk.colors.background).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        IconTile(Icons.Rounded.CloudOff, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer, 72.dp)
        Spacer(Modifier.height(20.dp))
        Text("You’re offline", style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(6.dp))
        Text(
            "Your phone keeps counting. Stats from all your devices show up here when you’re back online.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(24.dp))
        BigButton("Try again", onRetry, icon = Icons.Rounded.Refresh)
    }
}

/** Opens the dashboard in the browser, for links from native screens. */
fun openWebDashboard(context: Context, path: String = "/") {
    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Cloud.WEB_URL + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
