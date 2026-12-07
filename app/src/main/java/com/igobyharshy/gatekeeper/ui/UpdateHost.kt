package com.igobyharshy.gatekeeper.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.update.AppUpdater
import com.igobyharshy.gatekeeper.update.AppUpdater.State

/** "Build N is ready": one tap to download it and hand it to Android's installer (Build 37). */
@Composable
fun UpdateHost() {
    val context = LocalContext.current
    val state by AppUpdater.state.collectAsStateWithLifecycle()
    when (val s = state) {
        State.Idle -> Unit
        is State.Available -> AlertDialog(
            onDismissRequest = { AppUpdater.dismiss() },
            title = { Text("Build ${s.update.build} is ready") },
            text = {
                Text(
                    "You have Build ${s.installed}. It installs over this one; your settings, device and accessibility stay.",
                    style = MaterialTheme.typography.bodyLarge,
                )
            },
            confirmButton = { TextButton(onClick = { AppUpdater.install(context) }) { Text("Update") } },
            dismissButton = { TextButton(onClick = { AppUpdater.dismiss() }) { Text("Later") } },
        )
        is State.NeedsPermission -> AlertDialog(
            onDismissRequest = { AppUpdater.dismiss() },
            title = { Text("Allow updates from Gatekeeper") },
            text = {
                Text(
                    "Android asks once. Turn on \"Allow from this source\", then come back and tap Update.",
                    style = MaterialTheme.typography.bodyLarge,
                )
            },
            confirmButton = { TextButton(onClick = { AppUpdater.openInstallSettings(context) }) { Text("Open settings") } },
            dismissButton = { TextButton(onClick = { AppUpdater.dismiss() }) { Text("Later") } },
        )
        is State.Downloading -> AlertDialog(
            onDismissRequest = {},
            title = { Text("Downloading Build ${s.update.build}") },
            text = {
                Column {
                    LinearProgressIndicator(progress = { s.percent / 100f }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Text("${s.percent}%", style = MaterialTheme.typography.bodyMedium)
                }
            },
            confirmButton = {},
        )
        is State.Installing -> AlertDialog(
            onDismissRequest = { AppUpdater.dismiss() },
            title = { Text("Installing Build ${s.update.build}") },
            text = {
                Text(
                    "Tap Update in Android's window. Gatekeeper restarts when it's done; open it again if it doesn't.",
                    style = MaterialTheme.typography.bodyLarge,
                )
            },
            confirmButton = { TextButton(onClick = { AppUpdater.dismiss() }) { Text("Close") } },
        )
        is State.Failed -> AlertDialog(
            onDismissRequest = { AppUpdater.dismiss() },
            title = { Text("Couldn't update") },
            text = { Text(s.message, style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                if (s.update != null) TextButton(onClick = { AppUpdater.install(context) }) { Text("Try again") }
                else TextButton(onClick = { AppUpdater.dismiss() }) { Text("OK") }
            },
            dismissButton = if (s.update != null) ({ TextButton(onClick = { AppUpdater.dismiss() }) { Text("Close") } }) else null,
        )
    }
}
