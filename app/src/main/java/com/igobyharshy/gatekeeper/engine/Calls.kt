package com.igobyharshy.gatekeeper.engine

import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.telecom.TelecomManager
import java.io.File
import java.util.concurrent.Executor

/**
 * Calls (Build 31): phone calls and app calls (WhatsApp, Signal, Telegram, Meet…), also with the
 * screen off or locked. A call is the time the phone's audio is in call mode (no permission
 * needed): "in call" is the phone network, "in communication" is an app. Voice typing and
 * assistants use that mode too, so an app's call counts only when it showed a call notification
 * (seen by the accessibility service) and lasted 20 seconds. Kept for a week and sent with the
 * phone's usage as "background" rows.
 */
data class CallSpan(val pkg: String, val start: Long, val end: Long, val phone: Boolean)

class CallLog private constructor(private val file: File, private val context: Context) {
    private var spans: MutableList<CallSpan>? = null
    /** The call going on now: (app, start, phone network?). App unknown until a call notification. */
    private var open: Triple<String?, Long, Boolean>? = null
    private var callApp: Pair<String, Long>? = null
    private var lastVoip: Pair<String, Long>? = null

    private fun load(): MutableList<CallSpan> = spans ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        val l = runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull { line ->
            val p = line.split('\t')
            if (p.size < 4) null else CallSpan(p[0], p[1].toLongOrNull() ?: return@mapNotNull null, p[2].toLongOrNull() ?: return@mapNotNull null, p[3] == "1")
        }.filter { it.end >= cutoff }.toMutableList()
        spans = l
        l
    }

    private fun save(l: List<CallSpan>) = runCatching {
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(l.joinToString("\n") { "${it.pkg}\t${it.start}\t${it.end}\t${if (it.phone) 1 else 0}" })
        tmp.renameTo(file)
    }

    /** An app showed a call notification (ringing, ongoing): it's the one calling. */
    @Synchronized fun callNotification(pkg: String) { callApp = pkg to System.currentTimeMillis() }

    /** An app came to the front: if it's one that makes calls, remember it. */
    @Synchronized fun foreground(pkg: String) { if (pkg in VOIP) lastVoip = pkg to System.currentTimeMillis() }

    /** The audio mode now. Opens or closes the call. */
    @Synchronized fun mode(mode: Int, now: Long = System.currentTimeMillis()) {
        val phone = mode == AudioManager.MODE_IN_CALL || mode == MODE_CALL_SCREENING
        val inCall = phone || mode == AudioManager.MODE_IN_COMMUNICATION || mode == MODE_CALL_REDIRECT || mode == MODE_COMMUNICATION_REDIRECT
        val cur = open
        if (inCall && cur == null) {
            open = Triple(whoCalls(phone, now), now, phone)
        } else if (!inCall && cur != null) {
            close(now)
        }
    }

    private fun close(now: Long) {
        val (p0, start, phone) = open ?: return
        open = null
        val pkg = p0 ?: callApp?.takeIf { it.second >= start - 3 * 60_000 }?.first ?: return
        if (now - start < MIN_MS) return
        val l = load()
        // A call that dropped and came back within 15 seconds is one call.
        val last = l.lastOrNull()
        if (last != null && last.pkg == pkg && start - last.end < 15_000) { l[l.size - 1] = last.copy(end = now); save(l); return }
        l += CallSpan(pkg, start, now, phone)
        l.removeAll { it.end < now - KEEP_MS }
        save(l)
    }

    private fun whoCalls(phone: Boolean, now: Long): String? {
        callApp?.takeIf { now - it.second < 3 * 60_000 }?.let { return it.first }
        if (phone) return dialer()
        return null
    }

    private fun dialer(): String = runCatching {
        (context.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage
    }.getOrNull() ?: "com.android.dialer"

    /** Calls in the last week, the one going on now included (up to now). */
    @Synchronized fun spans(now: Long = System.currentTimeMillis()): List<CallSpan> =
        load().toList() + listOfNotNull(open?.let { (p0, s, ph) ->
            val p = p0 ?: callApp?.takeIf { it.second >= s - 3 * 60_000 }?.first
            p?.let { CallSpan(it, s, now, ph).takeIf { now - s >= MIN_MS } }
        })

    /** Starts listening to the audio mode (Android 12+), or checks it every 15 seconds. */
    fun start(handler: Handler, enabled: () -> Boolean) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val read = { if (enabled()) mode(audio.mode) else synchronized(this) { if (open != null) close(System.currentTimeMillis()) } }
        handler.post(read)
        if (Build.VERSION.SDK_INT >= 31) {
            runCatching { audio.addOnModeChangedListener(Executor { handler.post(it) }) { read() } }
        }
        // Also poll: a missed change (or Android 11 and older) is caught within 15 seconds.
        handler.postDelayed(object : Runnable {
            override fun run() { read(); handler.postDelayed(this, 15_000) }
        }, 15_000)
    }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3600_000
        private const val MIN_MS = 20_000L
        private const val MODE_CALL_SCREENING = 4
        private const val MODE_CALL_REDIRECT = 5
        private const val MODE_COMMUNICATION_REDIRECT = 6

        /** Apps that make calls, to tell who's calling when no call notification was seen. */
        val VOIP = setOf(
            "com.whatsapp", "com.whatsapp.w4b", "org.thoughtcrime.securesms", "org.telegram.messenger", "org.telegram.messenger.web",
            "com.discord", "com.google.android.apps.tachyon", "com.microsoft.teams", "us.zoom.videomeetings", "com.skype.raider",
            "com.facebook.orca", "com.instagram.android", "jp.naver.line.android", "com.viber.voip", "com.google.android.apps.meetings",
            "com.slack", "im.vector.app", "org.thunderdog.challegram", "com.snapchat.android",
        )

        @Volatile private var instance: CallLog? = null
        fun get(context: Context): CallLog = instance ?: synchronized(this) {
            instance ?: CallLog(File(context.applicationContext.filesDir, "calls.tsv"), context.applicationContext).also { instance = it }
        }
    }
}
