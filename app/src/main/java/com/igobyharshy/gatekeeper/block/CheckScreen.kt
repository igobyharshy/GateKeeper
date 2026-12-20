package com.igobyharshy.gatekeeper.block

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.timer.Flow
import com.igobyharshy.gatekeeper.timer.FlowColors

/**
 * The check (Build 47): after 30 minutes in one app, a sheet over it asks "Keep going?". The way out
 * is the biggest button; more time is next to it in 5 and 15 minutes; blocking the app for the rest
 * of the day is one tap below. It can't be tapped away: an answer is the point. Back closes the app.
 */
@Composable
fun CheckScreen(
    app: String,
    minutes: Int,
    /** "42 posts today", or null where nothing is counted. */
    counted: String?,
    onClose: () -> Unit,
    onMore: (minutes: Int) -> Unit,
    onBlock: () -> Unit,
) {
    val c = MaterialTheme.colorScheme
    Box(
        Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.55f))
            // The dimmed app behind can't be used until there's an answer.
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = {}),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Surface(
            color = c.surfaceContainerLow,
            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                Modifier
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .padding(start = 24.dp, end = 24.dp, top = 24.dp, bottom = 16.dp),
            ) {
                // The flow timer, grown up: the same red tag that's been counting.
                Box(
                    Modifier
                        .background(FlowColors.background(Flow.RED), RoundedCornerShape(7.dp))
                        .padding(horizontal = 8.dp, vertical = 2.dp),
                ) {
                    Text(
                        if (minutes >= 60) "${minutes / 60}h %02dm".format(minutes % 60) else "$minutes min",
                        color = FlowColors.text(Flow.RED),
                        style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum"),
                    )
                }
                Spacer(Modifier.height(16.dp))
                Text(
                    "${minutesWords(minutes)} on $app",
                    style = MaterialTheme.typography.headlineSmall,
                    color = c.onSurface,
                    modifier = Modifier.semantics { heading() },
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    listOfNotNull(counted?.let { "$it so far today." }, "Do you really want to keep going?").joinToString(" "),
                    style = MaterialTheme.typography.bodyLarge,
                    color = c.onSurfaceVariant,
                )
                Spacer(Modifier.height(24.dp))
                Button(onClick = onClose, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) {
                    Text("Close $app", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium)
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    FilledTonalButton(onClick = { onMore(5) }, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) { Text("5 more min") }
                    FilledTonalButton(onClick = { onMore(15) }, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) { Text("15 more min") }
                }
                Spacer(Modifier.height(4.dp))
                TextButton(onClick = onBlock, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                    Icon(Icons.Rounded.Bedtime, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Block $app until tomorrow")
                }
            }
        }
    }
}

/** "30 minutes", "1 hour", "1 hour 15 minutes". */
fun minutesWords(m: Int): String {
    val h = m / 60
    val r = m % 60
    val hours = if (h == 1) "1 hour" else "$h hours"
    val mins = if (r == 1) "1 minute" else "$r minutes"
    return when {
        h == 0 -> mins
        r == 0 -> hours
        else -> "$hours $mins"
    }
}
