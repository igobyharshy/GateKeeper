package com.igobyharshy.gatekeeper.strict

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.PendingUnlock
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

    fun turnOn(store: Store) = store.updateStrict {
        val method = when (val m = it.method) {
            is UnlockMethod.Timer -> m.copy(lockedUntil = System.currentTimeMillis() + m.minutes * 60_000L)
            else -> m
        }
        it.copy(enabled = true, method = method, unlockedUntil = null, pending = null)
    }

    fun setMethod(store: Store, method: UnlockMethod) = store.updateStrict { it.copy(method = method) }

    /** First step of every unlock. */
    fun request(context: Context, store: Store, action: UnlockAction): Result {
        val strict = store.current.strict
        val now = System.currentTimeMillis()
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
        if (!s.enabled) return
        val now = System.currentTimeMillis()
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
