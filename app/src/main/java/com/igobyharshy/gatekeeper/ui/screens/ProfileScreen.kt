@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.HourglassEmpty
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.TextFields
import androidx.compose.material.icons.outlined.TouchApp
import androidx.compose.material.icons.outlined.ViewCarousel
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.IconBadge
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SubScreen
import kotlinx.coroutines.launch
import java.time.LocalDate

private const val MINDFUL_SECONDS = 10

@Composable
fun ProfileScreen(vm: AppViewModel, id: String, nav: NavHostController) {
    val isNew = id == Routes.NEW
    LaunchedEffect(id) { if (!isNew) vm.editDraft(id) }

    val state by vm.state.collectAsStateWithLifecycle()
    val draft by vm.draft.collectAsStateWithLifecycle()
    val p = draft ?: return
    val context = LocalContext.current
    val locked = state.strict.isLocked()

    var editing by rememberSaveable { mutableStateOf(isNew) }
    var addItem by remember { mutableStateOf(false) }
    var addCondition by remember { mutableStateOf(false) }

    fun leave() {
        vm.discardDraft()
        nav.popBackStack()
    }

    fun cancelEdits() {
        if (isNew) leave() else { vm.discardDraft(); vm.editDraft(id); editing = false }
    }

    SubScreen(
        title = if (isNew) "New profile" else p.name,
        onBack = { if (editing && !isNew) cancelEdits() else leave() },
        bottomBar = {
            Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
                when {
                    editing -> Button(
                        onClick = {
                            vm.saveDraft()
                            if (isNew) leave() else editing = false
                        },
                        enabled = p.items.isNotEmpty(),
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                    ) { Text(if (isNew) "Create profile" else "Save") }

                    locked -> FilledTonalButton(onClick = {}, enabled = false, modifier = Modifier.fillMaxWidth().height(56.dp)) {
                        Icon(Icons.Outlined.Lock, null)
                        Spacer(Modifier.padding(4.dp))
                        Text("Strict Mode is on")
                    }

                    else -> MindfulEditButton(state.settings.mindfulEdits) { editing = true }
                }
            }
        },
    ) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            if (editing) {
                OutlinedTextField(
                    value = p.name,
                    onValueChange = { v -> vm.updateDraft { it.copy(name = v) } },
                    label = { Text("Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                )
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
                    listOf(Mode.BLOCK to "Block these", Mode.ALLOW_ONLY to "Allow only these").forEachIndexed { i, (mode, label) ->
                        SegmentedButton(
                            selected = p.mode == mode,
                            onClick = { vm.updateDraft { it.copy(mode = mode) } },
                            shape = SegmentedButtonDefaults.itemShape(i, 2),
                        ) { Text(label) }
                    }
                }
            } else {
                TodayStats(vm, p.id)
            }

            SectionHeader(if (p.mode == Mode.ALLOW_ONLY) "Allowed apps" else "What it blocks")
            Group {
                p.items.forEachIndexed { i, item ->
                    ListRow(
                        title = Describe.itemTitle(item),
                        subtitle = Describe.itemSummary(context, item),
                        leading = { IconBadge(Describe.itemIcon(item)) },
                        trailing = { if (editing) IconButton(onClick = { vm.removeItem(i) }) { Icon(Icons.Outlined.Close, "Remove") } },
                        onClick = if (editing) ({ nav.navigate(Routes.item(itemType(item), i)) }) else null,
                    )
                }
                if (editing) {
                    ListRow("Add item", icon = Icons.Outlined.Add, onClick = {
                        if (p.mode == Mode.ALLOW_ONLY) nav.navigate(Routes.item("apps", p.items.indexOfFirst { it is Item.Apps }))
                        else addItem = true
                    })
                } else if (p.items.isEmpty()) {
                    ListRow("Nothing added yet")
                }
            }

            SectionHeader("When it blocks")
            Group {
                if (p.conditions.isEmpty()) ListRow("Always", subtitle = if (editing) "Add a condition to limit when" else null, icon = Icons.Outlined.Schedule)
                p.conditions.forEachIndexed { i, c ->
                    ListRow(
                        title = Describe.conditionTitle(c),
                        subtitle = Describe.conditionSummary(c),
                        leading = { IconBadge(Describe.conditionIcon(c)) },
                        trailing = { if (editing) IconButton(onClick = { vm.removeCondition(i) }) { Icon(Icons.Outlined.Close, "Remove") } },
                        onClick = if (editing) ({ nav.navigate(Routes.condition(conditionType(c), i)) }) else null,
                    )
                }
                if (editing) ListRow("Add condition", icon = Icons.Outlined.Add, onClick = { addCondition = true })
            }
            if (editing && p.conditions.size > 1) {
                Text(
                    "Blocks only when all of these are true.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 32.dp, vertical = 8.dp),
                )
            }
        }
    }

    if (addItem) {
        PickerSheet(
            title = "Add item",
            options = listOf(
                Triple("Keywords", Icons.Outlined.TextFields, "keywords"),
                Triple("Apps", Icons.Outlined.Apps, "apps"),
                Triple("Websites", Icons.Outlined.Language, "websites"),
                Triple("App sections", Icons.Outlined.ViewCarousel, "sections"),
            ),
            onDismiss = { addItem = false },
            onPick = { type ->
                addItem = false
                // One item per type: adding a type that exists opens it instead.
                val existing = p.items.indexOfFirst { itemType(it) == type }
                nav.navigate(Routes.item(type, existing))
            },
        )
    }
    if (addCondition) {
        val limitsAllowed = p.mode == Mode.BLOCK
        PickerSheet(
            title = "Add condition",
            options = listOfNotNull(
                Triple("Time", Icons.Outlined.Schedule, "time"),
                if (limitsAllowed) Triple("Usage limit", Icons.Outlined.HourglassEmpty, "usage") else null,
                if (limitsAllowed) Triple("Launch count", Icons.Outlined.TouchApp, "launch") else null,
                Triple("Wi‑Fi", Icons.Outlined.Wifi, "wifi"),
            ),
            onDismiss = { addCondition = false },
            onPick = { type -> addCondition = false; nav.navigate(Routes.condition(type)) },
        )
    }
}

/** "Edit profile" fills up over 10 seconds before it opens, so edits are on purpose. */
@Composable
private fun MindfulEditButton(mindful: Boolean, onUnlocked: () -> Unit) {
    val progress = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var running by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth().height(56.dp).clip(CircleShape).background(MaterialTheme.colorScheme.secondaryContainer)) {
        Box(Modifier.fillMaxWidth(progress.value).fillMaxHeight().background(MaterialTheme.colorScheme.primaryContainer))
        TextButton(
            onClick = {
                if (!mindful) { onUnlocked(); return@TextButton }
                if (running) { running = false; scope.launch { progress.snapTo(0f) }; return@TextButton }
                running = true
                scope.launch {
                    progress.animateTo(1f, tween(MINDFUL_SECONDS * 1000, easing = LinearEasing))
                    if (running) { running = false; progress.snapTo(0f); onUnlocked() }
                }
            },
            modifier = Modifier.fillMaxWidth().fillMaxHeight(),
        ) {
            Text(if (running) "Tap to cancel" else "Edit profile", color = MaterialTheme.colorScheme.onSecondaryContainer)
        }
    }
}

@Composable
private fun TodayStats(vm: AppViewModel, profileId: String) {
    val state by vm.state.collectAsStateWithLifecycle()
    val today = LocalDate.now().toString()
    val rows = state.stats.blocks.entries
        .mapNotNull { (k, v) -> k.split('|').takeIf { it.size == 3 && it[0] == today && it[1] == profileId }?.let { it[2] to v } }
        .sortedByDescending { it.second }
    val total = rows.sumOf { it.second }
    SectionHeader("Today")
    Group {
        ListRow("$total ${if (total == 1) "block" else "blocks"}", subtitle = rows.take(3).joinToString(" · ") { "${it.first} ${it.second}" }.ifEmpty { null })
    }
}

@Composable
private fun PickerSheet(title: String, options: List<Triple<String, ImageVector, String>>, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.padding(bottom = 24.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp))
            options.forEach { (label, icon, type) ->
                ListRow(label, leading = { IconBadge(icon) }, onClick = { onPick(type) })
            }
        }
    }
}

fun itemType(i: Item) = when (i) {
    is Item.Keywords -> "keywords"
    is Item.Apps -> "apps"
    is Item.Websites -> "websites"
    is Item.Sections -> "sections"
}

fun conditionType(c: Condition) = when (c) {
    is Condition.Time -> "time"
    is Condition.UsageLimit -> "usage"
    is Condition.LaunchCount -> "launch"
    is Condition.Wifi -> "wifi"
}
