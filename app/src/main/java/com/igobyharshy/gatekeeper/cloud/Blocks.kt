package com.igobyharshy.gatekeeper.cloud

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.igobyharshy.gatekeeper.R
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

/**
 * Blocks (Build 37).
 * - Each block screen this phone shows is sent to your account (device_blocked): the dashboard's
 *   Blocked card, and your partners' notices. Kept until sent, so none is lost offline.
 * - On a partner's phone: their partners' blocks as Android notifications (device_partner_blocks),
 *   one per person, when they chose "Phone" in Settings › Notifications.
 * Network calls: call from a background thread.
 */
object BlockReport {
    private const val CHANNEL = "partner_blocks"

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences("blocks", Context.MODE_PRIVATE)

    private fun kindOf(k: BlockReason.Kind) = when (k) {
        BlockReason.Kind.KEYWORD -> "keyword"
        BlockReason.Kind.APP -> "app"
        BlockReason.Kind.WEBSITE -> "site"
        BlockReason.Kind.SECTION -> "section"
        BlockReason.Kind.USAGE_LIMIT -> "limit"
        BlockReason.Kind.LAUNCH_COUNT -> "opens"
        BlockReason.Kind.PROTECTED_SETTING -> "settings"
        BlockReason.Kind.ALLOW_ONLY -> "allow_only"
        BlockReason.Kind.REELS_LIMIT -> "reels"
        BlockReason.Kind.POSTS_LIMIT -> "posts"
        // Reported as the kinds the account already knows.
        BlockReason.Kind.SCROLLS_LIMIT -> "limit"
        BlockReason.Kind.QUICK_BLOCK -> "app"
    }

    /** A block screen was shown now. */
    @Synchronized fun add(context: Context, pkg: String, appName: String, reason: BlockReason) {
        val p = prefs(context)
        val list = pending(context).toMutableList()
        list += buildJsonObject {
            put("id", UUID.randomUUID().toString())
            put("at", System.currentTimeMillis())
            put("kind", kindOf(reason.kind))
            put("what", reason.matched.ifBlank { appName })
            put("app", pkg)
            put("app_name", appName)
            put("profile", reason.profileName)
        }
        p.edit().putString("pending", JsonArray(list.takeLast(300)).toString()).apply()
    }

    private fun pending(context: Context): List<JsonObject> = runCatching {
        (Cloud.json.parseToJsonElement(prefs(context).getString("pending", "[]") ?: "[]") as JsonArray).mapNotNull { it as? JsonObject }
    }.getOrDefault(emptyList())

    fun hasPending(context: Context) = pending(context).isNotEmpty()

    /** Sends what's waiting. */
    fun flush(context: Context) {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return
        val batch = synchronized(this) { pending(context) }
        if (batch.isEmpty()) return
        val ok = runCatching {
            Rest.anon("/rest/v1/rpc/device_blocked", buildJsonObject {
                put("p_device", cloud.deviceId)
                put("p_key", key)
                put("p_events", JsonArray(batch))
            }.toString())
        }.isSuccess
        if (ok) synchronized(this) {
            val sent = batch.mapNotNull { (it["id"] as? JsonPrimitive)?.contentOrNull }.toSet()
            val left = pending(context).filter { (it["id"] as? JsonPrimitive)?.contentOrNull !in sent }
            prefs(context).edit().putString("pending", JsonArray(left).toString()).apply()
        }
    }

    // A partner's phone ------------------------------------------------------------------------------

    /** Partners' blocks since the last check: one notification per person, listing what and when. */
    fun checkPartners(context: Context) {
        val cloud = CloudStore(context)
        val key = cloud.deviceKey ?: return
        val p = prefs(context)
        val since = p.getLong("partnersSince", System.currentTimeMillis() - 10 * 60_000)
        val list = runCatching {
            Cloud.json.parseToJsonElement(Rest.anon("/rest/v1/rpc/device_partner_blocks", buildJsonObject {
                put("p_device", cloud.deviceId)
                put("p_key", key)
                put("p_since", Instant.ofEpochMilli(since).toString())
            }.toString())) as? JsonArray
        }.getOrNull() ?: return
        val events = list.mapNotNull { it as? JsonObject }
        val newest = events.mapNotNull { (it["at"] as? JsonPrimitive)?.contentOrNull?.let { t -> runCatching { java.time.OffsetDateTime.parse(t).toInstant().toEpochMilli() }.getOrNull() } }.maxOrNull()
        if (newest != null) p.edit().putLong("partnersSince", newest).apply()
        else if (!p.contains("partnersSince")) p.edit().putLong("partnersSince", System.currentTimeMillis()).apply()
        if (events.isEmpty() || !Permissions.granted(context, Permission.NOTIFICATIONS)) return
        if (Build.VERSION.SDK_INT >= 26) {
            context.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(NotificationChannel(CHANNEL, "Partners hitting a block", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val fmt = DateTimeFormatter.ofPattern("h:mm a").withZone(ZoneId.systemDefault())
        fun str(o: JsonObject, k: String) = (o[k] as? JsonPrimitive)?.contentOrNull
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(context, 7, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        for ((who, mine) in events.groupBy { str(it, "who") ?: "Your partner" }) {
            val lines = mine.take(6).map { e ->
                val what = str(e, "what") ?: str(e, "app_name") ?: kindLabel(str(e, "kind"))
                val at = str(e, "at")?.let { t -> runCatching { fmt.format(java.time.OffsetDateTime.parse(t)) }.getOrNull() } ?: ""
                "$what · $at"
            }
            val title = if (mine.size == 1) "$who hit a block" else "$who hit a block ${mine.size} times"
            val n = NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentTitle(title)
                .setContentText(lines.first())
                .setStyle(NotificationCompat.InboxStyle().also { s -> lines.forEach(s::addLine) })
                .setCategory(NotificationCompat.CATEGORY_SOCIAL)
                .setAutoCancel(true)
                .apply { open?.let { setContentIntent(it) } }
                .build()
            runCatching { NotificationManagerCompat.from(context).notify(("blocks|$who").hashCode(), n) }
        }
    }

    private fun kindLabel(k: String?) = when (k) {
        "keyword" -> "A keyword"
        "site" -> "A site"
        "section" -> "Part of an app"
        "limit" -> "A time limit"
        "opens" -> "An opens limit"
        "settings" -> "A protected setting"
        else -> "An app"
    }
}
