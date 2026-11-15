@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.engine.SettingsGuard
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.EmptyState
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import java.time.LocalDate

private data class Entry(val day: String, val profileId: String, val label: String, val count: Int)

@Composable
fun InsightsTab(vm: AppViewModel, modifier: Modifier) {
    val state by vm.state.collectAsStateWithLifecycle()
    val today = LocalDate.now()
    val week = (6 downTo 0).map { today.minusDays(it.toLong()) }
    val weekKeys = week.map { it.toString() }.toSet()

    val entries = state.stats.blocks.mapNotNull { (k, v) ->
        val p = k.split('|')
        if (p.size == 3 && p[0] in weekKeys) Entry(p[0], p[1], p[2], v) else null
    }
    val perDay = week.map { d -> entries.filter { it.day == d.toString() }.sumOf { it.count } }
    val todayTotal = perDay.last()
    val names = state.profiles.associate { it.id to it.name } + (SettingsGuard.PROFILE_ID to "Strict Mode")

    val scroll = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
    Scaffold(
        modifier = modifier.nestedScroll(scroll.nestedScrollConnection),
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            LargeTopAppBar(
                title = { Text("Insights") },
                scrollBehavior = scroll,
                colors = TopAppBarDefaults.largeTopAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
            if (entries.isEmpty()) {
                EmptyState(Icons.Outlined.BarChart, "Nothing blocked yet", "Blocks from the last 7 days show up here.")
                return@Column
            }
            Group {
                Column(Modifier.padding(20.dp)) {
                    Text("$todayTotal", style = MaterialTheme.typography.displaySmall)
                    Text("blocks today", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    WeekBars(perDay, week.map { Describe.dayName(it.dayOfWeek.value).take(1) })
                }
            }

            SectionHeader("Top items · 7 days")
            Group {
                entries.groupBy { it.label }.mapValues { (_, v) -> v.sumOf { it.count } }
                    .entries.sortedByDescending { it.value }.take(8)
                    .forEach { (label, count) -> ListRow(label, trailing = { Text("$count") }) }
            }

            SectionHeader("By profile · 7 days")
            Group {
                entries.groupBy { it.profileId }.mapValues { (_, v) -> v.sumOf { it.count } }
                    .entries.sortedByDescending { it.value }
                    .forEach { (id, count) -> ListRow(names[id] ?: "Deleted profile", trailing = { Text("$count") }) }
            }
        }
    }
}

private val BAR_MAX = 96.dp

@Composable
private fun WeekBars(values: List<Int>, labels: List<String>) {
    val max = (values.maxOrNull() ?: 0).coerceAtLeast(1)
    Row(
        Modifier.fillMaxWidth().height(140.dp).padding(top = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        values.forEachIndexed { i, v ->
            Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(BAR_MAX * (v.toFloat() / max).coerceAtLeast(0.03f))
                        .background(
                            if (i == values.lastIndex) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.primaryContainer,
                            RoundedCornerShape(8.dp),
                        ),
                )
                Text(labels[i], style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }
}
