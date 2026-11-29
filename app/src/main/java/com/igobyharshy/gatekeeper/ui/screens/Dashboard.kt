package com.igobyharshy.gatekeeper.ui.screens

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color as AColor
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * The web dashboard (stats across phone, PC and browsers) inside the app. It's the hosted web app,
 * so it updates without a new APK. It hands its sign-in over through [Bridge] so this phone's app
 * usage syncs too.
 */
class DashboardWeb(context: Context) {
    var offline by mutableStateOf(false)
    var canGoBack by mutableStateOf(false)
    private val app = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    @SuppressLint("SetJavaScriptEnabled")
    val view: WebView = WebView(context).apply {
        setBackgroundColor(AColor.TRANSPARENT)
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = true
        settings.setSupportMultipleWindows(false)
        settings.userAgentString = settings.userAgentString + " GatekeeperAndroid"
        addJavascriptInterface(Bridge(), "GatekeeperAndroid")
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

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                canGoBack = view.canGoBack()
            }
        }
    }

    init {
        load()
    }

    fun load() {
        offline = false
        // Offline: show the last copy if there is one; the phone keeps counting either way.
        view.settings.cacheMode = if (online()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
        view.loadUrl("${Cloud.WEB_URL}/?embed=android")
    }

    private fun online(): Boolean {
        val cm = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /** Syncs this phone's usage and tells the page to refresh when something was sent. */
    fun sync() {
        scope.launch {
            val sent = UsageSync.sync(app)
            if (sent != null && sent > 0) view.evaluateJavascript("window.dispatchEvent(new Event('gatekeeper:synced'))", null)
        }
    }

    /** What the web app calls (see web/src/supabase.ts). Runs on a WebView thread. */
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
            }
            store.session = next
            if (next != null) view.post { sync() }
        }

        @JavascriptInterface
        fun info(): String {
            val store = CloudStore(app)
            return """{"platform":"android","deviceId":"${store.deviceId}","lastSyncAt":${store.lastSyncAt}}"""
        }
    }
}

@Composable
fun DashboardTab(web: DashboardWeb, modifier: Modifier) {
    BackHandler(enabled = web.canGoBack && !web.offline) { web.view.goBack() }
    Box(modifier.fillMaxSize().statusBarsPadding()) {
        AndroidView(
            factory = { (web.view.parent as? ViewGroup)?.removeView(web.view); web.view },
            modifier = Modifier.fillMaxSize(),
        )
        if (web.offline) OfflineDashboard(onRetry = { web.load() })
    }
}

@Composable
private fun OfflineDashboard(onRetry: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        ShapeIcon(
            Icons.Rounded.CloudOff, 160.dp, MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer,
            polygon = MaterialShapes.Cookie9Sided, iconSize = 56.dp,
        )
        Spacer(Modifier.height(24.dp))
        Text("You're offline", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(8.dp))
        Text(
            "Your phone keeps counting. Stats from all your devices show up here when you're back online.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(32.dp))
        BigButton("Try again", onRetry, icon = Icons.Rounded.Refresh)
    }
}

/** Opens the dashboard in the browser, for links from native screens. */
fun openWebDashboard(context: Context, path: String = "/") {
    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Cloud.WEB_URL + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
