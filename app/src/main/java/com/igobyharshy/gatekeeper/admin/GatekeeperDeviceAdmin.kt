package com.igobyharshy.gatekeeper.admin

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import com.igobyharshy.gatekeeper.data.Store

/**
 * Being a device admin means Android won't uninstall Gatekeeper until admin is switched off.
 * While Strict Mode is locked, the Settings guard closes the screen where that switch lives.
 */
class GatekeeperDeviceAdmin : DeviceAdminReceiver() {

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence? =
        if (Store.get(context).current.strict.isLocked()) "Strict Mode is on. Unlock it in Gatekeeper first." else null
}
