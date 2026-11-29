package com.igobyharshy.gatekeeper

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.lifecycleScope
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
        // Send this phone's app time to your account (if signed in on the Dashboard tab).
        lifecycleScope.launch { UsageSync.sync(this@MainActivity) }
    }
}
