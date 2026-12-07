package com.igobyharshy.gatekeeper

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.lifecycleScope
import com.igobyharshy.gatekeeper.cloud.ProfileSync
import com.igobyharshy.gatekeeper.cloud.UsageSync
import com.igobyharshy.gatekeeper.ui.GatekeeperRoot
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import com.igobyharshy.gatekeeper.update.AppUpdater
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        ThemePrefs.load(this)
        enableEdgeToEdge()
        setContent {
            GatekeeperTheme { GatekeeperRoot() }
        }
    }

    override fun onResume() {
        super.onResume()
        AppUpdater.checkSoon(this)
        // Send this phone's app time to your account, and pick up profiles changed elsewhere.
        lifecycleScope.launch {
            UsageSync.sync(this@MainActivity)
            ProfileSync.sync(this@MainActivity)
        }
    }
}
