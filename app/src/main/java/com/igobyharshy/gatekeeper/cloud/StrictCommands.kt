package com.igobyharshy.gatekeeper.cloud

import android.content.Context
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.StrictHours
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Strict Mode changes sent to this phone from a computer (strict_phone_send), picked up with each
 * pull and handed out once. They only ever tighten: turn it on, lock it now, or Quick Strict.
 * Nothing sent from elsewhere unlocks this phone or turns its Strict Mode off.
 */
object StrictCommands {
    private const val MAX_COOLDOWN = 24 * 60
    private const val MAX_TIMER = 7 * 24 * 60

    fun apply(context: Context, list: JsonArray?): Int {
        if (list.isNullOrEmpty()) return 0
        val store = Store.get(context)
        list.forEach { e -> (e as? JsonObject)?.let { o -> store.updateStrict { apply(it, o, System.currentTimeMillis()) } } }
        return list.size
    }

    /** [s] after one command. Pure, for tests. */
    fun apply(s: StrictMode, o: JsonObject, now: Long): StrictMode = when (o.str("action")) {
        "lock" -> if (s.enabled) s.copy(unlockedUntil = null, pending = null) else s
        "quick" -> StrictModeManager.lockedFor(s, o.int("minutes") ?: 15, now)
        // Already on: it only locks. Off: the method and hours chosen on the computer, then on.
        "on" -> if (s.enabled) s.copy(unlockedUntil = null, pending = null) else StrictModeManager.turnedOn(withConfig(s, o["config"] as? JsonObject), now)
        else -> s
    }

    private fun withConfig(s: StrictMode, c: JsonObject?): StrictMode {
        if (c == null) return s
        val m = c["method"] as? JsonObject
        val method = when (m?.str("type")) {
            "cooldown" -> UnlockMethod.Cooldown((m?.int("minutes") ?: 15).coerceIn(1, MAX_COOLDOWN))
            "timer" -> UnlockMethod.Timer(minutes = (m?.int("minutes") ?: 120).coerceIn(1, MAX_TIMER))
            "charger" -> UnlockMethod.Charger
            "partner" -> UnlockMethod.Partner
            else -> s.method // a PIN is only ever chosen on the phone
        }
        val h = c["schedule"] as? JsonObject
        val hours = if (h == null) s.hours else {
            val days = (h["days"] as? JsonArray)?.mapIndexedNotNull { i, d -> if ((d as? JsonPrimitive)?.booleanOrNull == true) i + 1 else null }?.toSet()
            StrictHours(
                on = (h["on"] as? JsonPrimitive)?.booleanOrNull == true,
                days = days?.takeIf { it.isNotEmpty() } ?: s.hours.days,
                from = (h.int("from") ?: s.hours.from).coerceIn(0, 1439),
                to = (h.int("to") ?: s.hours.to).coerceIn(0, 1439),
            )
        }
        return s.copy(method = method, hours = hours)
    }

    private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
    private fun JsonObject.int(k: String) = (this[k] as? JsonPrimitive)?.intOrNull
}
