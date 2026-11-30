package com.igobyharshy.gatekeeper.cloud

import android.content.Context
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.util.Apps
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.time.LocalDate

/** One row of `phone_profiles`, as this phone reads it. */
@Serializable
data class RemoteProfile(
    val id: String,
    val data: JsonObject? = null,
    val position: Int = 0,
    val updated_ms: Long = 0,
    val updated_by: String = "phone",
    val deleted: Boolean = false,
)

/** A browser profile (`block_sets`), shown in the phone's Profiles tab. */
@Serializable
data class BrowserProfile(
    val id: String,
    val name: String = "",
    val enabled: Boolean = true,
    val position: Int = 0,
    val config: BrowserConfig? = null,
) {
    val cfg: BrowserConfig get() = config ?: BrowserConfig()
}

@Serializable
data class BrowserRule(val field: String = "any", val op: String = "contains", val value: String = "", val and: List<BrowserRule> = emptyList())

@Serializable
data class BrowserConfig(
    val days: List<Boolean> = List(7) { true },
    val from: Int = 0,
    val to: Int = 0,
    val allowanceMinutes: Int = 0,
    val block: List<BrowserRule> = emptyList(),
)

/** The computers' Strict Mode (`settings.strict`), as far as the phone shows it. */
@Serializable
data class PcStrict(
    val enabled: Boolean = false,
    val method: String? = null,
    val unlockedUntil: Long? = null,
    val lockedUntil: Long? = null,
    /** Worked out by the server (schedule, unlocks), not stored in settings. */
    val locked: Boolean = false,
)

/** What the phone knows about the rest of the account, kept for offline use. */
data class Remote(
    val browserProfiles: List<BrowserProfile> = emptyList(),
    val pcStrict: PcStrict? = null,
    /** When this was last read (ms); 0 = never. */
    val at: Long = 0,
)

/**
 * Keeps this phone's profiles in `phone_profiles`, so they can be seen and edited on the web.
 *
 * - Pull: edits made on the web (`updated_by = 'web'`) that are newer than the phone's copy are
 *   applied. While this phone's Strict Mode is locked only brand-new profiles are taken; edits and
 *   deletes from the web are ignored, and the phone's own copy is pushed back over them.
 * - Push: every profile whose row differs is upserted as `updated_by = 'phone'`; rows for profiles
 *   gone from the phone are marked deleted.
 *
 * It also tells the dashboard about the phone (`devices.meta`) and reads the browser profiles and
 * the computers' Strict Mode for the native screens. Runs only while the web session is fresh: the
 * web app refreshes tokens, the phone never does.
 */
object ProfileSync {
    /** "Paused until resumed" on the wire: a JS number can't hold Long.MAX_VALUE exactly. */
    const val PAUSED_FOREVER = 4_000_000_000_000_000L

    private val mutex = Mutex()
    private val json = Store.json
    /** For rows written by other clients: a null where the phone expects a value means "default". */
    @OptIn(kotlinx.serialization.ExperimentalSerializationApi::class)
    private val lenient = Json(Store.json) { coerceInputValues = true }
    @Volatile private var flow: MutableStateFlow<Remote>? = null

    private fun flow(context: Context): MutableStateFlow<Remote> =
        flow ?: synchronized(this) { flow ?: MutableStateFlow(loadCache(context)).also { flow = it } }

    /** Browser profiles and the computers' Strict Mode, from the last sync (or the cache). */
    fun remote(context: Context): StateFlow<Remote> = flow(context).asStateFlow()

    /** Screenshot tests show sample browser profiles with this. */
    internal fun showForTest(context: Context, r: Remote) {
        flow(context).value = r
    }

    /** Returns true when something on the phone or the server changed. */
    suspend fun sync(context: Context): Boolean = withContext(Dispatchers.IO) {
        mutex.withLock {
            val cloud = CloudStore(context)
            val s = cloud.session ?: return@withLock false
            if (!s.fresh()) return@withLock false
            runCatching { run(context, cloud, s) }
                .onFailure { cloud.lastError = it.message }
                .getOrDefault(false)
        }
    }

    private suspend fun run(context: Context, cloud: CloudStore, s: CloudSession): Boolean {
        val token = s.access_token
        val device = cloud.deviceId
        if (!cloud.registered) UsageSync.register(context, cloud, s)
        val store = Store.get(context)

        val rows = lenient.decodeFromString(
            ListSerializer(RemoteProfile.serializer()),
            Rest.select(token, "phone_profiles", "select=id,data,position,updated_ms,updated_by,deleted&device_id=eq.$device"),
        ).associateBy { it.id }
        val pushed = loadPushed(cloud)

        // Pull ---------------------------------------------------------------------------------
        val before = store.current.profiles
        val state = store.updateNow(touch = false) { st ->
            val locked = st.strict.isLocked()
            val out = st.profiles.map { p ->
                // Profiles from before Build 8 have no time yet; their creation time is the best guess.
                if (p.updatedAt == 0L) p.copy(updatedAt = p.createdAt) else p
            }.toMutableList()
            val byId = out.associateBy { it.id }
            rows.values.filter { it.updated_by == "web" }.sortedBy { it.position }.forEach { r ->
                val local = byId[r.id]
                when {
                    r.deleted -> if (local != null && !locked && r.updated_ms > local.updatedAt) out.removeAll { it.id == r.id }
                    local == null -> {
                        val seen = pushed[r.id]
                        // New on the web, or edited there after this phone last sent it.
                        val take = seen == null || (r.updated_ms > seen && !locked)
                        if (take) fromWire(r)?.let { out += it }
                    }
                    r.updated_ms > local.updatedAt && !locked -> {
                        val p = fromWire(r)
                        val i = out.indexOfFirst { it.id == r.id }
                        if (p != null && i >= 0) out[i] = p
                    }
                }
            }
            if (out == st.profiles) st else st.copy(profiles = out)
        }
        val pulled = state.profiles != before

        // Push ---------------------------------------------------------------------------------
        val profiles = state.profiles
        val changed = profiles.withIndex().filter { (i, p) ->
            val r = rows[p.id]
            r == null || r.deleted || r.updated_ms != p.updatedAt || r.position != i
        }
        if (changed.isNotEmpty()) {
            val body = buildJsonArray {
                changed.forEach { (i, p) ->
                    add(
                        buildJsonObject {
                            put("device_id", device)
                            put("id", p.id)
                            put("user_id", s.user.id)
                            put("data", toWire(p))
                            put("position", i)
                            put("updated_ms", p.updatedAt)
                            put("updated_by", "phone")
                            put("deleted", false)
                        },
                    )
                }
            }
            Rest.upsert(token, "phone_profiles", body.toString())
        }
        val local = profiles.map { it.id }.toSet()
        val gone = rows.values.filter { !it.deleted && it.id !in local }
        if (gone.isNotEmpty()) {
            val ids = gone.joinToString(",") { "\"${it.id.replace("\"", "")}\"" }
            Rest.patch(
                token, "phone_profiles", "device_id=eq.$device&id=in.($ids)",
                buildJsonObject {
                    put("deleted", true)
                    put("updated_by", "phone")
                    put("updated_ms", System.currentTimeMillis())
                }.toString(),
            )
        }
        savePushed(cloud, profiles.associate { it.id to it.updatedAt })

        // What the dashboard shows about this phone ----------------------------------------------
        Rest.patch(token, "devices", "id=eq.$device", buildJsonObject { put("meta", meta(context, state.strict, state.stats.blocks)) }.toString())

        // The rest of the account, for the native screens ------------------------------------------
        val browser = runCatching {
            lenient.decodeFromString(ListSerializer(BrowserProfile.serializer()), Rest.select(token, "block_sets", "select=id,name,enabled,position,config&order=position"))
        }.getOrNull()
        val pc = runCatching {
            val raw = Rest.select(token, "settings", "select=strict")
            val obj = json.parseToJsonElement(raw).let { (it as? JsonArray)?.firstOrNull() as? JsonObject }?.get("strict") as? JsonObject
            val locked = Rest.call("POST", "/rest/v1/rpc/strict_locked", token, "{}").trim() == "true"
            (obj?.let { lenient.decodeFromJsonElement(PcStrict.serializer(), it) } ?: PcStrict()).copy(locked = locked)
        }.getOrNull()
        val prev = flow(context).value
        val next = Remote(browser ?: prev.browserProfiles, pc ?: prev.pcStrict, System.currentTimeMillis())
        flow(context).value = next
        saveCache(context, next)

        return pulled || changed.isNotEmpty() || gone.isNotEmpty() || next.browserProfiles != prev.browserProfiles
    }

    /** Turns a browser profile on or off (the database refuses turning one off while the PC is locked). */
    suspend fun setBrowserProfile(context: Context, id: String, enabled: Boolean): Boolean = withContext(Dispatchers.IO) {
        val s = CloudStore(context).session?.takeIf { it.fresh() } ?: return@withContext false
        val ok = runCatching {
            Rest.patch(s.access_token, "block_sets", "id=eq.$id", buildJsonObject { put("enabled", enabled) }.toString())
        }.isSuccess
        if (ok) {
            val prev = flow(context).value
            val next = prev.copy(browserProfiles = prev.browserProfiles.map { if (it.id == id) it.copy(enabled = enabled) else it })
            flow(context).value = next
            saveCache(context, next)
        }
        ok
    }

    // Wire format ----------------------------------------------------------------------------

    fun toWire(p: Profile): JsonElement {
        val o = json.encodeToJsonElement(Profile.serializer(), p).jsonObject
        val paused = p.pausedUntil
        return if (paused != null && paused >= PAUSED_FOREVER) JsonObject(o + ("pausedUntil" to JsonPrimitive(PAUSED_FOREVER))) else o
    }

    fun fromWire(r: RemoteProfile): Profile? {
        val data = r.data ?: return null
        val paused = (data["pausedUntil"] as? JsonPrimitive)?.longOrNull
        val fixed = JsonObject(
            data + mapOf(
                "id" to JsonPrimitive(r.id),
                "pausedUntil" to if (paused == null) JsonNull else JsonPrimitive(if (paused >= PAUSED_FOREVER) Long.MAX_VALUE else paused),
            ),
        )
        return runCatching { json.decodeFromJsonElement(Profile.serializer(), fixed) }.getOrNull()?.copy(updatedAt = r.updated_ms)
    }

    private fun meta(context: Context, strict: StrictMode, blocks: Map<String, Int>): JsonObject {
        val weekStart = LocalDate.now().minusDays(6).toString()
        val perProfile = blocks.filterKeys { it.substringBefore('|') >= weekStart }.entries
            .groupBy { it.key.split('|').getOrNull(1).orEmpty() }
            .mapValues { (_, v) -> v.sumOf { it.value } }
            .filterKeys { it.isNotEmpty() }
        val apps = runCatching { Apps.launchable(context) }.getOrDefault(emptyList())
        return buildJsonObject {
            put("apps", buildJsonArray { apps.forEach { a -> add(buildJsonObject { put("pkg", a.pkg); put("label", a.label) }) } })
            put(
                "strict",
                buildJsonObject {
                    put("on", strict.enabled)
                    put("locked", strict.isLocked())
                    put("method", methodName(strict.method))
                    put("unlockedUntil", strict.unlockedUntil?.takeIf { it > System.currentTimeMillis() })
                },
            )
            put("blocks", buildJsonObject { perProfile.forEach { (k, v) -> put(k, v) } })
            put("profilesAt", System.currentTimeMillis())
        }
    }

    private fun methodName(m: UnlockMethod) = when (m) {
        is UnlockMethod.Cooldown -> "cooldown"
        is UnlockMethod.Timer -> "timer"
        is UnlockMethod.Pin -> "pin"
        UnlockMethod.Charger -> "charger"
    }

    // Prefs ------------------------------------------------------------------------------------

    private val pushedSer = MapSerializer(String.serializer(), Long.serializer())

    /** Profile id -> the updatedAt this phone last sent. */
    private fun loadPushed(cloud: CloudStore): Map<String, Long> =
        cloud.profileSync?.let { runCatching { json.decodeFromString(pushedSer, it) }.getOrNull() } ?: emptyMap()

    private fun savePushed(cloud: CloudStore, map: Map<String, Long>) {
        cloud.profileSync = json.encodeToString(pushedSer, map)
    }

    private fun loadCache(context: Context): Remote {
        val prefs = context.applicationContext.getSharedPreferences("cloud", Context.MODE_PRIVATE)
        val browser = prefs.getString("browserProfiles", null)?.let { runCatching { json.decodeFromString(ListSerializer(BrowserProfile.serializer()), it) }.getOrNull() }
        val pc = prefs.getString("pcStrict", null)?.let { runCatching { json.decodeFromString(PcStrict.serializer(), it) }.getOrNull() }
        return Remote(browser ?: emptyList(), pc, prefs.getLong("remoteAt", 0))
    }

    private fun saveCache(context: Context, r: Remote) {
        context.applicationContext.getSharedPreferences("cloud", Context.MODE_PRIVATE).edit()
            .putString("browserProfiles", json.encodeToString(ListSerializer(BrowserProfile.serializer()), r.browserProfiles))
            .putString("pcStrict", r.pcStrict?.let { json.encodeToString(PcStrict.serializer(), it) })
            .putLong("remoteAt", r.at)
            .apply()
    }
}
