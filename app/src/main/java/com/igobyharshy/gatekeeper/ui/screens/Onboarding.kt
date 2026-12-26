package com.igobyharshy.gatekeeper.ui.screens

import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Block
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccessibilityNew
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.BatteryStd
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.BottomActions
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import androidx.compose.ui.text.style.TextAlign
import com.igobyharshy.gatekeeper.ui.components.IconCircle
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.PageTitle
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import com.igobyharshy.gatekeeper.ui.components.SmallButton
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
fun OnboardingFlow(onDone: () -> Unit) {
    var page by rememberSaveable { mutableIntStateOf(0) }
    BackHandler(enabled = page == 1) { page = 0 }
    AnimatedContent(page, label = "onboarding") { p ->
        if (p == 0) WelcomeScreen(onStart = { page = 1 })
        else ChecklistScreen(
            title = null,
            heading = "Allow Gatekeeper on this phone",
            subtitle = "Two settings are needed to block. The others make tracking complete.",
            button = "Continue",
            requireAll = true,
            onBack = { page = 0 },
            onDone = onDone,
        )
    }
}

/** 1a · Welcome. */
@Composable
fun WelcomeScreen(onStart: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Column(Modifier.fillMaxSize().background(c.surface).statusBarsPadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(24.dp))
            ShapeIcon(Icons.Rounded.Shield, 88.dp, c.primaryContainer, c.primary, MaterialShapes.Cookie12Sided, 44.dp)
            Text("Gatekeeper", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(top = 8.dp))
            Text(
                "See where your time goes. Block what pulls you in.",
                style = MaterialTheme.typography.bodyLarge,
                color = c.onSurfaceVariant,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
            Spacer(Modifier.height(12.dp))
            ListGroup {
                listOf(
                    Triple(Icons.Rounded.BarChart, "See your screen time", "Phone, computer and browsers in one place"),
                    Triple(Icons.Rounded.Block, "Block what distracts you", "Apps, sites, Reels, Shorts and keywords"),
                    Triple(Icons.Rounded.Devices, "One account everywhere", "Your rules follow you to every device you sign in on"),
                ).forEach { (icon, title, line) ->
                    item { GkListItem(title, line, leading = { PlainIcon(icon) }) }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
        BottomActions(divider = false) {
            Hint("Takes about two minutes, then you sign in.", textAlign = TextAlign.Center)
            BigButton("Get started", onStart)
        }
    }
}

/** 1g · Setup, reached from "Finish setup" on Home. */
@Composable
fun SetupScreen(onBack: () -> Unit) {
    ChecklistScreen(title = "Setup", heading = null, subtitle = null, button = "Done", requireAll = false, onBack = onBack, onDone = onBack)
}

private val ICONS = mapOf(
    Permission.ACCESSIBILITY to Icons.Rounded.AccessibilityNew,
    Permission.OVERLAY to Icons.Rounded.Layers,
    Permission.BATTERY to Icons.Rounded.BatteryStd,
    Permission.USAGE_ACCESS to Icons.Rounded.BarChart,
    Permission.NOTIFICATION_ACCESS to Icons.Rounded.Notifications,
)

/** 1b / 1e / 1g: the permission checklist in three groups with a progress bar. */
@Composable
private fun ChecklistScreen(
    title: String?,
    heading: String?,
    subtitle: String?,
    button: String,
    requireAll: Boolean,
    onBack: () -> Unit,
    onDone: () -> Unit,
) {
    val context = LocalContext.current
    val key = resumeKey()
    var refresh by remember { mutableIntStateOf(0) }
    var attempts by rememberSaveable { mutableIntStateOf(0) }
    var restrictedSheet by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { refresh++ }
    val granted = remember(key, refresh) { Permissions.checklist.associateWith { Permissions.granted(context, it) } }
    val done = granted.count { it.value }
    val total = Permissions.checklist.size
    val progress by animateFloatAsState(done / total.toFloat(), label = "progress")

    fun open(p: Permission) {
        if (p == Permission.ACCESSIBILITY) {
            if (attempts > 0 && Permissions.mayBeRestricted(context)) { restrictedSheet = true; return }
            attempts++
        }
        val runtime = Permissions.runtimePermission(p)
        if (runtime != null) launcher.launch(runtime)
        else Permissions.settingsIntent(context, p)?.let { runCatching { context.startActivity(it) } }
    }

    GkScreen(
        title = title ?: "",
        onNav = onBack,
        bottom = {
            val ready = !requireAll || Permissions.required.all { granted[it] == true }
            // A disabled button says why, so nobody is left guessing what's missing.
            if (!ready) Hint("Turn on the two settings under Needed to block to continue.", textAlign = TextAlign.Center)
            BigButton(button, onDone, enabled = ready)
        },
    ) {
        if (heading != null) PageTitle(heading, subtitle)
        Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            // M3 linear progress: the gap and the stop dot at the end come with it.
            androidx.compose.material3.LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
            Text("$done of $total on", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        listOf("Needed to block" to Permissions.required, "Recommended" to Permissions.recommended, "Optional" to Permissions.optional).forEach { (label, list) ->
            SectionLabel(label)
            ListGroup {
                list.forEach { p ->
                    item {
                        val on = granted[p] == true
                        val required = p in Permissions.required
                        GkListItem(
                            Permissions.title(p),
                            Permissions.subtitle(p),
                            leading = {
                                val c = MaterialTheme.colorScheme
                                IconCircle(
                                    ICONS.getValue(p),
                                    if (required) c.primaryContainer else c.surfaceContainerHigh,
                                    if (required) c.onPrimaryContainer else c.onSurfaceVariant,
                                )
                            },
                            trailing = {
                                if (on) Icon(Icons.Rounded.CheckCircle, "On", Modifier.size(24.dp), tint = MaterialTheme.colorScheme.primary)
                                else SmallButton("Enable", { open(p) }, filled = required)
                            },
                            onClick = if (on) null else ({ open(p) }),
                        )
                    }
                }
            }
        }
    }

    if (restrictedSheet) {
        GkSheet(
            onDismiss = { restrictedSheet = false },
            title = "Android blocked this setting",
            subtitle = "This happens with apps installed outside the Play Store.",
        ) {
            listOf("Open Gatekeeper's App info", "Tap ⋮ › Allow restricted settings", "Come back and turn on Accessibility").forEachIndexed { i, s ->
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(36.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                        Text("${i + 1}", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    }
                    Spacer(Modifier.size(16.dp))
                    Text(s, style = MaterialTheme.typography.bodyLarge)
                }
            }
            Spacer(Modifier.height(8.dp))
            BigButton("Open App info", { context.startActivity(Permissions.appInfoIntent(context)) })
            TextButton(
                onClick = {
                    restrictedSheet = false
                    Permissions.settingsIntent(context, Permission.ACCESSIBILITY)?.let { runCatching { context.startActivity(it) } }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("I've done this") }
        }
    }
}
