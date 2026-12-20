package com.igobyharshy.gatekeeper.timer

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject

/**
 * The floating timer's settings, on this phone only (they never sync). Read and written by the web
 * settings page through the bridge, and read by the overlay.
 */
object TimerPrefs {
    private const val FILE = "gk_floating_timer"

    /**
     * 2 (17 Dec 2026): "In which apps" defaults to every app. Before, every save also stored the old
     * default ("Apps with a limit") whether or not it was chosen, so a stored "limited" from before
     * is read as never chosen.
     */
    private const val VERSION = 2

    /** Set by the overlay manager; called on the main thread after every save. */
    @Volatile var onChange: (() -> Unit)? = null

    /** Set by the overlay manager: shows the timer for a few seconds wherever you are ("Show it now"). */
    @Volatile var onPreview: (() -> Unit)? = null

    fun load(context: Context): TimerSettings {
        val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        val v = p.getInt("v", 1)
        val stored = p.getString("apps", null).let { if (v < 2 && it == TimerApps.LIMITED.id) null else it }
        val hidden = p.getStringSet("hiddenApps", emptySet())?.toSet() ?: emptySet()
        // "Every app" with apps switched off is "Every app except" (Build 50).
        val apps = if (TimerApps.of(stored) == TimerApps.ALL && hidden.isNotEmpty()) TimerApps.EXCEPT.id else stored
        return TimerSettings(
            // On for a phone that never chose (Build 47): the flow timer is how the check and limits show.
            enabled = p.getBoolean("enabled", !p.contains("v")),
            mode = TimerMode.of(p.getString("mode", null)),
            apps = TimerApps.of(apps),
            opacityPct = p.getInt("opacity", 85),
            textPct = p.getInt("text", 100),
            format = TimerFormat.of(p.getString("format", null)),
            hideMinutes = p.getInt("hide", 5),
            xDp = p.getInt("x", 16),
            yDp = p.getInt("y", 160),
            hiddenApps = hidden,
            onlyApps = p.getStringSet("onlyApps", emptySet())?.toSet() ?: emptySet(),
        ).clamped()
    }

    fun save(context: Context, s: TimerSettings, notify: Boolean = true) {
        val c = s.clamped()
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putInt("v", VERSION)
            .putBoolean("enabled", c.enabled).putString("mode", c.mode.id).putString("apps", c.apps.id)
            .putInt("opacity", c.opacityPct).putInt("text", c.textPct).putString("format", c.format.id)
            .putInt("hide", c.hideMinutes).putInt("x", c.xDp).putInt("y", c.yDp)
            .putStringSet("hiddenApps", c.hiddenApps).putStringSet("onlyApps", c.onlyApps).apply()
        if (notify) Handler(Looper.getMainLooper()).post { onChange?.invoke() }
    }

    /** For the web page: the settings, and what the timer did in the last app it saw ([last]). */
    fun toJson(s: TimerSettings, last: TimerStatus.Last?, labels: (String) -> String): String = JSONObject().apply {
        put("enabled", s.enabled); put("mode", s.mode.id); put("apps", s.apps.id)
        put("opacity", s.opacityPct); put("text", s.textPct); put("format", s.format.id); put("hide", s.hideMinutes)
        put("hiddenApps", JSONArray().also { a -> s.hiddenApps.sorted().forEach { a.put(it) } })
        put("onlyApps", JSONArray().also { a -> s.onlyApps.sorted().forEach { a.put(it) } })
        if (last != null) put("last", JSONObject().put("pkg", last.pkg).put("app", labels(last.pkg)).put("why", last.why.id).put("at", last.at))
    }.toString()

    /** A list of packages, as plain strings or as {pkg} objects (older pages). */
    private fun pkgs(a: JSONArray?): Set<String>? = a?.let {
        (0 until it.length()).mapNotNull { i -> (it.optJSONObject(i)?.optString("pkg") ?: it.optString(i)).takeIf { p -> p.isNotBlank() } }.toSet()
    }

    /** What the page may change; position and anything it leaves out stay as they are. */
    fun fromJson(json: String, base: TimerSettings): TimerSettings? {
        val o = runCatching { JSONObject(json) }.getOrNull() ?: return null
        return base.copy(
            enabled = if (o.has("enabled")) o.optBoolean("enabled") else base.enabled,
            mode = if (o.has("mode")) TimerMode.of(o.optString("mode")) else base.mode,
            apps = if (o.has("apps")) TimerApps.of(o.optString("apps")) else base.apps,
            opacityPct = o.optInt("opacity", base.opacityPct),
            textPct = o.optInt("text", base.textPct),
            format = if (o.has("format")) TimerFormat.of(o.optString("format")) else base.format,
            hideMinutes = o.optInt("hide", base.hideMinutes),
            hiddenApps = pkgs(o.optJSONArray("hiddenApps")) ?: base.hiddenApps,
            onlyApps = pkgs(o.optJSONArray("onlyApps")) ?: base.onlyApps,
        ).clamped()
    }
}

/** What the timer last decided in an app (not Gatekeeper, the launcher or a keyboard), for the settings page. */
object TimerStatus {
    data class Last(val pkg: String, val why: TimerLogic.Why, val at: Long)

    @Volatile var last: Last? = null
}
