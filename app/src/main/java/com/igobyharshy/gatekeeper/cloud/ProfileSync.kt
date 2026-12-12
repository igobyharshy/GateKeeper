package com.igobyharshy.gatekeeper.cloud

import android.content.Context
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.ALL_DAYS
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.KeywordTargets
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.Redirect
import com.igobyharshy.gatekeeper.model.SectionRule
import com.igobyharshy.gatekeeper.model.SiteRule
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.TimeRange
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.util.Apps
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import java.time.LocalDate

/**
 * Build 26: one set of profiles for every device. The phone enforces the account's profiles
 * (`block_sets`), adult content and hide distractions (`settings.distractions`).
 *
 * - Reading: with this phone's own device key (`device_pull`), so it keeps working while the web
 *   sign-in is old and the app is closed; the accessibility service syncs every 10 minutes.
 * - Strict Mode on this phone: while it's locked, the phone only takes more blocking. A rule or a
 *   profile removed (or turned off) elsewhere stays in force here until it's unlocked.
 * - Once, the phone's own profiles from before Build 26 move into the account.
 * - It tells the dashboard about the phone (`devices.meta`): its apps, Strict Mode, blocks.
 */
object ProfileSync {
    private val mutex = Mutex()
    private val json = Store.json
    const val HIDE_ID = "hide-distractions"

    /** Returns true when the profiles this phone enforces changed. */
    suspend fun sync(context: Context): Boolean = withContext(Dispatchers.IO) {
        mutex.withLock { runCatching { run(context) }.onFailure { CloudStore(context).lastError = it.message }.getOrDefault(false) }
    }

    private suspend fun run(context: Context): Boolean {
        val cloud = CloudStore(context)
        val store = Store.get(context)
        val session = cloud.session?.takeIf { it.fresh() }
        if (session != null && !cloud.registered) UsageSync.register(context, cloud, session)
        // Read after registering: a reinstall takes over the phone's existing id.
        val device = cloud.deviceId

        if (session != null) {
            if (cloud.deviceKey == null) {
                val k = Rest.call("POST", "/rest/v1/rpc/device_key_issue", session.access_token, buildJsonObject { put("p_device", device) }.toString())
                cloud.deviceKey = json.parseToJsonElement(k).let { (it as? JsonPrimitive)?.contentOrNull }
            }
            if (!store.current.migrated) migrate(context, store, session)
        }

        // Read the account's profiles -------------------------------------------------------------
        val key = cloud.deviceKey
        val pulled: JsonObject = when {
            key != null -> runCatching {
                json.parseToJsonElement(Rest.anon("/rest/v1/rpc/device_pull", buildJsonObject { put("p_device", device); put("p_key", key) }.toString())).jsonObject
            }.getOrElse { e ->
                // A key the server no longer knows (device removed, signed in again): get a new one next time.
                if (e is RestError && "device key" in (e.message ?: "")) cloud.deviceKey = null
                if (session == null) throw e
                pullWithSession(session)
            }
            session != null -> pullWithSession(session)
            else -> return false
        }
        // Unlocks a partner allowed (Build 35), each handed out once.
        PartnerUnlock.apply(context, pulled["strict_grants"] as? JsonArray)
        val sets = (pulled["block_sets"] as? JsonArray).arr().mapNotNull { (it as? JsonObject)?.let { b -> toProfile(b, cloud.deviceId) } }
        val distractions = pulled["distractions"] as? JsonObject
        val adult = (distractions?.get("adult") as? JsonObject)?.bool("on") == true
        val hide = hideProfile(distractions)
        // What this account allows counted on its phones (Settings › Tracking).
        (pulled["tracking"] as? JsonObject)?.let { t ->
            cloud.trackPrivate = t.bool("privateTabs") == true
            cloud.trackCalls = t.bool("calls") != false
            cloud.trackMedia = t.bool("media") != false
            cloud.trackInApps = t.bool("inApps") != false
        }

        val before = store.current
        val next = store.updateNow(touch = false) { st ->
            val incoming = sets + listOfNotNull(hide)
            val locked = st.strict.isLocked()
            val profiles = if (locked) keepWhileLocked(st.profiles, incoming) else incoming
            st.copy(profiles = profiles, adult = adult || (locked && st.adult))
        }
        report(context, cloud, next.strict, next.stats.blocks)
        cloud.lastSyncAt = System.currentTimeMillis()
        return next.profiles != before.profiles || next.adult != before.adult
    }

    private fun pullWithSession(s: CloudSession): JsonObject {
        val sets = json.parseToJsonElement(Rest.select(s.access_token, "block_sets", "select=id,name,enabled,position,config&order=position"))
        val st = json.parseToJsonElement(Rest.select(s.access_token, "settings", "select=distractions,tracking")).let { (it as? JsonArray)?.firstOrNull() as? JsonObject }
        return buildJsonObject {
            put("block_sets", sets)
            st?.get("distractions")?.let { put("distractions", it) }
            st?.get("tracking")?.let { put("tracking", it) }
        }
    }

    /**
     * While this phone's Strict Mode is locked: everything new is taken, nothing is given up. A
     * profile gone or turned off elsewhere keeps blocking here; a profile keeps every rule it had.
     */
    fun keepWhileLocked(old: List<Profile>, incoming: List<Profile>): List<Profile> {
        val byId = incoming.associateBy { it.id }
        val merged = incoming.map { p ->
            val o = old.firstOrNull { it.id == p.id } ?: return@map p
            val items = (p.items + o.items).groupBy { it::class }.map { (_, list) -> list.reduce(::mergeItems) }
            p.copy(items = items, pausedUntil = if (o.isPaused()) p.pausedUntil else null, conditions = if (o.isPaused()) p.conditions else o.conditions)
        }
        val kept = old.filter { it.id !in byId && it.id != HIDE_ID && !it.isPaused() }
        return merged + kept
    }

    private fun mergeItems(a: Item, b: Item): Item = when {
        a is Item.Keywords && b is Item.Keywords -> a.copy(words = (a.words + b.words).distinct())
        a is Item.Apps && b is Item.Apps -> a.copy(packages = (a.packages + b.packages).distinct())
        a is Item.Websites && b is Item.Websites -> a.copy(entries = (a.entries + b.entries).distinct())
        a is Item.Sections && b is Item.Sections -> a.copy(sections = (a.sections + b.sections).distinctBy { it.sectionId })
        a is Item.Sites && b is Item.Sites -> a.copy(rules = (a.rules + b.rules).distinct())
        a is Item.Channels && b is Item.Channels -> a.copy(names = (a.names + b.names).distinct())
        a is Item.Communities && b is Item.Communities -> a.copy(names = (a.names + b.names).distinct())
        else -> a
    }

    // An account profile, as the phone enforces it -------------------------------------------------

    /** [deviceId]: this phone; a profile meant only for other devices (config.devices) is off here. */
    fun toProfile(b: JsonObject, deviceId: String? = null): Profile? {
        val id = b.str("id") ?: return null
        val cfg = b["config"] as? JsonObject ?: JsonObject(emptyMap())
        val only = (cfg["devices"] as? JsonArray).arr().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
        val elsewhere = only.isNotEmpty() && deviceId !in only
        val rules = (cfg["block"] as? JsonArray).arr().mapNotNull { it as? JsonObject }
            // "Site is pinterest.com AND page has anime": two things at once, only a browser extension can tell.
            .filter { (it["and"] as? JsonArray).isNullOrEmpty() }
        val phone = cfg["phone"] as? JsonObject
        val words = mutableListOf<String>()
        val apps = mutableListOf<String>()
        val sites = mutableListOf<SiteRule>()
        val channels = mutableListOf<String>()
        val communities = mutableListOf<String>()
        for (r in rules) {
            val field = r.str("field") ?: continue
            val op = r.str("op") ?: "contains"
            val value = r.str("value")?.trim().orEmpty()
            if (value.isEmpty()) continue
            when (field) {
                "any", "page", "title" -> if (op == "contains") words += value
                "app" -> if (isPhoneApp(value)) apps += value
                "domain", "url" -> sites += SiteRule(field, op, value)
                "ytChannel" -> {
                    if (!Regex("^UC[\\w-]{20,}$").matches(value)) channels += value.lowercase()
                    r.str("label")?.trim()?.takeIf { it.isNotEmpty() }?.let { channels += it.lowercase() }
                }
                "reddit" -> normReddit(value)?.let { communities += it }
            }
        }
        // Where keywords count (Build 34; the dashboard's "On your phone, look for them in").
        val ka = phone?.get("keywordApps") as? JsonObject
        fun strs(k: String) = (ka?.get(k) as? JsonArray).arr().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
        val targets = KeywordTargets(
            browsersOn = ka?.bool("browsers") != false,
            disabledBrowsers = strs("offBrowsers").toSet(),
            socialOn = ka?.bool("social") != false,
            disabledSocial = strs("offSocial").toSet(),
            customApps = strs("apps").map { it.substringBefore('|') }.filter { it.isNotBlank() }.toSet(),
        )
        val items = buildList {
            // Kept even without words: channel and community names count where keywords do.
            if (words.isNotEmpty() || ka != null) add(Item.Keywords(words.distinct(), targets))
            if (apps.isNotEmpty()) add(Item.Apps(apps.distinct()))
            if (sites.isNotEmpty()) add(Item.Sites(sites))
            if (phone?.bool("allSites") == true) add(Item.Websites(listOf("*")))
            if (channels.isNotEmpty()) add(Item.Channels(channels.distinct()))
            if (communities.isNotEmpty()) add(Item.Communities(communities.distinct()))
            val secs = (phone?.get("sections") as? JsonArray).arr().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
            // A home feed can open messages or your profile instead of the block screen (Build 8's choice, back in 34).
            val instead = phone?.get("feedInstead") as? JsonObject
            if (secs.isNotEmpty()) add(Item.Sections(secs.map { id ->
                SectionRule(id, when ((instead?.get(id) as? JsonPrimitive)?.contentOrNull) { "messages" -> Redirect.OPEN_MESSAGES; "profile" -> Redirect.OPEN_PROFILE; else -> Redirect.BLOCK_SCREEN })
            }))
        }
        val dayFlags = (cfg["days"] as? JsonArray)?.map { (it as? JsonPrimitive)?.booleanOrNull != false }?.takeIf { it.size == 7 } ?: List(7) { true }
        val days = dayFlags.withIndex().filter { it.value }.map { it.index + 1 }.toSet()
        val from = cfg.int("from") ?: 0
        val to = cfg.int("to") ?: 0
        val allowance = cfg.int("allowanceMinutes") ?: 0
        val opens = phone?.int("opens") ?: 0
        val wifi = (phone?.get("wifi") as? JsonArray).arr().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.filter { it.isNotBlank() }.toSet()
        val conditions = buildList {
            if (from != to || days != ALL_DAYS) add(Condition.Time(listOf(TimeRange(from, to)), days))
            if (allowance > 0) add(Condition.UsageLimit(allowance, days = days))
            if (opens > 0) add(Condition.LaunchCount(opens, days = days))
            if (wifi.isNotEmpty()) add(Condition.Wifi(wifi))
        }
        return Profile(
            id = id,
            name = b.str("name").orEmpty().ifBlank { "Profile" },
            mode = if (phone?.bool("allowOnly") == true) Mode.ALLOW_ONLY else Mode.BLOCK,
            items = items,
            conditions = conditions,
            pausedUntil = if (b.bool("enabled") == false || elsewhere) Long.MAX_VALUE else null,
            createdAt = 0,
            updatedAt = 0,
        )
    }

    /** Hide distractions, as far as an Android app can: close Shorts and Reels, switch feeds. */
    fun hideProfile(d: JsonObject?): Profile? {
        if (d == null) return null
        fun on(site: String, key: String): Boolean {
            val s = d[site] as? JsonObject ?: return false
            return s.bool("on") != false && s.bool(key) == true
        }
        val rules = buildList {
            if (on("youtube", "feed")) add(SectionRule("yt_home", Redirect.OPEN_SUBSCRIPTIONS))
            if (on("youtube", "shorts")) add(SectionRule("yt_shorts", Redirect.QUIET_BACK))
            if (on("youtube", "comments")) add(SectionRule("yt_comments", Redirect.QUIET_BACK))
            if (on("instagram", "reels")) add(SectionRule("ig_reels", Redirect.QUIET_BACK))
            if (on("instagram", "explore")) add(SectionRule("ig_explore", Redirect.QUIET_BACK))
            if (on("instagram", "storiesAll")) add(SectionRule("ig_stories", Redirect.QUIET_BACK))
            if (on("instagram", "homeToInbox")) add(SectionRule("ig_home", Redirect.OPEN_MESSAGES))
            if (on("twitter", "following")) add(SectionRule("tw_foryou", Redirect.OPEN_FOLLOWING))
        }
        if (rules.isEmpty()) return null
        return Profile(id = HIDE_ID, name = "Hide distractions", items = listOf(Item.Sections(rules)), createdAt = 0)
    }

    // The phone's own profiles from before Build 26 -> the account ---------------------------------

    private suspend fun migrate(context: Context, store: Store, s: CloudSession) {
        val local = store.current.profiles.filter { p -> p.id != HIDE_ID && p.items.none { it is Item.Sites || it is Item.Channels || it is Item.Communities } }
        if (local.isNotEmpty()) {
            val existing = json.parseToJsonElement(Rest.select(s.access_token, "block_sets", "select=id")).jsonArray.size
            val rows = buildJsonArray { local.forEachIndexed { i, p -> add(toBlockSet(context, p, s.user.id, existing + i)) } }
            Rest.upsert(s.access_token, "block_sets", rows.toString())
        }
        store.updateNow(touch = false) { it.copy(migrated = true) }
    }

    fun toBlockSet(context: Context, p: Profile, userId: String, position: Int): JsonObject {
        val time = p.conditions.filterIsInstance<Condition.Time>().firstOrNull()
        val limit = p.conditions.filterIsInstance<Condition.UsageLimit>().firstOrNull()
        val launch = p.conditions.filterIsInstance<Condition.LaunchCount>().firstOrNull()
        val wifi = p.conditions.filterIsInstance<Condition.Wifi>().firstOrNull()
        val days = time?.days ?: limit?.days ?: ALL_DAYS
        val range = time?.ranges?.firstOrNull()
        val all = p.items.filterIsInstance<Item.Websites>().any { "*" in it.entries }
        val sections = p.items.filterIsInstance<Item.Sections>().flatMap { it.sections.map { s -> s.sectionId } }
        return buildJsonObject {
            put("id", p.id)
            put("user_id", userId)
            put("name", p.name.ifBlank { "Phone profile" })
            put("enabled", !p.isPaused())
            put("position", position)
            putJsonObject("config") {
                putJsonArray("days") { (1..7).forEach { add(JsonPrimitive(it in days)) } }
                put("from", range?.startMinute ?: 0)
                put("to", range?.endMinute ?: 0)
                put("allowanceMinutes", limit?.minutes ?: 0)
                put("resetMinute", 0)
                put("activeOnly", true)
                putJsonArray("allow") {}
                putJsonArray("block") {
                    for (i in p.items) when (i) {
                        is Item.Keywords -> i.words.forEach { w -> add(rule("any", "contains", w)) }
                        is Item.Apps -> i.packages.forEach { pkg -> add(rule("app", "equals", pkg, Apps.label(context, pkg))) }
                        is Item.Websites -> i.entries.filter { it != "*" }.forEach { e ->
                            val v = e.trim().removePrefix("https://").removePrefix("http://").removePrefix("www.").trimEnd('/')
                            add(if ('/' in v) rule("url", "contains", v) else rule("domain", "equals", v))
                        }
                        else -> Unit
                    }
                }
                putJsonObject("phone") {
                    if (sections.isNotEmpty()) putJsonArray("sections") { sections.forEach { add(JsonPrimitive(it)) } }
                    if (all) put("allSites", true)
                    if (launch != null) put("opens", launch.opens)
                    if (wifi != null) putJsonArray("wifi") { wifi.ssids.forEach { add(JsonPrimitive(it)) } }
                    if (p.mode == Mode.ALLOW_ONLY) put("allowOnly", true)
                }
            }
        }
    }

    private fun rule(field: String, op: String, value: String, label: String? = null) = buildJsonObject {
        put("field", field); put("op", op); put("value", value)
        if (label != null && label != value) put("label", label)
    }

    // What the dashboard shows about this phone ------------------------------------------------------

    private fun report(context: Context, cloud: CloudStore, strict: StrictMode, blocks: Map<String, Int>) {
        val meta = meta(context, strict, blocks)
        val sig = meta.toString().hashCode().toString()
        val key = cloud.deviceKey
        val s = cloud.session?.takeIf { it.fresh() }
        // The app list rarely changes: send it when something did, or once an hour.
        if (sig == cloud.reportedSig && System.currentTimeMillis() - cloud.reportedAt < 3_600_000) return
        when {
            key != null -> Rest.anon("/rest/v1/rpc/device_report", buildJsonObject { put("p_device", cloud.deviceId); put("p_key", key); put("p_meta", meta) }.toString())
            s != null -> Rest.patch(s.access_token, "devices", "id=eq.${cloud.deviceId}", buildJsonObject { put("meta", meta) }.toString())
            else -> return
        }
        cloud.reportedSig = sig
        cloud.reportedAt = System.currentTimeMillis()
    }

    private fun meta(context: Context, strict: StrictMode, blocks: Map<String, Int>): JsonObject {
        val weekStart = LocalDate.now().minusDays(6).toString()
        val perProfile = blocks.filterKeys { it.substringBefore('|') >= weekStart }.entries
            .groupBy { it.key.split('|').getOrNull(1).orEmpty() }
            .mapValues { (_, v) -> v.sumOf { it.value } }
            .filterKeys { it.isNotEmpty() }
        val apps = runCatching { Apps.launchable(context) }.getOrDefault(emptyList())
        return buildJsonObject {
            put("hw", UsageSync.hardware()) // how a reinstall finds this device again
            put("apps", buildJsonArray { apps.forEach { a -> add(buildJsonObject { put("pkg", a.pkg); put("label", a.label) }) } })
            putJsonObject("strict") {
                put("on", strict.enabled)
                put("locked", strict.isLocked())
                put("method", methodName(strict.method))
                put("unlockedUntil", strict.unlockedUntil?.takeIf { it > System.currentTimeMillis() })
                put("quickUntil", com.igobyharshy.gatekeeper.strict.StrictModeManager.quickUntil(strict))
            }
            put("blocks", buildJsonObject { perProfile.forEach { (k, v) -> put(k, v) } })
            put("profilesAt", System.currentTimeMillis())
            // From Build 31 the dashboard tells you (and your partners) when this phone goes quiet.
            put("watch", true)
            // The last sync's counts, for checking from the dashboard's side.
            putJsonObject("usageSync") { UsageSync.lastCounts.forEach { (k, v) -> put(k, v) } }
            // How the browsers' pages are read (Build 29 checks): no page text, only how and how many.
            val pages = runCatching { com.igobyharshy.gatekeeper.engine.PageLog.get(context).report(System.currentTimeMillis()) }.getOrDefault(emptyMap())
            putJsonObject("browsers") {
                pages.forEach { (pkg, d) ->
                    putJsonObject(pkg) {
                        d.forEach { (k, v) ->
                            when (v) {
                                null -> put(k, null as String?)
                                is Number -> put(k, v)
                                is List<*> -> put(k, buildJsonArray { v.forEach { add(JsonPrimitive(it.toString())) } })
                                else -> put(k, v.toString())
                            }
                        }
                    }
                }
            }
            // Inside apps (Build 36): moments per part, the last few, and a sample of each part's views
            // (ids and a few texts, never from Messages), to tune the readers. The owner's own data only.
            val apps = runCatching { com.igobyharshy.gatekeeper.engine.InAppLog.get(context).report(System.currentTimeMillis()) }.getOrDefault(emptyMap())
            put("inApps", toJson(apps))
        }
    }

    private fun toJson(v: Any?): JsonElement = when (v) {
        null -> JsonNull
        is JsonElement -> v
        is Number -> JsonPrimitive(v)
        is Boolean -> JsonPrimitive(v)
        is Map<*, *> -> JsonObject(v.entries.associate { (k, x) -> k.toString() to toJson(x) })
        is Iterable<*> -> JsonArray(v.map(::toJson))
        else -> JsonPrimitive(v.toString())
    }

    fun methodName(m: UnlockMethod) = when (m) {
        is UnlockMethod.Cooldown -> "cooldown"
        is UnlockMethod.Timer -> "timer"
        is UnlockMethod.Pin -> "pin"
        UnlockMethod.Charger -> "charger"
        UnlockMethod.Partner -> "partner"
    }

    // Small helpers ----------------------------------------------------------------------------------

    /** An app rule for Android (a package name), not a Windows exe (shared/model.ts isPhoneApp). */
    fun isPhoneApp(v: String) = Regex("^[a-z][\\w]*(\\.[\\w]+)+$", RegexOption.IGNORE_CASE).matches(v) && !v.endsWith(".exe", ignoreCase = true)

    /** "/r/x", "R/x", "reddit.com/u/x", "user/x" -> "r/x" / "u/x" (shared/rules.ts normReddit), lower-cased. */
    fun normReddit(v: String): String? {
        val t = v.trim().replace(Regex("^https?://[^/]*reddit\\.com", RegexOption.IGNORE_CASE), "").trim('/')
        val m = Regex("^(r|u|user)/([\\w-]+)$", RegexOption.IGNORE_CASE).find(t) ?: return null
        return (if (m.groupValues[1].equals("r", true)) "r/" else "u/") + m.groupValues[2].lowercase()
    }

    private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
    private fun JsonObject.bool(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull
    private fun JsonObject.int(k: String) = (this[k] as? JsonPrimitive)?.intOrNull
    private fun JsonArray?.arr(): List<JsonElement> = this ?: emptyList()
}
