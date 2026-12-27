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
        // A newer build? The dashboard offers it (web/src/update.tsx). After allowing installs, it goes on.
        com.igobyharshy.gatekeeper.update.AppUpdate.resume(this)
        // Send this phone's app time to your account, and pick up profiles changed elsewhere.
        lifecycleScope.launch {
            UsageSync.sync(this@MainActivity)
            ProfileSync.sync(this@MainActivity)
        }
    }
}
