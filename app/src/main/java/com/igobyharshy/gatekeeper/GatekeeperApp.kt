package com.igobyharshy.gatekeeper

import android.app.Application
import android.provider.Settings
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.LockClock

class GatekeeperApp : Application() {
    override fun onCreate() {
        super.onCreate()
        LockClock.bootCount = runCatching { Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT) }.getOrDefault(-1)
        Store.get(this) // warm up the state so the accessibility service never waits
    }
}
