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
import com.igobyharshy.gatekeeper.engine.PageLog
import com.igobyharshy.gatekeeper.engine.AppPiece
import com.igobyharshy.gatekeeper.engine.AppMark
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.engine.InAppLog
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.CallLog
import com.igobyharshy.gatekeeper.engine.MediaLog
import com.igobyharshy.gatekeeper.engine.MediaMerge
import com.igobyharshy.gatekeeper.count.CountKind
import com.igobyharshy.gatekeeper.count.SeenLog
import com.igobyharshy.gatekeeper.count.SeenMark
import com.igobyharshy.gatekeeper.engine.Pages
import com.igobyharshy.gatekeeper.engine.WebVisit
import java.util.UUID

/** One stretch of an app in front. */
data class AppSession(val pkg: String, val start: Long, val end: Long)

/** What one pass over the usage events found. */
data class Sessions(
    val done: List<AppSession>,
    /** The app in front right now, if any (still growing). */
    val open: AppSession?,
    /** Last time the screen went off or locked: sessions never cross it, so the next sync starts there. */
    val boundary: Long?,
)

/**
 * Builds what you actually used from Android's usage events and uploads it. Only counts:
 * - apps with a home-screen icon (no permission dialogs, pickers, share sheets…),
 * - while the screen is on and unlocked (nothing behind the lock screen),
 * - and a pop-up that briefly covers an app (autofill, a picker, a dialog) counts toward the app
 *   underneath.
 * Ids come from device + app + start, and each sync replaces this phone's rows from the last
 * screen-off onwards, so recounting never duplicates anything.
 *
 * Pages seen in browsers (Build 29, [Pages]) go up as site rows inside the browser's time, like the
 * extension's on a computer; the dashboard lets a site beat its browser, so nothing counts twice.
 */
object UsageSync {
    /** What the last sync sent (for the phone's report). */
    @Volatile var lastCounts: Map<String, String> = emptyMap()

    private const val WEEK = 7L * 24 * 3600_000
    /** Bump to recount the last week with new rules. */
    private const val ALGO = 4
    private val mutex = Mutex()

    // UsageEvents.Event types (as numbers: several constants are newer than minSdk).
    const val RESUMED = 1
    const val PAUSED = 2
    const val SCREEN_ON = 15
    const val SCREEN_OFF = 16
    const val KEYGUARD_SHOWN = 17
    const val KEYGUARD_HIDDEN = 18
    const val STOPPED = 23
    const val SHUTDOWN = 26

    /** Brief interruptions inside one app (A, X, A) shorter than this count toward A. */
    private const val OVERLAY_MS = 20_000L
    private const val MIN_MS = 2_000L

    /** One usage event: its type, app, time, and the app's screen (Android's activity class) it's about. */
    data class Event(val type: Int, val pkg: String, val t: Long, val screen: String = "")

    /** Pure, for events without screens (tests, older callers). */
    fun sessions(events: List<Triple<Int, String, Long>>, now: Long, counts: (String) -> Boolean): Sessions =
        sessionsOf(events.map { (type, pkg, t) -> Event(type, pkg, t) }, now, counts)

    /**
     * Pure: events in order -> sessions. [counts] says whether a package is a real app (has a
     * launcher icon and isn't the home screen).
     *
     * An app is in front while any of its screens is (Build 52). Opening a new screen inside an app
     * (a story, comments, a profile, the app's own start-up screen) resumes the new screen before
     * Android says the old one stopped, so a "stopped" for a screen that's no longer in front never
     * ends the app's session. Only a pause takes a screen out of the front (Android always pauses a
     * screen before stopping it): the late "stopped" may even be for an older copy of the screen
     * now in front (Reddit opens MainActivity again on sign-in).
     */
    fun sessionsOf(events: List<Event>, now: Long, counts: (String) -> Boolean): Sessions {
        val raw = mutableListOf<AppSession>()
        var interactive = true
        var locked = false
        var boundary: Long? = null
        var cur: String? = null
        var start = 0L
        var pausedAt = -1L
        /** The current app's screens in front now, and how many copies of each. */
        val inFront = HashMap<String, Int>()
        fun close(at: Long) {
            val p = cur ?: return
            if (at > start) raw += AppSession(p, start, at)
            cur = null
            pausedAt = -1
            inFront.clear()
        }
        for (ev in events) {
            val (type, pkg, t, screen) = ev
            // A pause with no resume of the same app within 2 s ends it.
            if (cur != null && pausedAt >= 0 && t - pausedAt > 2000) close(pausedAt)
            when (type) {
                RESUMED -> if (interactive && !locked) {
                    if (cur == pkg) pausedAt = -1
                    else {
                        close(if (pausedAt >= 0) pausedAt else t)
                        cur = pkg
                        start = t
                    }
                    inFront[screen] = (inFront[screen] ?: 0) + 1
                }
                PAUSED -> if (cur == pkg && pausedAt < 0) {
                    val n = (inFront[screen] ?: 0) - 1
                    if (n > 0) inFront[screen] = n else inFront.remove(screen)
                    if (inFront.isEmpty()) pausedAt = t
                }
                // STOPPED never ends a session: the next app's resume or the screen going off does.
                SCREEN_OFF, SHUTDOWN -> { close(if (pausedAt >= 0) pausedAt else t); interactive = false; boundary = t }
                KEYGUARD_SHOWN -> { close(if (pausedAt >= 0) pausedAt else t); locked = true; boundary = t }
                SCREEN_ON -> interactive = true
                KEYGUARD_HIDDEN -> locked = false
            }
        }
        if (cur != null && pausedAt >= 0) close(pausedAt)
        val open = cur?.let { AppSession(it, start, now) }
        val all = clean(raw + listOfNotNull(open), counts)
        val stillOpen = open != null && all.lastOrNull()?.end == now
        return Sessions(if (stillOpen) all.dropLast(1) else all, if (stillOpen) all.last() else null, boundary)
    }

    /** Android's usage events from [from] to [to], with each one's screen. */
    fun events(usm: UsageStatsManager, from: Long, to: Long): List<Event> {
        val raw = mutableListOf<Event>()
        val ev = usm.queryEvents(from, to)
        val e = UsageEvents.Event()
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e)
            raw += Event(e.eventType, e.packageName ?: "", e.timeStamp, e.className ?: "")
        }
        return raw
    }

    /** Merges pop-ups into the app underneath, drops non-apps and flashes, joins touching pieces. */
    fun clean(list: List<AppSession>, counts: (String) -> Boolean): List<AppSession> {
        val out = mutableListOf<AppSession>()
        var i = 0
        while (i < list.size) {
            var s = list[i]
            // A, X (short), A  ->  one A
            while (i + 2 < list.size) {
                val x = list[i + 1]
                val back = list[i + 2]
                val short = x.end - x.start < (if (counts(x.pkg)) OVERLAY_MS else 3 * OVERLAY_MS)
                if (back.pkg == s.pkg && x.pkg != s.pkg && short && x.start - s.end < 3000 && back.start - x.end < 3000) {
                    s = s.copy(end = back.end)
                    i += 2
                } else break
            }
            if (counts(s.pkg)) {
                val last = out.lastOrNull()
                if (last != null && last.pkg == s.pkg && s.start - last.end < 3000) out[out.size - 1] = last.copy(end = s.end)
                else out += s
            }
            i++
        }
        return out.filter { it.end - it.start >= MIN_MS }
    }

    fun idFor(deviceId: String, s: AppSession): String = UUID.nameUUIDFromBytes("$deviceId|${s.pkg}|${s.start}".toByteArray()).toString()
    fun idFor(deviceId: String, v: WebVisit): String = UUID.nameUUIDFromBytes("$deviceId|web|${v.pkg}|${v.start}".toByteArray()).toString()

    /** Returns how many sessions were sent, or null if it couldn't sync now. */
    suspend fun sync(context: Context): Int? = withContext(Dispatchers.IO) {
        mutex.withLock {
            val store = CloudStore(context)
            val s = store.session ?: return@withLock null
            // The web app refreshes tokens. A stale one still sends, with this phone's device key
            // (Build 54), so usage reaches the dashboard while the app is closed.
            val key = store.deviceKey
            if (!s.fresh() && key == null) return@withLock null
            try {
                if (s.fresh()) register(context, store, s)
                val now = System.currentTimeMillis()
                // New rules: recount the whole week Android still remembers.
                val from = if (store.algo < ALGO) now - WEEK else maxOf(store.syncFrom, now - WEEK)
                val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
                val counts = appFilter(context)
                val found = sessionsOf(events(usm, from, now), now, counts)
                val all = found.done + listOfNotNull(found.open)
                val pm = context.packageManager
                val labels = HashMap<String, String>()
                fun label(pkg: String) = labels.getOrPut(pkg) {
                    runCatching { pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
                }
                // Inside apps (Builds 36–37): a session is cut where what's in front changed, and each
                // piece says what it was: a browser's page (site, address, title, a video's channel),
                // a reel, Short or post, or any app's screen. So a browser's whole time is its pages
                // (and the stretches no page could be read), never more or less. The first piece of a
                // session keeps the session's own id.
                val inApp = if (store.trackInApps) InAppLog.get(context).marks() else emptyList()
                val pageMarks = PageLog.get(context).marks().map { m -> AppMark(m.pkg, m.t, "page", m.channel, m.title, m.domain, m.url) }
                val frontPieces = all.flatMap { a ->
                    when {
                        Catalog.isKnownBrowser(a.pkg) || pageMarks.any { it.pkg == a.pkg } -> InAppLog.pieces(a.pkg, a.start, a.end, pageMarks, carryMs = 6 * 3_600_000L)
                        inApp.isNotEmpty() && InApp.appOf(a.pkg) != null -> InAppLog.pieces(a.pkg, a.start, a.end, inApp)
                        else -> listOf(AppPiece(a.pkg, a.start, a.end, null))
                    }
                }
                // What played (Build 53): a music app in front is the song it plays, and a song is
                // "background" only while its app wasn't in front, so every minute counts once.
                val mediaAll = if (store.trackMedia) MediaLog.get(context).spans(now).filter { it.end >= from } else emptyList()
                val (pieces, media) = MediaMerge.merge(frontPieces, mediaAll) { pkg -> InApp.appOf(pkg).let { it != null && it != InApp.App.OTHER && it != InApp.App.CHAT } }
                val rowsAll = pieces.map { a ->
                    val page = a.mark?.section == "page"
                    buildJsonObject {
                        put("id", UUID.nameUUIDFromBytes("${store.deviceId}|${a.pkg}|${a.start}".toByteArray()).toString())
                        put("user_id", s.user.id)
                        put("device_id", store.deviceId)
                        put("source", "app")
                        put("app", a.pkg)
                        put("app_name", label(a.pkg))
                        // Every row has the same keys: the database takes a batch only that way.
                        put("domain", if (page) a.mark?.domain else null)
                        put("url", if (page) (a.mark?.url ?: a.mark?.domain?.let { "https://$it/" }) else a.mark?.let { "app:${it.section}" })
                        put("title", a.mark?.item)
                        put("yt_channel", a.mark?.who)
                        put("started_at", Instant.ofEpochMilli(a.start).toString())
                        put("seen", null as String?)
                        put("duration_s", ((a.end - a.start) / 1000).coerceIn(0, 86400))
                    }
                }
                // Calls, screen on or off (Build 31): their own "background" lane, titled Call.
                // A call that began before `from` is sent again whole (same id, so it's updated).
                val calls = if (CloudStore(context).trackCalls) CallLog.get(context).spans(now).filter { it.end >= from } else emptyList()
                val callRows = calls.map { c ->
                    buildJsonObject {
                        put("id", UUID.nameUUIDFromBytes("${store.deviceId}|call|${c.pkg}|${c.start}".toByteArray()).toString())
                        put("user_id", s.user.id)
                        put("device_id", store.deviceId)
                        put("source", "background")
                        put("app", c.pkg)
                        put("app_name", if (c.pkg == "call.unknown") "Call" else label(c.pkg))
                        put("domain", null as String?)
                        put("url", null as String?)
                        put("title", if (c.phone) "Phone call" else "Call")
                        put("yt_channel", null as String?)
                        put("started_at", Instant.ofEpochMilli(c.start).toString())
                        put("seen", null as String?)
                        put("duration_s", ((c.end - c.start) / 1000).coerceIn(0, 86400))
                    }
                }
                // What played in the background: a browser's under its site (the title is the song or video).
                val pages = PageLog.get(context)
                val mediaRows = media.map { span ->
                    // A browser's player that named no site: the site the browser showed when it began.
                    val m = if (span.domain == null && Catalog.isKnownBrowser(span.pkg)) span.copy(domain = pages.siteAt(span.pkg, span.start)) else span
                    buildJsonObject {
                        put("id", UUID.nameUUIDFromBytes("${store.deviceId}|media|${m.pkg}|${m.start}".toByteArray()).toString())
                        put("user_id", s.user.id)
                        put("device_id", store.deviceId)
                        put("source", "background")
                        put("app", m.pkg)
                        put("app_name", label(m.pkg))
                        put("domain", m.domain)
                        put("url", null as String?)
                        // The song or video, and whose it is (Build 53: the artist in its own field, as in front).
                        put("title", m.title ?: m.artist ?: "Playing")
                        put("yt_channel", m.artist?.takeIf { m.title != null })
                        put("started_at", Instant.ofEpochMilli(m.start).toString())
                        put("seen", null as String?)
                        put("duration_s", ((m.end - m.start) / 1000).coerceIn(0, 86400))
                    }
                }
                // Each Reel and post counted (Build 53): a zero-length row with `seen`, whose it was and its title,
                // so the dashboard totals them by day, app, part and community. Time comes from the rows above only.
                val seen = if (store.trackInApps) SeenLog.get(context).marks().filter { it.t >= from } else emptyList()
                val seenIdList = seenIds(store.deviceId, seen)
                val seenRows = seen.mapIndexed { i, m ->
                    buildJsonObject {
                        put("id", seenIdList[i])
                        put("user_id", s.user.id)
                        put("device_id", store.deviceId)
                        put("source", "app")
                        put("app", m.pkg)
                        put("app_name", label(m.pkg))
                        put("domain", null as String?)
                        put("url", "app:${m.section}")
                        put("title", m.title)
                        put("yt_channel", m.who)
                        put("started_at", Instant.ofEpochMilli(m.t).toString())
                        put("seen", if (m.kind == CountKind.REELS) "reel" else "post")
                        put("duration_s", 0)
                    }
                }
                // Calls counted wrongly by Build 31's first APK (voice typing): gone.
                if (!store.cleanedCalls) { runCatching { Rest.delete(s.access_token, "usage_events", "device_id=eq.${store.deviceId}&app=eq.call.unknown") }; store.cleanedCalls = true }
                // This phone's rows from `from` on are replaced by what was just counted. App time comes from
                // Android's own history, so it's recounted whole; pages, calls and media only exist in this
                // install's logs, so an earlier install's rows (a reinstall keeps the same device) stay.
                // Each id once: two rows with one id fail the whole upload (Build 53's reels and posts did).
                val upload = distinctById(rowsAll + callRows + mediaRows + seenRows)
                val logsFrom = maxOf(from, store.logsSince)
                // With the device key: replaced in one step on the server, so a failure leaves the rows as they were.
                val pushed = key != null && runCatching { push(store.deviceId, key, from, logsFrom, upload) }.getOrElse { x ->
                    // A key the server no longer knows: a new one comes with the next profile sync.
                    if (x is RestError && "device key" in (x.message ?: "")) store.deviceKey = null
                    // An older database without the function: send with the sign-in below.
                    if (x is RestError && (x.status == 404 || "PGRST202" in (x.message ?: ""))) false
                    else if (!s.fresh()) throw x else false
                }
                if (!pushed) {
                    if (!s.fresh()) return@withLock null
                    Rest.delete(s.access_token, "usage_events", "device_id=eq.${store.deviceId}&source=eq.app&started_at=gte.${Instant.ofEpochMilli(from)}")
                    Rest.delete(s.access_token, "usage_events", "device_id=eq.${store.deviceId}&source=neq.app&started_at=gte.${Instant.ofEpochMilli(logsFrom)}")
                    upload.chunked(300).forEach { batch ->
                        val rows = JsonArray(batch)
                        try {
                            Rest.upsert(s.access_token, "usage_events", rows.toString())
                        } catch (x: RestError) {
                            if (x.status == 409) store.registered = false // removed on the web
                            throw x
                        }
                    }
                }
                // Next time, start at the last screen-off: nothing before it can change any more.
                found.boundary?.let { if (it > from) store.syncFrom = it }
                if (store.syncFrom < from) store.syncFrom = from
                store.algo = ALGO
                store.lastSyncAt = now
                store.lastError = null
                lastCounts = mapOf("at" to now.toString(), "apps" to all.size.toString(), "pages" to pieces.count { it.mark?.section == "page" }.toString(),
                    "calls" to calls.size.toString(), "media" to media.size.toString(), "seen" to seen.size.toString(), "marks" to PageLog.get(context).marks().size.toString(), "inAppPieces" to pieces.count { it.mark != null }.toString(), "error" to "")
                all.size + calls.size + media.size
            } catch (x: Exception) {
                lastCounts = lastCounts + ("error" to (x.message ?: x.toString()).take(200))
                store.lastError = x.message
                null
            }
        }
    }

    /**
     * Each Reel or post's row id: the phone, the app, the moment and what it was. Two counted in the
     * same look with nothing to tell them apart (no creator or title on screen) are both real, so
     * the second gets its own id (`#1`, `#2`…); the first keeps the id it always had.
     */
    internal fun seenIds(deviceId: String, marks: List<SeenMark>): List<String> {
        val times = HashMap<String, Int>()
        return marks.map { m ->
            val base = "$deviceId|seen|${m.pkg}|${m.t}|${m.kind.id}|${m.who}|${m.title}"
            val n = times.merge(base, 1, Int::plus)!! - 1
            UUID.nameUUIDFromBytes((if (n == 0) base else "$base#$n").toByteArray()).toString()
        }
    }

    /** One row per id, in order; of two with the same id (the same app at the same moment) the longer stays. */
    internal fun distinctById(rows: List<JsonObject>): List<JsonObject> {
        val at = LinkedHashMap<String, JsonObject>()
        for (r in rows) {
            val id = (r["id"] as? JsonPrimitive)?.content ?: continue
            val had = at[id]
            if (had == null || dur(r) > dur(had)) at[id] = r
        }
        return at.values.toList()
    }

    private fun dur(r: JsonObject) = (r["duration_s"] as? JsonPrimitive)?.content?.toLongOrNull() ?: 0L

    /** Replaces this phone's rows from [from] (app time) and [logsFrom] (pages, calls, media) in one step. */
    private fun push(deviceId: String, key: String, from: Long, logsFrom: Long, rows: List<JsonObject>): Boolean {
        val body = buildJsonObject {
            put("p_device", deviceId)
            put("p_key", key)
            put("p_from", Instant.ofEpochMilli(from).toString())
            put("p_logs_from", Instant.ofEpochMilli(logsFrom).toString())
            put("p_rows", JsonArray(rows))
        }
        Rest.anon("/rest/v1/rpc/device_usage_push", body.toString())
        return true
    }

    internal fun register(context: Context, store: CloudStore, s: CloudSession) {
        val now = Instant.now().toString()
        if (!store.registered) {
            val name = Settings.Global.getString(context.contentResolver, "device_name") ?: "${Build.MANUFACTURER} ${Build.MODEL}"
            // The same phone installed again is the same device: the server finds it by its hardware
            // (or, for rows from before Build 35, its name) and this install takes its id over.
            val claimed = runCatching {
                val body = buildJsonObject {
                    put("p_device", store.deviceId)
                    put("p_name", name)
                    put("p_hw", hardware())
                    put("p_platform", "Android ${Build.VERSION.RELEASE}")
                    put("p_version", version(context))
                }
                Rest.call("POST", "/rest/v1/rpc/device_claim", s.access_token, body.toString()).trim().trim('"')
            }.getOrNull()?.takeIf { it.length == 36 }
            if (claimed != null) {
                if (claimed != store.deviceId) {
                    store.deviceId = claimed
                    store.deviceKey = null
                }
            } else {
                // Without the server's help (an older database, or it failed): still take over this
                // phone's row if one has the same name and isn't merged into another.
                val enc = java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20")
                val same = runCatching {
                    Cloud.json.parseToJsonElement(Rest.select(s.access_token, "devices",
                        "select=id&kind=eq.android&name=eq.$enc&meta->>merged_into=is.null&order=last_seen_at.desc.nullslast&limit=1"))
                        .let { (it as? JsonArray)?.firstOrNull() as? JsonObject }?.get("id")?.let { (it as? JsonPrimitive)?.content }
                }.getOrNull()
                if (same != null && same != store.deviceId) {
                    store.deviceId = same
                    store.deviceKey = null
                }
                val id = store.deviceId
                val found = Rest.select(s.access_token, "devices", "select=id&id=eq.$id")
                if (found.trim() == "[]") {
                    val row = buildJsonObject {
                        put("id", id)
                        put("user_id", s.user.id)
                        put("kind", "android")
                        put("name", name)
                        put("platform", "Android ${Build.VERSION.RELEASE}")
                        put("app_version", version(context))
                        put("last_seen_at", now)
                        put("meta", buildJsonObject { put("hw", hardware()) })
                    }
                    Rest.upsert(s.access_token, "devices", JsonArray(listOf(row)).toString())
                }
            }
            store.registered = true
        }
        Rest.patch(
            s.access_token,
            "devices",
            "id=eq.${store.deviceId}",
            JsonObject(mapOf("last_seen_at" to JsonPrimitive(now), "app_version" to JsonPrimitive(version(context)))).toString(),
        )
    }

    /** The phone itself (maker, model, board): the same after a reinstall, unlike Android's per-app ids. */
    internal fun hardware(): String = "${Build.MANUFACTURER}|${Build.MODEL}|${Build.DEVICE}".lowercase()

    private fun version(context: Context): String =
        runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "Build"

    /** Real apps: they have a home-screen icon and aren't the home screen itself. */
    internal fun appFilter(context: Context): (String) -> Boolean {
        val pm = context.packageManager
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val launchers = pm.queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY).map { it.activityInfo.packageName }.toSet()
        val cache = HashMap<String, Boolean>()
        return { pkg ->
            cache.getOrPut(pkg) {
                pkg.isNotEmpty() && pkg !in launchers && pkg != "com.android.systemui" && pkg != "android" &&
                    runCatching { pm.getLaunchIntentForPackage(pkg) != null }.getOrDefault(false)
            }
        }
    }
}
