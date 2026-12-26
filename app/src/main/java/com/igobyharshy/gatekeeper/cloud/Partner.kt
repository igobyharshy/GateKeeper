package com.igobyharshy.gatekeeper.cloud

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.igobyharshy.gatekeeper.R
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/**
 * Strict Mode a partner unlocks (Build 35).
 * - This phone asks (device_strict_ask): unlock for 15 or 30 minutes, or turn it off. While the ask
 *   waits, the service checks every 15 s what a partner allowed (device_strict_grants) and applies it.
 * - A partner's phone shows each ask waiting for its owner as a notification with Allow / Don't allow
 *   (device_partner_asks every minute, device_strict_answer from the buttons).
 * Network calls: call from a background thread.
 */
object PartnerUnlock {
    private const val CHANNEL = "partner_asks"
    private const val WAIT_MS = 2 * 60 * 60_000L

    /** A partner to choose from: the id of one share with them, and their name. */
    data class Choice(val id: String, val name: String)

    /** This account's partners, one per person; null when it couldn't check. */
    fun partners(context: Context): List<Choice>? {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return null
        return runCatching {
            (Cloud.json.parseToJsonElement(Rest.anon("/rest/v1/rpc/device_partners", buildJsonObject { put("p_device", cloud.deviceId); put("p_key", key) }.toString())) as JsonArray)
                .mapNotNull { e ->
                    val o = e as? JsonObject ?: return@mapNotNull null
                    val id = (o["id"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                    Choice(id, (o["name"] as? JsonPrimitive)?.contentOrNull ?: "Partner")
                }
        }.getOrNull()
    }

    /** Asks the partners chosen in Strict Mode (all of them when none are). Null when asked, else what went wrong (in words). */
    fun ask(context: Context, action: UnlockAction, minutes: Int): String? {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return "Sign in to Gatekeeper on this phone first."
        val chosen = Store.get(context).current.strict.partners
        return try {
            Rest.anon("/rest/v1/rpc/device_strict_ask_to", buildJsonObject {
                put("p_device", cloud.deviceId)
                put("p_key", key)
                put("p_action", if (action == UnlockAction.TURN_OFF) "off" else "unlock")
                put("p_minutes", if (action != UnlockAction.TURN_OFF) JsonPrimitive(minutes) else JsonNull)
                put("p_partners", if (chosen.isEmpty()) JsonNull else JsonArray(chosen.map { JsonPrimitive(it) }))
            }.toString())
            waitingSince(context, System.currentTimeMillis())
            null
        } catch (e: Exception) {
            (e.message ?: "Couldn’t ask").let { m -> if ("partner first" in m) "Add a partner first" else if ("device key" in m) "Sign in to Gatekeeper on this phone first." else "Couldn’t ask. Check the connection." }
        }
    }

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences("partner", Context.MODE_PRIVATE)
    private fun waitingSince(context: Context, t: Long) = prefs(context).edit().putLong("askedAt", t).apply()

    /** An ask of this phone is waiting for an answer. */
    fun waiting(context: Context, now: Long = System.currentTimeMillis()) = now - prefs(context).getLong("askedAt", 0) < WAIT_MS

    /** What a partner allowed: applies it. Returns how many were applied. */
    fun checkGrants(context: Context): Int {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return 0
        val res = runCatching {
            Cloud.json.parseToJsonElement(Rest.anon("/rest/v1/rpc/device_strict_grants", buildJsonObject { put("p_device", cloud.deviceId); put("p_key", key) }.toString())).jsonObject
        }.getOrNull() ?: return 0
        val n = apply(context, res["grants"] as? JsonArray)
        val open = res["open"] as? JsonObject
        val status = (open?.get("status") as? JsonPrimitive)?.contentOrNull
        // Answered (allowed and applied, or declined), or nothing open: stop checking often.
        if (n > 0 || open == null || status == "declined") waitingSince(context, 0)
        return n
    }

    /** Grants from device_strict_grants or device_pull's "strict_grants". */
    fun apply(context: Context, grants: JsonArray?): Int {
        if (grants.isNullOrEmpty()) return 0
        val store = Store.get(context)
        grants.forEach { g ->
            val o = g as? JsonObject ?: return@forEach
            val action = (o["action"] as? JsonPrimitive)?.contentOrNull
            val minutes = (o["minutes"] as? JsonPrimitive)?.intOrNull ?: 15
            store.updateStrict {
                if (action == "off") it.copy(enabled = false, unlockedUntil = null, pending = null)
                else it.copy(unlockedUntil = System.currentTimeMillis() + minutes * 60_000L, pending = null)
            }
        }
        return grants.size
    }

    // A partner's phone ------------------------------------------------------------------------------

    /** Asks waiting for this phone's owner: a notification for each new one. */
    fun checkAsks(context: Context) {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return
        val list = runCatching {
            Cloud.json.parseToJsonElement(Rest.anon("/rest/v1/rpc/device_partner_asks", buildJsonObject { put("p_device", cloud.deviceId); put("p_key", key) }.toString())) as? JsonArray
        }.getOrNull() ?: return
        val p = prefs(context)
        val shown = p.getStringSet("shown", emptySet()).orEmpty()
        val now = list.mapNotNull { it as? JsonObject }
        now.filter { (it["id"] as? JsonPrimitive)?.contentOrNull !in shown }.forEach { notify(context, it) }
        p.edit().putStringSet("shown", (shown + now.mapNotNull { (it["id"] as? JsonPrimitive)?.contentOrNull }).toList().takeLast(50).toSet()).apply()
    }

    private fun notify(context: Context, a: JsonObject) {
        if (!Permissions.granted(context, Permission.NOTIFICATIONS)) return
        val id = (a["id"] as? JsonPrimitive)?.contentOrNull ?: return
        val who = (a["who"] as? JsonPrimitive)?.contentOrNull ?: "Your partner"
        val where = (a["where"] as? JsonPrimitive)?.contentOrNull ?: "a device"
        val off = (a["action"] as? JsonPrimitive)?.contentOrNull == "off"
        val minutes = (a["minutes"] as? JsonPrimitive)?.intOrNull ?: 15
        if (Build.VERSION.SDK_INT >= 26) {
            context.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(NotificationChannel(CHANNEL, "Partners asking to unlock", NotificationManager.IMPORTANCE_HIGH))
        }
        val nid = id.hashCode()
        fun action(yes: Boolean) = PendingIntent.getBroadcast(
            context, nid * 2 + (if (yes) 1 else 0),
            Intent(context, PartnerAskReceiver::class.java).putExtra("id", id).putExtra("yes", yes).putExtra("nid", nid),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(context, nid, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(if (off) "$who asks to turn Strict Mode off" else "$who asks to unlock for $minutes minutes")
            .setContentText("Strict Mode on $where")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .apply { open?.let { setContentIntent(it) } }
            .addAction(0, "Don’t allow", action(false))
            .addAction(0, "Allow", action(true))
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(nid, n) }
    }

    fun answer(context: Context, id: String, yes: Boolean): Boolean {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return false
        return runCatching {
            Rest.anon("/rest/v1/rpc/device_strict_answer", buildJsonObject { put("p_device", cloud.deviceId); put("p_key", key); put("p_id", id); put("p_yes", yes) }.toString())
        }.isSuccess
    }
}

/** The notification's Allow / Don't allow. */
class PartnerAskReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id") ?: return
        val yes = intent.getBooleanExtra("yes", false)
        val nid = intent.getIntExtra("nid", 0)
        val done = goAsync()
        Thread {
            try {
                val ok = PartnerUnlock.answer(context, id, yes)
                val nm = NotificationManagerCompat.from(context)
                if (ok) nm.cancel(nid)
                else runCatching {
                    nm.notify(nid, NotificationCompat.Builder(context, "partner_asks").setSmallIcon(R.drawable.ic_launcher_foreground)
                        .setContentTitle("Couldn’t answer").setContentText("Already answered, or no connection.").setAutoCancel(true).build())
                }
            } finally {
                done.finish()
            }
        }.start()
    }
}
