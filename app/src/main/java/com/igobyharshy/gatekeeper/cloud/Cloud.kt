package com.igobyharshy.gatekeeper.cloud

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/**
 * Gatekeeper's online side: the account and the cross-device dashboard live on Supabase and the
 * web app (shown in the Dashboard tab). Same project and keys as the web app and the extension.
 */
object Cloud {
    const val SUPABASE_URL = "https://banaxfhwzjdjxojnxhnk.supabase.co"

    /** Publishable key: safe to ship; row level security protects each person's data. */
    const val SUPABASE_KEY = "sb_publishable_SQXlmZdMSareDGNtzzsObg_fQpYAnk-"
    const val WEB_URL = "https://gatekeeper-ten-mocha.vercel.app"

    val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
}

@Serializable
data class CloudUser(val id: String, val email: String? = null)

/** Handed over by the web app; the web app refreshes it, this side only reads it. */
@Serializable
data class CloudSession(
    val access_token: String,
    val refresh_token: String = "",
    val expires_at: Long,
    val user: CloudUser,
) {
    fun fresh(nowMs: Long = System.currentTimeMillis()) = expires_at - 30 > nowMs / 1000
}

/** Small key-value store for the sync state. */
class CloudStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("cloud", Context.MODE_PRIVATE)

    var session: CloudSession?
        get() = prefs.getString("session", null)?.let { runCatching { Cloud.json.decodeFromString(CloudSession.serializer(), it) }.getOrNull() }
        set(v) = prefs.edit().putString("session", v?.let { Cloud.json.encodeToString(CloudSession.serializer(), it) }).apply()

    /** This phone's row in `devices`. A reinstall takes over the phone's existing row (device_claim, Build 35). */
    var deviceId: String
        get() = prefs.getString("deviceId", null) ?: UUID.randomUUID().toString().also { prefs.edit().putString("deviceId", it).apply() }
        set(v) = prefs.edit().putString("deviceId", v).apply()

    /** When this install began keeping its own logs (pages, calls, media): rows before it came from an earlier install. */
    val logsSince: Long
        get() = prefs.getLong("logsSince", 0).takeIf { it > 0 } ?: System.currentTimeMillis().also { prefs.edit().putLong("logsSince", it).apply() }

    var registered: Boolean
        get() = prefs.getBoolean("registered", false)
        set(v) = prefs.edit().putBoolean("registered", v).apply()

    /** Where the next sync starts reading usage events (ms). 0 = never synced. */
    var syncFrom: Long
        get() = prefs.getLong("syncFrom", 0)
        set(v) = prefs.edit().putLong("syncFrom", v).apply()

    /** Which version of the counting rules last synced (newer rules recount the last week). */
    var algo: Int
        get() = prefs.getInt("algo", 1)
        set(v) = prefs.edit().putInt("algo", v).apply()

    var lastSyncAt: Long
        get() = prefs.getLong("lastSyncAt", 0)
        set(v) = prefs.edit().putLong("lastSyncAt", v).apply()

    /** This phone's own key for reading the account's profiles while signed-out of the web (Build 26). */
    var deviceKey: String?
        get() = prefs.getString("deviceKey", null)
        set(v) = prefs.edit().putString("deviceKey", v).apply()

    /** The 10-second pause (Settings › Blocking), as the web app last told this phone. On unless turned off. */
    var pauseOn: Boolean
        get() = prefs.getBoolean("pauseOn", true)
        set(v) = prefs.edit().putBoolean("pauseOn", v).apply()

    /** Count pages in private tabs too (Settings › Tracking on the dashboard; off unless allowed). */
    var trackPrivate: Boolean
        get() = prefs.getBoolean("trackPrivate", false)
        set(v) = prefs.edit().putBoolean("trackPrivate", v).apply()

    /** Count what plays in the background: music, videos (on by default). */
    var trackMedia: Boolean
        get() = prefs.getBoolean("trackMedia", true)
        set(v) = prefs.edit().putBoolean("trackMedia", v).apply()

    /** Count calls (on by default). */
    /** Reels, posts and videos inside Instagram, YouTube, Reddit, X and Pinterest (Build 36; settings.tracking.inApps). */
    var trackInApps: Boolean
        get() = prefs.getBoolean("trackInApps", true)
        set(v) = prefs.edit().putBoolean("trackInApps", v).apply()

    var trackCalls: Boolean
        get() = prefs.getBoolean("trackCalls", true)
        set(v) = prefs.edit().putBoolean("trackCalls", v).apply()

    /** What was last told to the dashboard about this phone, and when (ProfileSync.report). */
    var reportedSig: String?
        get() = prefs.getString("reportedSig", null)
        set(v) = prefs.edit().putString("reportedSig", v).apply()

    var reportedAt: Long
        get() = prefs.getLong("reportedAt", 0)
        set(v) = prefs.edit().putLong("reportedAt", v).apply()

    var lastError: String?
        get() = prefs.getString("lastError", null)
        set(v) = prefs.edit().putString("lastError", v).apply()

    /** The wrongly counted "calls" of Build 31's first APK have been removed. */
    var cleanedCalls: Boolean
        get() = prefs.getBoolean("cleanedCalls", false)
        set(v) = prefs.edit().putBoolean("cleanedCalls", v).apply()
}

class RestError(val status: Int, message: String) : Exception(message)

/** Supabase REST over HttpURLConnection; call from a background thread. */
object Rest {
    fun call(method: String, path: String, token: String, body: String? = null, prefer: String? = null): String {
        val c = URL(Cloud.SUPABASE_URL + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("apikey", Cloud.SUPABASE_KEY)
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("Content-Type", "application/json")
            if (prefer != null) c.setRequestProperty("Prefer", prefer)
            if (body != null) {
                c.doOutput = true
                c.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = c.responseCode
            val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw RestError(code, text.take(300))
            return text
        } finally {
            c.disconnect()
        }
    }

    /** A database function anyone may call (the device key is the proof), without a sign-in. */
    fun anon(path: String, body: String): String {
        val c = URL(Cloud.SUPABASE_URL + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("apikey", Cloud.SUPABASE_KEY)
            c.setRequestProperty("Content-Type", "application/json")
            c.doOutput = true
            c.outputStream.use { it.write(body.toByteArray()) }
            val code = c.responseCode
            val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw RestError(code, text.take(300))
            return text
        } finally {
            c.disconnect()
        }
    }

    fun select(token: String, table: String, query: String) = call("GET", "/rest/v1/$table?$query", token)

    fun upsert(token: String, table: String, rowsJson: String) =
        call("POST", "/rest/v1/$table", token, rowsJson, "resolution=merge-duplicates,return=minimal")

    fun delete(token: String, table: String, filter: String) = call("DELETE", "/rest/v1/$table?$filter", token, null, "return=minimal")

    fun patch(token: String, table: String, filter: String, json: String) =
        call("PATCH", "/rest/v1/$table?$filter", token, json, "return=minimal")
}
