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

    val deviceId: String
        get() = prefs.getString("deviceId", null) ?: UUID.randomUUID().toString().also { prefs.edit().putString("deviceId", it).apply() }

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

    /** Profile sync: profile id -> the updatedAt this phone last sent (JSON). */
    var profileSync: String?
        get() = prefs.getString("profileSync", null)
        set(v) = prefs.edit().putString("profileSync", v).apply()

    var lastError: String?
        get() = prefs.getString("lastError", null)
        set(v) = prefs.edit().putString("lastError", v).apply()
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

    fun select(token: String, table: String, query: String) = call("GET", "/rest/v1/$table?$query", token)

    fun upsert(token: String, table: String, rowsJson: String) =
        call("POST", "/rest/v1/$table", token, rowsJson, "resolution=merge-duplicates,return=minimal")

    fun delete(token: String, table: String, filter: String) = call("DELETE", "/rest/v1/$table?$filter", token, null, "return=minimal")

    fun patch(token: String, table: String, filter: String, json: String) =
        call("PATCH", "/rest/v1/$table?$filter", token, json, "return=minimal")
}
