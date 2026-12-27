package com.igobyharshy.gatekeeper.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.igobyharshy.gatekeeper.R
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import java.time.LocalDateTime

/** One heads-up per profile per day (or hour) before a usage limit blocks. */
class LimitNotifier(private val context: Context) {

    private val sent = HashSet<String>()

    init {
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = context.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Time limits", NotificationManager.IMPORTANCE_HIGH))
        }
    }

    fun warn(p: Profile, minutesLeft: Long, perHour: Boolean) {
        val now = LocalDateTime.now()
        val key = "${p.id}|${now.toLocalDate()}|${if (perHour) now.hour else ""}"
        if (!sent.add(key)) return
        if (!Permissions.granted(context, Permission.NOTIFICATIONS)) return
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("${p.name} blocks in $minutesLeft min")
            .setContentText(if (perHour) "Your time for this hour is almost up." else "Your time for today is almost up.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(p.id.hashCode(), n) }
    }

    private companion object {
        const val CHANNEL = "limits"
    }
}
