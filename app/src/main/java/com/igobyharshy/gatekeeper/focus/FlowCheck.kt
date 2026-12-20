package com.igobyharshy.gatekeeper.focus

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import com.igobyharshy.gatekeeper.engine.InApp
import com.igobyharshy.gatekeeper.util.Apps

/**
 * The check (Build 47): after every 30 minutes (Blocking → While you scroll) in the same app it asks
 * "Keep going?" ([onDue]); the answer comes back through [answer]. Looks every 15 s while the
 * screen is on; nothing else runs. Main thread only.
 */
class FlowCheck(
    private val service: AccessibilityService,
    /** Ask now: [pkg] has been in front for [minutes] without a break. Returns false when it can't show right now. */
    private val onDue: (pkg: String, minutes: Int) -> Boolean,
) {
    enum class Answer { CLOSE, MORE_5, MORE_15, BLOCK }

    private val main = Handler(Looper.getMainLooper())
    private val sessions = FlowSessions()
    private var pkg: String? = null
    private var asking: String? = null
    private var essentials: Set<String> = emptySet()
    private var essentialsAt = 0L
    private var running = false

    private val tick = object : Runnable {
        override fun run() {
            if (!running) return
            runCatching { look() }
            main.postDelayed(this, TICK_MS)
        }
    }

    private val changed: () -> Unit = { every() }

    fun start() { running = true; main.postDelayed(tick, TICK_MS); FocusPrefs.listeners += changed }
    fun stop() { running = false; main.removeCallbacks(tick); FocusPrefs.listeners -= changed }

    /** The app in front changed (a window-state event). Keyboards and the shade don't count. */
    fun onForeground(p: String) {
        if (InApp.appOf(p) == null && p != service.packageName && !p.contains("launcher")) return
        pkg = p
        runCatching { look() }
    }

    /** How far [p] is into its time before the check, 0..1 and past 1 once asked; null when the check is off there. */
    fun progress(p: String, now: Long = System.currentTimeMillis()): Float? {
        val s = FocusPrefs.load(service)
        if (!Focus.checks(s, p, service.packageName) || p in essentials()) return null
        val ses = sessions.get(p) ?: return 0f
        if (now - ses.lastSeen > FlowSessions.GRACE_MS) return 0f
        return (now - ses.start).toFloat() / (s.checkMinutes * 60_000f)
    }

    /** Minutes [p] has been in front without a break (0 when it hasn't). */
    fun minutes(p: String, now: Long = System.currentTimeMillis()): Int =
        sessions.get(p)?.takeIf { now - it.lastSeen <= FlowSessions.GRACE_MS }?.let { ((now - it.start) / 60_000).toInt() } ?: 0

    fun answer(p: String, a: Answer) {
        val now = System.currentTimeMillis()
        asking = null
        when (a) {
            Answer.MORE_5 -> sessions.snooze(p, now, 5 * 60_000L)
            Answer.MORE_15 -> sessions.snooze(p, now, 15 * 60_000L)
            Answer.CLOSE, Answer.BLOCK -> sessions.end(p)
        }
    }

    private fun every() {
        val s = FocusPrefs.load(service)
        sessions.every(s.checkMinutes * 60_000L)
    }

    private fun look() {
        val p = pkg ?: return
        if (asking != null) return
        val power = service.getSystemService(PowerManager::class.java)
        if (power?.isInteractive == false) return
        if (service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
        val s = FocusPrefs.load(service)
        if (!Focus.checks(s, p, service.packageName) || p in essentials()) return
        val now = System.currentTimeMillis()
        val ses = sessions.seen(p, now, s.checkMinutes * 60_000L)
        if (now < ses.due) return
        val minutes = ((now - ses.start) / 60_000).toInt()
        asking = p
        if (!onDue(p, minutes)) {
            // Something else is on screen (a block screen): ask at the next look.
            asking = null
        }
    }

    private fun essentials(): Set<String> {
        val now = SystemClock.uptimeMillis()
        if (essentials.isEmpty() || now - essentialsAt > 60_000) {
            essentials = runCatching { Apps.essentials(service) }.getOrDefault(emptySet())
            essentialsAt = now
        }
        return essentials
    }

    private companion object { const val TICK_MS = 15_000L }
}
