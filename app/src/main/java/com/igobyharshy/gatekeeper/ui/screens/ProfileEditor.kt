package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.HourglassBottom
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.TouchApp
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Mode
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.AddRow
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.EmptyCard
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.IconCircle
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.components.NavIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.theme.Gk
import kotlinx.coroutines.launch

/** 2b / 3f · New profile or Edit profile. Works on the draft in the view model. */
@Composable
fun ProfileEditorScreen(vm: AppViewModel, id: String, nav: NavHostController) {
    val isNew = id == Routes.NEW
    LaunchedEffect(id) { if (!isNew) vm.editDraft(id) }
    val draft by vm.draft.collectAsStateWithLifecycle()
    val p = draft ?: return
    val context = LocalContext.current
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    var addItem by remember { mutableStateOf(false) }
    var addCondition by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    val canSave = p.items.isNotEmpty()

    fun close() {
        vm.discardDraft()
        nav.popBackStack()
    }

    fun save() {
        val saved = vm.saveDraft() ?: return
        vm.discardDraft()
        if (isNew) {
            nav.popBackStack(Routes.MAIN, false)
            scope.launch {
                val r = snackbar.showSnackbar("${saved.name} is on", actionLabel = "Undo")
                if (r == SnackbarResult.ActionPerformed) vm.store.deleteProfile(saved.id)
            }
        } else {
            nav.popBackStack()
            scope.launch { snackbar.showSnackbar("Profile saved") }
        }
    }

    GkScreen(
        title = if (isNew) "New profile" else "Edit profile",
        onNav = ::close,
        navIcon = NavIcon.CLOSE,
        action = "Save",
        actionEnabled = canSave,
        onAction = ::save,
        bottom = if (canSave) ({ BigButton(if (isNew) "Save and turn on" else "Save", ::save) }) else null,
    ) {
        OutlinedTextField(
            value = p.name,
            onValueChange = { v -> vm.updateDraft { it.copy(name = v.take(40)) } },
            label = { Text("Profile name") },
            placeholder = { Text("Games, Work, Night…") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        )

        SectionLabel("Mode")
        SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
            listOf(Mode.BLOCK, Mode.ALLOW_ONLY).forEachIndexed { i, mode ->
                SegmentedButton(
                    selected = p.mode == mode,
                    onClick = { vm.updateDraft { it.copy(mode = mode) } },
                    shape = SegmentedButtonDefaults.itemShape(i, 2),
                    colors = SegmentedButtonDefaults.colors(
                        activeContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                        activeContentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        inactiveContainerColor = Gk.colors.background,
                    ),
                ) { Text(Describe.modeLabel(mode), style = MaterialTheme.typography.labelLarge) }
            }
        }

        SectionLabel(if (p.mode == Mode.ALLOW_ONLY) "Allowed apps" else "What it blocks")
        if (p.items.isEmpty()) {
            EmptyCard(
                title = "Nothing added yet",
                body = if (p.mode == Mode.ALLOW_ONLY) "Only these apps will open" else "Keywords, apps, websites or app sections",
                button = if (p.mode == Mode.ALLOW_ONLY) "Choose apps" else "Add item",
                icon = Icons.Rounded.Add,
                onClick = { if (p.mode == Mode.ALLOW_ONLY) nav.navigate(Routes.item("apps")) else addItem = true },
            )
        } else {
            ListGroup {
                p.items.forEachIndexed { i, item ->
                    item {
                        val type = Describe.itemType(item)
                        val (bg, fg) = Describe.typeColors(type, MaterialTheme.colorScheme)
                        GkListItem(
                            Describe.itemTitle(item),
                            Describe.itemSummary(context, item),
                            leading = { IconCircle(Describe.itemIcon(item), bg, fg) },
                            trailing = { Chevron() },
                            onClick = { nav.navigate(Routes.item(type, i)) },
                            onLongClick = { removing = Describe.itemTitle(item) to { vm.removeItem(i) } },
                        )
                    }
                }
                if (p.mode == Mode.BLOCK || p.items.none { it is Item.Apps }) {
                    item { AddRow("Add item") { if (p.mode == Mode.ALLOW_ONLY) nav.navigate(Routes.item("apps")) else addItem = true } }
                }
            }
        }

        SectionLabel("When it blocks")
        if (p.conditions.isEmpty()) {
            EmptyCard(
                title = "No condition yet",
                body = "Time, usage limit, Wi‑Fi and more",
                button = "Add condition",
                icon = Icons.Rounded.Schedule,
                onClick = { addCondition = true },
            )
            Hint("Without a condition it blocks all day.", Modifier.padding(horizontal = 16.dp))
        } else {
            ListGroup {
                p.conditions.forEachIndexed { i, c ->
                    item {
                        GkListItem(
                            Describe.conditionTitle(c),
                            Describe.conditionSummary(c),
                            leading = { ConditionCircle(Describe.conditionIcon(c)) },
                            trailing = { Chevron() },
                            onClick = { nav.navigate(Routes.condition(conditionType(c), i)) },
                            onLongClick = { removing = Describe.conditionTitle(c) to { vm.removeCondition(i) } },
                        )
                    }
                }
                item { AddRow("Add condition") { addCondition = true } }
            }
            Hint(
                if (p.conditions.size > 1) "Blocks only when all of these are true. Long-press to remove." else "Long-press to remove.",
                Modifier.padding(horizontal = 16.dp),
            )
        }
    }

    if (addItem) {
        AddSheet(
            title = "Add item",
            subtitle = null,
            options = listOf(
                Option("keywords", "Keywords", "Words, phrases, creator names", Describe.typeIcon("keywords")),
                Option("apps", "Apps", "Whole apps", Describe.typeIcon("apps")),
                Option("websites", "Websites", "Sites or pages", Describe.typeIcon("websites")),
                Option("sections", "App sections", "Reels, Shorts, Status and more", Describe.typeIcon("sections")),
            ),
            tinted = true,
            onDismiss = { addItem = false },
        ) { type ->
            addItem = false
            // One item per type: picking a type that exists opens it.
            nav.navigate(Routes.item(type, p.items.indexOfFirst { Describe.itemType(it) == type }))
        }
    }
    if (addCondition) {
        val limits = p.mode == Mode.BLOCK
        AddSheet(
            title = "Add condition",
            subtitle = "Pick one, or combine a few.",
            options = listOfNotNull(
                Option("time", "Time", "Set hours on chosen days", Icons.Rounded.Schedule),
                if (limits) Option("usage", "Usage limit", "After a set time in these apps", Icons.Rounded.HourglassBottom) else null,
                if (limits) Option("launch", "Launch count", "After a number of opens", Icons.Rounded.TouchApp) else null,
                Option("wifi", "Wi‑Fi", "On networks you choose", Icons.Rounded.Wifi),
            ),
            tinted = false,
            onDismiss = { addCondition = false },
        ) { type ->
            addCondition = false
            nav.navigate(Routes.condition(type, p.conditions.indexOfFirst { conditionType(it) == type }))
        }
    }
    removing?.let { (name, remove) ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text("Remove $name?") },
            confirmButton = { TextButton(onClick = { remove(); removing = null }) { Text("Remove") } },
            dismissButton = { TextButton(onClick = { removing = null }) { Text("Cancel") } },
        )
    }
}

private data class Option(val type: String, val title: String, val subtitle: String, val icon: ImageVector)

@Composable
private fun AddSheet(title: String, subtitle: String?, options: List<Option>, tinted: Boolean, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    GkSheet(onDismiss = onDismiss, title = title, subtitle = subtitle) {
        ListGroup {
            options.forEach { o ->
                item {
                    GkListItem(
                        o.title,
                        o.subtitle,
                        leading = {
                            if (tinted) {
                                val (bg, fg) = Describe.typeColors(o.type, MaterialTheme.colorScheme)
                                IconCircle(o.icon, bg, fg)
                            } else ConditionCircle(o.icon)
                        },
                        trailing = { Chevron() },
                        onClick = { onPick(o.type) },
                    )
                }
            }
        }
    }
}

fun conditionType(c: com.igobyharshy.gatekeeper.model.Condition) = when (c) {
    is com.igobyharshy.gatekeeper.model.Condition.Time -> "time"
    is com.igobyharshy.gatekeeper.model.Condition.UsageLimit -> "usage"
    is com.igobyharshy.gatekeeper.model.Condition.LaunchCount -> "launch"
    is com.igobyharshy.gatekeeper.model.Condition.Wifi -> "wifi"
}
