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

    /** Set by the overlay manager; called on the main thread after every save. */
    @Volatile var onChange: (() -> Unit)? = null

    fun load(context: Context): TimerSettings {
        val p = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        return TimerSettings(
            enabled = p.getBoolean("enabled", false),
            mode = TimerMode.of(p.getString("mode", null)),
            apps = TimerApps.of(p.getString("apps", null)),
            opacityPct = p.getInt("opacity", 85),
            textPct = p.getInt("text", 100),
            format = TimerFormat.of(p.getString("format", null)),
            hideMinutes = p.getInt("hide", 5),
            xDp = p.getInt("x", 16),
            yDp = p.getInt("y", 160),
            hiddenApps = p.getStringSet("hiddenApps", emptySet()) ?: emptySet(),
        ).clamped()
    }

    fun save(context: Context, s: TimerSettings, notify: Boolean = true) {
        val c = s.clamped()
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", c.enabled).putString("mode", c.mode.id).putString("apps", c.apps.id)
            .putInt("opacity", c.opacityPct).putInt("text", c.textPct).putString("format", c.format.id)
            .putInt("hide", c.hideMinutes).putInt("x", c.xDp).putInt("y", c.yDp)
            .putStringSet("hiddenApps", c.hiddenApps).apply()
        if (notify) Handler(Looper.getMainLooper()).post { onChange?.invoke() }
    }

    /** For the web page. [labels] names the hidden apps (package to app name). */
    fun toJson(s: TimerSettings, labels: (String) -> String): String = JSONObject().apply {
        put("enabled", s.enabled); put("mode", s.mode.id); put("apps", s.apps.id)
        put("opacity", s.opacityPct); put("text", s.textPct); put("format", s.format.id); put("hide", s.hideMinutes)
        put("hiddenApps", JSONArray().also { a -> s.hiddenApps.sorted().forEach { a.put(JSONObject().put("pkg", it).put("label", labels(it))) } })
    }.toString()

    /** What the page may change; position and anything it leaves out stay as they are. */
    fun fromJson(json: String, base: TimerSettings): TimerSettings? {
        val o = runCatching { JSONObject(json) }.getOrNull() ?: return null
        val hidden = o.optJSONArray("hiddenApps")?.let { a -> (0 until a.length()).mapNotNull { i -> a.optJSONObject(i)?.optString("pkg")?.takeIf { it.isNotBlank() } }.toSet() }
        return base.copy(
            enabled = if (o.has("enabled")) o.optBoolean("enabled") else base.enabled,
            mode = if (o.has("mode")) TimerMode.of(o.optString("mode")) else base.mode,
            apps = if (o.has("apps")) TimerApps.of(o.optString("apps")) else base.apps,
            opacityPct = o.optInt("opacity", base.opacityPct),
            textPct = o.optInt("text", base.textPct),
            format = if (o.has("format")) TimerFormat.of(o.optString("format")) else base.format,
            hideMinutes = o.optInt("hide", base.hideMinutes),
            hiddenApps = hidden ?: base.hiddenApps,
        ).clamped()
    }
}
