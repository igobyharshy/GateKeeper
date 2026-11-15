package com.igobyharshy.gatekeeper.block

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.ui.components.BottomActions
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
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

        // Back does nothing; Close is the only way out.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = Unit
        })

        setContent {
            GatekeeperTheme {
                BlockScreen(settings.blockHeadline, reason, settings.showWhy, seconds, onClose = ::close)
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
fun BlockScreen(headline: String, reason: BlockReason?, showWhy: Boolean, seconds: Int, onClose: () -> Unit) {
    var left by remember { mutableIntStateOf(seconds.coerceAtLeast(0)) }
    var whyOpen by remember { mutableStateOf(false) }
    val fill = remember { Animatable(if (seconds > 0) 0f else 1f) }
    LaunchedEffect(Unit) {
        if (seconds > 0) {
            kotlinx.coroutines.coroutineScope {
                kotlinx.coroutines.launch { fill.animateTo(1f, tween(seconds * 1000, easing = LinearEasing)) }
                while (left > 0) { delay(1000); left-- }
            }
        }
    }
    val c = MaterialTheme.colorScheme

    Column(Modifier.fillMaxSize().background(c.surface).statusBarsPadding()) {
        Column(
            Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            ShapeIcon(Icons.Rounded.Shield, 200.dp, c.primaryContainer, c.primary, MaterialShapes.Cookie12Sided, 72.dp)
            Spacer(Modifier.height(40.dp))
            Text(headline, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
            if (reason != null) {
                Spacer(Modifier.height(8.dp))
                Text(reason.where, style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant, textAlign = TextAlign.Center)
            }
        }
        BottomActions {
            if (showWhy && reason != null) {
                TextButton(onClick = { whyOpen = true }) {
                    Icon(Icons.Rounded.Info, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Why was this blocked?")
                }
            }
            // Close fills up during the countdown, like "Edit profile".
            Button(
                onClick = onClose,
                enabled = left == 0,
                shapes = ButtonDefaults.shapes(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                colors = ButtonDefaults.buttonColors(disabledContainerColor = c.primaryContainer),
                modifier = Modifier.fillMaxWidth().height(56.dp),
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    if (left > 0) Box(Modifier.align(Alignment.CenterStart).fillMaxWidth(fill.value).fillMaxHeight().clip(CircleShape).background(c.primary.copy(alpha = 0.35f)))
                    Text(if (left > 0) "Close in $left" else "Close", style = MaterialTheme.typography.titleMedium, color = if (left > 0) c.onPrimaryContainer else c.onPrimary)
                }
            }
        }
    }

    if (whyOpen && reason != null) {
        // Info only: no actions here, by design.
        GkSheet(onDismiss = { whyOpen = false }, title = "Why was this blocked?") {
            ListGroup {
                item { GkListItem(reason.profileName, "Profile") }
                item { GkListItem(reason.matched, kindLabel(reason.kind)) }
                item { GkListItem(reason.where, "Where") }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

private fun kindLabel(kind: BlockReason.Kind) = when (kind) {
    BlockReason.Kind.KEYWORD -> "Keyword"
    BlockReason.Kind.APP -> "App"
    BlockReason.Kind.WEBSITE -> "Website"
    BlockReason.Kind.SECTION -> "App section"
    BlockReason.Kind.USAGE_LIMIT -> "Usage limit reached"
    BlockReason.Kind.LAUNCH_COUNT -> "Launch limit reached"
    BlockReason.Kind.PROTECTED_SETTING -> "Protected screen"
    BlockReason.Kind.ALLOW_ONLY -> "Not in allowed apps"
}
