package com.igobyharshy.gatekeeper.ui.screens

import com.igobyharshy.gatekeeper.ui.theme.ACCENTS
import com.igobyharshy.gatekeeper.ui.theme.ThemePrefs
import com.igobyharshy.gatekeeper.ui.components.GkCard
import androidx.compose.material3.Icon
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.catalog.Catalog
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.ChoiceChips
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.IconTile
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import com.igobyharshy.gatekeeper.ui.components.TabHeader
import com.igobyharshy.gatekeeper.util.Permissions
import java.time.LocalDate

/** Ontrack's segmented button. */
@Composable
fun SegmentedChoice(options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().height(40.dp).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(20.dp)).clip(RoundedCornerShape(20.dp))) {
        options.forEachIndexed { i, (id, label) ->
            val on = id == selected
            if (i > 0) Box(Modifier.width(1.dp).fillMaxHeight().background(MaterialTheme.colorScheme.outline))
            Row(
                Modifier.weight(1f).fillMaxHeight().background(if (on) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent).clickable { onPick(id) },
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (on) { Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSecondaryContainer); Spacer(Modifier.width(6.dp)) }
                Text(label, style = MaterialTheme.typography.labelLarge, color = if (on) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurface)
            }
        }
    }
}

/** The 12 colour themes as swatches (primary, container and surface of each, in the current mode). */
@Composable
fun AccentGrid(selected: String, onPick: (String) -> Unit) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    androidx.compose.foundation.layout.FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        maxItemsInEachRow = 6,
    ) {
        ACCENTS.forEach { a ->
            val sch = if (dark) a.dark else a.light
            val on = a.id == selected
            Column(Modifier.weight(1f).clickable { onPick(a.id) }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(
                    Modifier.size(40.dp).clip(RoundedCornerShape(14.dp)).background(sch.surface)
                        .border(if (on) 2.dp else 1.dp, if (on) MaterialTheme.colorScheme.onSurface else sch.primaryContainer, RoundedCornerShape(14.dp)),
                ) {
                    Box(Modifier.fillMaxHeight().width(20.dp).background(sch.primary))
                    Box(Modifier.align(Alignment.BottomEnd).size(20.dp).background(sch.primaryContainer))
                    if (on) Icon(Icons.Rounded.Check, null, Modifier.align(Alignment.Center).size(20.dp).background(sch.surface, CircleShape).padding(2.dp), tint = sch.primary)
                }
                Text(a.label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
    }
}

@Composable
fun BlockScreenSettings(vm: AppViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.settings
    // A shorter countdown would make blocks easier to skip, so Strict Mode locks this page.
    val editable = !state.strict.isLocked()
    var headline by remember { mutableStateOf(s.blockHeadline) }

    GkScreen(title = "Block screen", onNav = onBack) {
        if (!editable) Hint("Unlock Strict Mode to change these.", Modifier.padding(top = 4.dp))
        OutlinedTextField(
            value = headline,
            onValueChange = { v ->
                headline = v.take(60)
                vm.store.updateSettings { it.copy(blockHeadline = headline.ifBlank { "Gatekeeper kept this closed" }) }
            },
            label = { Text("Headline") },
            singleLine = true,
            enabled = editable,
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        )
        SectionLabel("Close button unlocks after")
        ChoiceChips(listOf(0, 5, 10, 15, 30), s.blockCountdownSeconds, { if (it == 0) "Right away" else "$it s" }, enabled = editable) { sec ->
            vm.store.updateSettings { it.copy(blockCountdownSeconds = sec) }
        }
        Spacer(Modifier.height(8.dp))
        ListGroup {
            item {
                SwitchItem("Show “Why was this blocked?”", "The profile and what matched", null, s.showWhy, editable) { v ->
                    vm.store.updateSettings { it.copy(showWhy = v) }
                }
            }
        }
        Hint("The block screen opens on top, then the app goes to the background.", Modifier.padding(top = 8.dp))
    }
}
