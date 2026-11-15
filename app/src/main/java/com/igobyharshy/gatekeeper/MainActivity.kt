package com.igobyharshy.gatekeeper

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.igobyharshy.gatekeeper.ui.GatekeeperRoot
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            GatekeeperTheme { GatekeeperRoot() }
        }
    }
}
