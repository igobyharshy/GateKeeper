package com.igobyharshy.gatekeeper.focus

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.igobyharshy.gatekeeper.count.Counts
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.util.Apps
import org.json.JSONArray
import org.json.JSONObject

/**
 * While you scroll: this phone's scroll limits, quick blocks and the check (focus/Focus.kt). On the
 * phone only, never synced. Written by the Blocking page (through the app's bridge), the floating
 * timer's menu and the check; read by the service. While Strict Mode is locked only tighter changes
 * are kept ([Focus.tightenOnly]).
 */
object FocusPrefs {
    private const val FILE = "gk_focus"

    /** Called on the main thread after every save (the check, the floating timer, blocking). */
    val listeners = java.util.concurrent.CopyOnWriteArrayList<() -> Unit>()

    @Volatile private var cached: FocusSettings? = null

    fun load(context: Context): FocusSettings = cached ?: read(context).also { cached = it }

    private fun read(context: Context): FocusSettings {
        val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        fun map(key: String): JSONObject = runCatching { JSONObject(p.getString(key, null) ?: "{}") }.getOrDefault(JSONObject())
        val limits = map("limits").let { o -> o.keys().asSequence().associateWith { o.optInt(it) } }
        val blocks = map("blocks").let { o -> o.keys().asSequence().associateWith { o.optLong(it) } }
        return FocusSettings(
            checkOn = p.getBoolean("checkOn", true),
            checkMinutes = p.getInt("checkMinutes", 30),
            checkSkip = p.getStringSet("checkSkip", emptySet())?.toSet() ?: emptySet(),
            // Per-app scroll limits moved into profiles ("Scrolls a day", Build 50): old ones are dropped,
            // so nothing blocks that the page no longer shows.
            limits = if (p.getInt("v", 1) >= 2) limits else emptyMap(),
            blocks = blocks,
        ).clamped().live(System.currentTimeMillis())
    }

    /** Saves [next]; while Strict Mode is locked only what's tighter than now. Returns what was kept. */
    fun save(context: Context, next: FocusSettings): FocusSettings {
        val prev = load(context)
        val locked = Store.get(context).current.strict.isLocked()
        val kept = (if (locked) Focus.tightenOnly(prev, next) else next).clamped().live(System.currentTimeMillis())
        cached = kept
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putBoolean("checkOn", kept.checkOn).putInt("checkMinutes", kept.checkMinutes)
            .putInt("v", 2).putStringSet("checkSkip", kept.checkSkip)
            .putString("limits", JSONObject(kept.limits as Map<*, *>).toString())
            .putString("blocks", JSONObject(kept.blocks as Map<*, *>).toString())
            .apply()
        Handler(Looper.getMainLooper()).post { listeners.forEach { runCatching { it() } } }
        return kept
    }

    /** Blocks [pkg] until [until] (never shortens a block already running). */
    fun block(context: Context, pkg: String, until: Long): FocusSettings {
        val s = load(context)
        return save(context, s.copy(blocks = s.blocks + (pkg to maxOf(until, s.blocks[pkg] ?: 0L))))
    }

    /** Ends a block from the timer or the check early. Refused (nothing changes) while Strict Mode is locked. */
    fun unblock(context: Context, pkg: String): FocusSettings {
        val s = load(context)
        return save(context, s.copy(blocks = s.blocks - pkg))
    }

    // For the Blocking page ----------------------------------------------------------------------

    /**
     * {checkOn, checkMinutes, checkSkip, locked, apps: [{pkg, label, kind, word, used, limit, until, untilWords}]}.
     * The apps: the ones blocked now from the timer or the check, to unblock (scroll limits live in profiles).
     */
    fun toJson(context: Context): String {
        val s = load(context)
        val now = System.currentTimeMillis()
        val counts = Counts.get(context)
        fun used(pkg: String) = counts.todayOf(pkg).let { (r, p, sc) -> Focus.used(pkg, r, p, sc) }
        val set = s.blocks.keys.filter { s.blockedUntil(it, now) != null }.sortedBy { s.blocks[it] }
        val apps = JSONArray()
        for (pkg in set) {
            val kind = Focus.kindFor(pkg)
            val n = used(pkg)
            apps.put(JSONObject().apply {
                put("pkg", pkg); put("label", Apps.label(context, pkg)); put("kind", kind.id)
                put("word", Focus.word(kind, pkg)); put("used", n)
                put("limit", s.limits[pkg] ?: 0)
                s.blockedUntil(pkg, now)?.let { put("until", it); put("untilWords", Focus.untilWords(it, now)) }
            })
        }
        return JSONObject().apply {
            put("checkOn", s.checkOn); put("checkMinutes", s.checkMinutes)
            put("checkSkip", JSONArray().also { a -> s.checkSkip.sorted().forEach(a::put) })
            put("locked", Store.get(context).current.strict.isLocked())
            put("tomorrow", Focus.tomorrow(now))
            put("apps", apps)
        }.toString()
    }

    /**
     * One change from the page: {"checkOn": false}, {"checkMinutes": 45}, {"checkSkip": [...]},
     * {"block": {"pkg": "...", "minutes": 60}} ("minutes": 0 = until tomorrow), {"unblock": "pkg"}.
     * Returns the page's JSON after it.
     */
    fun apply(context: Context, json: String): String {
        val o = runCatching { JSONObject(json) }.getOrNull() ?: return toJson(context)
        var s = load(context)
        val now = System.currentTimeMillis()
        if (o.has("checkOn")) s = s.copy(checkOn = o.optBoolean("checkOn"))
        if (o.has("checkMinutes")) s = s.copy(checkMinutes = o.optInt("checkMinutes", s.checkMinutes))
        o.optJSONArray("checkSkip")?.let { a -> s = s.copy(checkSkip = (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() }.toSet()) }
        o.optJSONObject("block")?.let { b ->
            val pkg = b.optString("pkg").takeIf { it.isNotBlank() } ?: return@let
            val m = b.optInt("minutes", 0)
            val until = if (m > 0) now + m * 60_000L else Focus.tomorrow(now)
            s = s.copy(blocks = s.blocks + (pkg to maxOf(until, s.blocks[pkg] ?: 0L)))
        }
        o.optString("unblock").takeIf { it.isNotBlank() }?.let { pkg -> s = s.copy(blocks = s.blocks - pkg) }
        save(context, s)
        return toJson(context)
    }
}
