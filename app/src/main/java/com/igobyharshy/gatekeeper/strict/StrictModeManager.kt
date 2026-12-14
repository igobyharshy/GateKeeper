package com.igobyharshy.gatekeeper.strict

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.PendingUnlock
import com.igobyharshy.gatekeeper.model.QuickLock
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.model.UnlockMethod
import java.security.MessageDigest

/**
 * Strict Mode rules. The user always picks *what* they want first (unlock for a while, or turn
 * off), then the unlock method decides *when* it happens. A cooldown only runs while its screen
 * stays open: leaving cancels it.
 */
object StrictModeManager {

    sealed interface Result {
        /** Done right away. */
        data object Applied : Result
        /** A cooldown started; the cooldown screen finishes it at [readyAt]. */
        data class Waiting(val readyAt: Long) : Result
        /** Timer method: nothing to do until the timer ends. */
        data class LockedUntil(val time: Long) : Result
        data object NeedsPin : Result
        data object NeedsCharger : Result
        /** A partner decides: ask them (PartnerUnlock.ask). */
        data object AskPartner : Result
    }

    fun turnOn(store: Store) = store.updateStrict { turnedOn(it, System.currentTimeMillis()) }

    /** [strict] turned on at [now] (a Timer starts counting then). Pure, for tests. */
    fun turnedOn(strict: com.igobyharshy.gatekeeper.model.StrictMode, now: Long): com.igobyharshy.gatekeeper.model.StrictMode {
        val method = when (val m = strict.method) {
            is UnlockMethod.Timer -> m.copy(lockedUntil = now + m.minutes * 60_000L)
            else -> m
        }
        return strict.copy(enabled = true, method = method, unlockedUntil = null, pending = null)
    }

    fun setMethod(store: Store, method: UnlockMethod) = store.updateStrict { it.copy(method = method) }

    /** Longest Quick Strict lock, in minutes (24 hours). */
    const val QUICK_MAX = 24 * 60

    /**
     * Quick Strict: lock for [minutes] from now, on top of whatever Strict Mode is doing. It never
     * shortens a lock that's already running, and it ends any unlock in progress.
     */
    fun quickLock(store: Store, minutes: Int, now: Long = System.currentTimeMillis()): Long {
        val mins = minutes.coerceIn(1, QUICK_MAX)
        store.updateStrict { lockedFor(it, mins, now) }
        return maxOf(quickUntil(store.current.strict, now) ?: 0L, now + mins * 60_000L)
    }

    /** [strict] with a Quick Strict lock of [minutes] added (pure, for tests). */
    fun lockedFor(strict: com.igobyharshy.gatekeeper.model.StrictMode, minutes: Int, now: Long): com.igobyharshy.gatekeeper.model.StrictMode {
        val next = QuickLock.of(minutes.coerceIn(1, QUICK_MAX), now)
        val cur = strict.quick?.takeIf { q -> q.active(now) }
        val keep = cur != null && cur.until >= next.until
        return strict.copy(quick = if (keep) cur else next, unlockedUntil = null, pending = null)
    }

    /**
     * Whether a block or wait screen offers Quick Strict: not while Strict Mode is already locked,
     * where it would add nothing. A Quick Strict lock that's running still shows its end time.
     */
    fun quickOffered(strict: com.igobyharshy.gatekeeper.model.StrictMode, now: Long = System.currentTimeMillis()): Boolean =
        !strict.isLocked(now) || strict.quickActive(now)

    /** When the Quick Strict lock ends, or null when none is running. */
    fun quickUntil(strict: com.igobyharshy.gatekeeper.model.StrictMode, now: Long = System.currentTimeMillis()): Long? =
        strict.quick?.takeIf { it.active(now) }?.until

    /** First step of every unlock. */
    fun request(context: Context, store: Store, action: UnlockAction): Result {
        val strict = store.current.strict
        val now = System.currentTimeMillis()
        quickUntil(strict, now)?.let { return Result.LockedUntil(it) }
        return when (val m = strict.method) {
            is UnlockMethod.Cooldown -> {
                val readyAt = now + m.minutes * 60_000L
                store.updateStrict { it.copy(pending = PendingUnlock(action, readyAt)) }
                Result.Waiting(readyAt)
            }
            is UnlockMethod.Timer -> Result.LockedUntil(m.lockedUntil)
            is UnlockMethod.Pin -> Result.NeedsPin
            UnlockMethod.Charger -> if (isCharging(context)) { apply(store, action); Result.Applied } else Result.NeedsCharger
            UnlockMethod.Partner -> Result.AskPartner
        }
    }

    fun cancelPending(store: Store) = store.updateStrict { it.copy(pending = null) }

    fun verifyPin(store: Store, pin: String, action: UnlockAction): Boolean {
        val m = store.current.strict.method as? UnlockMethod.Pin ?: return false
        if (hash(pin) != m.pinHash) return false
        apply(store, action)
        return true
    }

    fun lockNow(store: Store) = store.updateStrict { it.copy(unlockedUntil = null, pending = null) }

    fun apply(store: Store, action: UnlockAction) {
        // Nothing unlocks early during Quick Strict: not a PIN, a cooldown, a charger or a partner.
        if (store.current.strict.quickActive()) return
        val minutes = store.current.settings.unlockAgainMinutes
        store.updateStrict {
            when (action) {
                UnlockAction.UNLOCK_FOR_A_WHILE -> it.copy(unlockedUntil = System.currentTimeMillis() + minutes * 60_000L, pending = null)
                UnlockAction.TURN_OFF -> it.copy(enabled = false, unlockedUntil = null, pending = null)
            }
        }
    }

    /** Called often: ends expired timers and drops cooldowns whose screen was left. */
    fun tick(store: Store, state: AppState = store.current) {
        val s = state.strict
        val now = System.currentTimeMillis()
        // An ended Quick Strict lock just goes away; Strict Mode itself stays as it was.
        if (s.quick != null && !s.quick.active(now)) store.updateStrict { it.copy(quick = null) }
        if (!s.enabled) return
        if (s.timerExpired(now)) {
            store.updateStrict { it.copy(enabled = false, pending = null, unlockedUntil = null) }
            return
        }
        val p = s.pending
        if (p != null && now > p.readyAt + 60_000L) cancelPending(store)
    }

    fun hash(pin: String): String =
        MessageDigest.getInstance("SHA-256").digest("gatekeeper:$pin".toByteArray())
            .joinToString("") { "%02x".format(it) }

    fun isCharging(context: Context): Boolean {
        val status = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            ?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: return false
        return status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
    }
}
