@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.block

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.ui.components.InfoRow
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme
import kotlinx.coroutines.delay

/** Full-screen block screen. Close unlocks after the countdown set in Settings › Block screen. */
class BlockActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val reason = intent.getStringExtra(EXTRA_REASON)
            ?.let { runCatching { Store.json.decodeFromString(BlockReason.serializer(), it) }.getOrNull() }
        val seconds = intent.getIntExtra(EXTRA_SECONDS, 10)
        val settings = Store.get(this).current.settings

        // Back does nothing while the countdown runs; Close is the only way out.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = Unit
        })

        setContent {
            GatekeeperTheme {
                BlockScreen(
                    headline = settings.blockHeadline,
                    reason = reason,
                    showWhy = settings.showWhy,
                    seconds = seconds,
                    onClose = ::close,
                )
            }
        }
    }

    private fun close() {
        startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finishAndRemoveTask()
    }

    companion object {
        private const val EXTRA_REASON = "reason"
        private const val EXTRA_SECONDS = "seconds"

        fun show(context: Context, reason: BlockReason, seconds: Int) {
            val i = Intent(context, BlockActivity::class.java)
                .putExtra(EXTRA_REASON, Store.json.encodeToString(BlockReason.serializer(), reason))
                .putExtra(EXTRA_SECONDS, seconds)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION)
            context.startActivity(i)
        }
    }
}

@Composable
private fun BlockScreen(headline: String, reason: BlockReason?, showWhy: Boolean, seconds: Int, onClose: () -> Unit) {
    var left by remember { mutableIntStateOf(seconds.coerceAtLeast(0)) }
    var whyOpen by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        while (left > 0) { delay(1000); left-- }
    }

    Box(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
            .systemBarsPadding()
            .padding(24.dp),
    ) {
        Column(
            Modifier.align(Alignment.Center).fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(
                Modifier.size(96.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Outlined.Shield, null, Modifier.size(44.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            Text(headline, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
            if (reason != null) {
                Text(
                    reason.where,
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
        }

        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
            if (showWhy && reason != null) {
                TextButton(onClick = { whyOpen = true }) {
                    Icon(Icons.Outlined.Info, null, Modifier.size(18.dp))
                    Spacer(Modifier.size(8.dp))
                    Text("Why was this blocked?")
                }
                Spacer(Modifier.height(8.dp))
            }
            if (left > 0) {
                LinearProgressIndicator(
                    progress = { 1f - left.toFloat() / seconds.coerceAtLeast(1) },
                    modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                )
            }
            Button(onClick = onClose, enabled = left == 0, modifier = Modifier.fillMaxWidth().height(56.dp)) {
                Text(if (left > 0) "Close in $left" else "Close")
            }
        }
    }

    if (whyOpen && reason != null) {
        // Info only: no actions here, by design.
        ModalBottomSheet(onDismissRequest = { whyOpen = false }) {
            Column(Modifier.padding(horizontal = 24.dp).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Why was this blocked?", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(bottom = 12.dp))
                InfoRow("Profile", reason.profileName)
                InfoRow(kindLabel(reason.kind), reason.matched)
                InfoRow("Where", reason.where)
            }
        }
    }
}

private fun kindLabel(kind: BlockReason.Kind) = when (kind) {
    BlockReason.Kind.KEYWORD -> "Keyword"
    BlockReason.Kind.APP -> "App"
    BlockReason.Kind.WEBSITE -> "Website"
    BlockReason.Kind.SECTION -> "Section"
    BlockReason.Kind.USAGE_LIMIT -> "Usage limit reached"
    BlockReason.Kind.LAUNCH_COUNT -> "Launch limit reached"
    BlockReason.Kind.PROTECTED_SETTING -> "Protected screen"
    BlockReason.Kind.ALLOW_ONLY -> "Not in allowed apps"
}
