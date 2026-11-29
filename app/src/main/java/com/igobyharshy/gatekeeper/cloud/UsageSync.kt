package com.igobyharshy.gatekeeper.cloud

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.util.UUID

/** One stretch of an app in front. */
data class AppSession(val pkg: String, val start: Long, val end: Long)

/**
 * Builds app sessions from Android's usage events and uploads them. Sessions get ids derived from
 * device + app + start, so re-reading overlapping time never duplicates anything: there's no local
 * queue to lose, Android keeps about a week of events and this catches up from there.
 */
object UsageSync {
    private const val WEEK = 7L * 24 * 3600_000
    private val mutex = Mutex()

    /** Pure: events (type, pkg, time) in order -> sessions, plus the start of one still open. */
    fun sessions(events: List<Triple<Int, String, Long>>, now: Long, ignore: Set<String>): Pair<List<AppSession>, AppSession?> {
        val out = mutableListOf<AppSession>()
        var cur: String? = null
        var start = 0L
        var pausedAt = -1L
        fun close(at: Long) {
            val p = cur ?: return
            if (p !in ignore && at - start >= 1000) out += AppSession(p, start, at)
            cur = null
            pausedAt = -1
        }
        for ((type, pkg, t) in events) {
            when (type) {
                RESUMED -> {
                    if (cur == pkg) {
                        pausedAt = -1 // another screen of the same app
                    } else {
                        close(if (pausedAt >= 0) pausedAt else t)
                        cur = pkg
                        start = t
                    }
                }
                PAUSED, STOPPED -> if (cur == pkg && pausedAt < 0) pausedAt = t
                SCREEN_OFF, KEYGUARD_SHOWN, SHUTDOWN ->
                    close(if (pausedAt >= 0) pausedAt else t)
            }
            // A pause with no resume of the same app within 2 s ends it.
            if (cur != null && pausedAt >= 0 && t - pausedAt > 2000 && type != PAUSED) close(pausedAt)
        }
        if (cur != null && pausedAt >= 0) close(pausedAt)
        val open = cur?.let { if (it in ignore) null else AppSession(it, start, now) }
        return out to open
    }

    // UsageEvents.Event types (as numbers: several constants are newer than minSdk).
    const val RESUMED = 1
    const val PAUSED = 2
    const val SCREEN_OFF = 16
    const val KEYGUARD_SHOWN = 17
    const val STOPPED = 23
    const val SHUTDOWN = 26

    fun idFor(deviceId: String, s: AppSession): String = UUID.nameUUIDFromBytes("$deviceId|${s.pkg}|${s.start}".toByteArray()).toString()

    /** Returns how many sessions were sent, or null if it couldn't sync now. */
    suspend fun sync(context: Context): Int? = withContext(Dispatchers.IO) {
        mutex.withLock {
            val store = CloudStore(context)
            val s = store.session ?: return@withLock null
            // The web app refreshes tokens; if this one is stale, wait for it.
            if (!s.fresh()) return@withLock null
            try {
                register(context, store, s)
                val now = System.currentTimeMillis()
                val from = maxOf(store.syncFrom, now - WEEK)
                val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
                val raw = mutableListOf<Triple<Int, String, Long>>()
                val ev = usm.queryEvents(from, now)
                val e = UsageEvents.Event()
                while (ev.hasNextEvent()) {
                    ev.getNextEvent(e)
                    raw += Triple(e.eventType, e.packageName ?: "", e.timeStamp)
                }
                val (done, open) = sessions(raw, now, ignored(context))
                val all = done + listOfNotNull(open)
                val pm = context.packageManager
                val labels = HashMap<String, String>()
                fun label(pkg: String) = labels.getOrPut(pkg) {
                    runCatching { pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
                }
                all.chunked(300).forEach { batch ->
                    val rows = JsonArray(
                        batch.map { a ->
                            buildJsonObject {
                                put("id", idFor(store.deviceId, a))
                                put("user_id", s.user.id)
                                put("device_id", store.deviceId)
                                put("source", "app")
                                put("app", a.pkg)
                                put("app_name", label(a.pkg))
                                put("started_at", Instant.ofEpochMilli(a.start).toString())
                                put("duration_s", ((a.end - a.start) / 1000).coerceIn(0, 86400))
                            }
                        },
                    )
                    try {
                        Rest.upsert(s.access_token, "usage_events", rows.toString())
                    } catch (x: RestError) {
                        if (x.status == 409) store.registered = false // removed on the web
                        throw x
                    }
                }
                // Next time, start where the open session began (it'll be re-sent, longer), else a bit back.
                store.syncFrom = open?.let { it.start - 1000 } ?: (now - 60_000)
                store.lastSyncAt = now
                store.lastError = null
                all.size
            } catch (x: Exception) {
                store.lastError = x.message
                null
            }
        }
    }

    private fun register(context: Context, store: CloudStore, s: CloudSession) {
        val id = store.deviceId
        val now = Instant.now().toString()
        if (!store.registered) {
            val found = Rest.select(s.access_token, "devices", "select=id&id=eq.$id")
            if (found.trim() == "[]") {
                val name = Settings.Global.getString(context.contentResolver, "device_name") ?: "${Build.MANUFACTURER} ${Build.MODEL}"
                val row = buildJsonObject {
                    put("id", id)
                    put("user_id", s.user.id)
                    put("kind", "android")
                    put("name", name)
                    put("platform", "Android ${Build.VERSION.RELEASE}")
                    put("app_version", version(context))
                    put("last_seen_at", now)
                }
                Rest.upsert(s.access_token, "devices", JsonArray(listOf(row)).toString())
            }
            store.registered = true
        }
        Rest.patch(
            s.access_token,
            "devices",
            "id=eq.$id",
            JsonObject(mapOf("last_seen_at" to JsonPrimitive(now), "app_version" to JsonPrimitive(version(context)))).toString(),
        )
    }

    private fun version(context: Context): String =
        runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "Build"

    /** The home screen and system UI aren't "apps you used". */
    private fun ignored(context: Context): Set<String> {
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val launchers = context.packageManager.queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY).map { it.activityInfo.packageName }
        return launchers.toSet() + setOf("com.android.systemui", "android")
    }
}
