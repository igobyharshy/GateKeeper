package com.igobyharshy.gatekeeper.ui.screens

import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SubScreen
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions

/** Changes every time the screen resumes, so permission rows re-check after returning from Settings. */
@Composable
fun resumeKey(): Any {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val state by lifecycle.currentStateFlow.collectAsState()
    return remember(state) { System.nanoTime() }
}

@Composable
fun PermissionChecklist(showOptional: Boolean = true) {
    val context = LocalContext.current
    val key = resumeKey()
    var refresh by remember { mutableIntStateOf(0) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { refresh++ }

    @Composable
    fun rows(list: List<Permission>) = Group {
        list.forEach { p ->
            val granted = remember(key, refresh) { Permissions.granted(context, p) }
            ListRow(
                title = Permissions.title(p),
                subtitle = Permissions.subtitle(p),
                leading = {
                    if (granted) Icon(Icons.Filled.CheckCircle, "Done", tint = MaterialTheme.colorScheme.primary)
                    else Icon(Icons.Outlined.RadioButtonUnchecked, "Not done", tint = MaterialTheme.colorScheme.outline)
                },
                trailing = {
                    if (!granted) TextButton(onClick = { open(context, p) { launcher.launch(it) } }) { Text("Allow") }
                },
                onClick = if (granted) null else ({ open(context, p) { launcher.launch(it) } }),
            )
        }
    }

    SectionHeader("Required")
    rows(Permissions.required)
    if (Build.VERSION.SDK_INT >= 33) {
        Text(
            "Accessibility greyed out? Open App info › ⋮ › Allow restricted settings.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 32.dp, vertical = 8.dp),
        )
        TextButton(onClick = { context.startActivity(Permissions.appInfoIntent(context)) }, modifier = Modifier.padding(horizontal = 20.dp)) {
            Text("Open App info")
        }
    }
    if (showOptional) {
        SectionHeader("Optional")
        rows(Permissions.optional)
    }
}

private fun open(context: android.content.Context, p: Permission, request: (String) -> Unit) {
    val runtime = Permissions.runtimePermission(p)
    if (runtime != null) { request(runtime); return }
    Permissions.settingsIntent(context, p)?.let { runCatching { context.startActivity(it) } }
}

@Composable
fun OnboardingScreen(vm: AppViewModel, onDone: () -> Unit) {
    var page by rememberSaveable { mutableIntStateOf(0) }
    val context = LocalContext.current
    val key = resumeKey()
    val ready = remember(key) { Permissions.allRequired(context) }

    if (page == 0) {
        Box(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(24.dp)) {
            Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Icon(Icons.Outlined.Shield, null, Modifier.size(72.dp), tint = MaterialTheme.colorScheme.primary)
                Text("Gatekeeper", style = MaterialTheme.typography.displaySmall)
                Text("Block what pulls you in. Keep the rest.", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(onClick = { page = 1 }, modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(56.dp)) { Text("Get started") }
        }
        return
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            Text("Set up Gatekeeper", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 32.dp))
            Text(
                "Allow these so blocking works.",
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp),
            )
            PermissionChecklist()
            Spacer(Modifier.height(24.dp))
        }
        Column(Modifier.padding(24.dp)) {
            Button(onClick = onDone, enabled = ready, modifier = Modifier.fillMaxWidth().height(56.dp)) { Text("Finish setup") }
            TextButton(onClick = onDone, modifier = Modifier.fillMaxWidth()) { Text("Skip for now") }
        }
    }
}

@Composable
fun PermissionsScreen(onBack: () -> Unit) {
    SubScreen("Permissions", onBack) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            PermissionChecklist()
        }
    }
}
