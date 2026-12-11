package com.igobyharshy.gatekeeper.service

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.ConditionEvaluator
import com.igobyharshy.gatekeeper.engine.RuleEngine
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.Permissions

/** Mutes notifications from apps that are blocked right now (setup › Notification access). */
class GatekeeperNotificationListener : NotificationListenerService() {

    private val engine by lazy {
        RuleEngine(
            conditions = ConditionEvaluator(this, UsageTracker(this)),
            guard = SettingsGuard(Apps.label(this, packageName)) { Permissions.granted(this, it) },
            essentials = { Apps.essentials(this) },
            appLabel = { Apps.label(this, it) },
        )
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName || sbn.isOngoing) return
        val state = Store.get(this).current
        if (state.profiles.isEmpty()) return
        if (runCatching { engine.isAppBlocked(sbn.packageName, state) }.getOrDefault(false)) {
            cancelNotification(sbn.key)
        }
    }
}
