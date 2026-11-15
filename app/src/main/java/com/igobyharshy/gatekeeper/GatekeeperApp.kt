package com.igobyharshy.gatekeeper

import android.app.Application
import com.igobyharshy.gatekeeper.data.Store

class GatekeeperApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Store.get(this) // warm up the state so the accessibility service never waits
    }
}
