@file:OptIn(ExperimentalMaterial3Api::class)

package com.igobyharshy.gatekeeper.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AvTimer
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.Password
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.igobyharshy.gatekeeper.model.SettingsProtection
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.components.Group
import com.igobyharshy.gatekeeper.ui.components.ListRow
import com.igobyharshy.gatekeeper.ui.components.SectionHeader
import com.igobyharshy.gatekeeper.ui.components.SwitchRow
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date

private enum class MethodKind(val title: String, val subtitle: String, val icon: ImageVector) {
    COOLDOWN("Cooldown", "Wait before it unlocks", Icons.Outlined.AvTimer),
    TIMER("Timer", "Locked until the timer ends", Icons.Outlined.Timer),
    PIN("PIN", "Unlock with a PIN", Icons.Outlined.Password),
    CHARGER("Charger", "Unlock only while charging", Icons.Outlined.BatteryChargingFull),
}

private fun kindOf(m: UnlockMethod) = when (m) {
    is UnlockMethod.Cooldown -> MethodKind.COOLDOWN
    is UnlockMethod.Timer -> MethodKind.TIMER
    is UnlockMethod.Pin -> MethodKind.PIN
    UnlockMethod.Charger -> MethodKind.CHARGER
}

private val COOLDOWNS = listOf(5, 15, 30, 60)
private val TIMERS = listOf(60, 4 * 60, 24 * 60, 7 * 24 * 60)

@Composable
fun StrictTab(vm: AppViewModel, modifier: Modifier) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val strict = state.strict
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) { now = System.currentTimeMillis(); StrictModeManager.tick(vm.store); delay(1000) }
    }
    val locked = strict.isLocked(now)

    // Choices made before turning on.
    var kind by remember(strict.method) { mutableStateOf(kindOf(strict.method)) }
    var cooldown by remember { mutableStateOf((strict.method as? UnlockMethod.Cooldown)?.minutes ?: 15) }
    var timerMinutes by remember { mutableStateOf(TIMERS[0]) }
    var pinHash by remember { mutableStateOf((strict.method as? UnlockMethod.Pin)?.pinHash) }

    var confirmOn by remember { mutableStateOf(false) }
    var askAction by remember { mutableStateOf(false) }
    var pinFor by remember { mutableStateOf<UnlockAction?>(null) }
    var setPin by remember { mutableStateOf(false) }
    var notice by remember { mutableStateOf<String?>(null) }

    fun chosenMethod(): UnlockMethod? = when (kind) {
        MethodKind.COOLDOWN -> UnlockMethod.Cooldown(cooldown)
        MethodKind.TIMER -> UnlockMethod.Timer(System.currentTimeMillis() + timerMinutes * 60_000L)
        MethodKind.PIN -> pinHash?.let { UnlockMethod.Pin(it) }
        MethodKind.CHARGER -> UnlockMethod.Charger
    }

    fun request(action: UnlockAction) {
        askAction = false
        when (val r = StrictModeManager.request(context, vm.store, action)) {
            StrictModeManager.Result.Applied -> Unit
            is StrictModeManager.Result.Waiting -> Unit // the cooldown card shows it
            is StrictModeManager.Result.LockedUntil -> notice = "Locked until ${formatTime(r.time)}."
            StrictModeManager.Result.NeedsPin -> pinFor = action
            StrictModeManager.Result.NeedsCharger -> notice = "Plug in your charger, then try again."
        }
    }

    val scroll = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
    Scaffold(
        modifier = modifier.nestedScroll(scroll.nestedScrollConnection),
        containerColor = MaterialTheme.colorScheme.surface,
        topBar = {
            LargeTopAppBar(
                title = { Text("Strict Mode") },
                scrollBehavior = scroll,
                colors = TopAppBarDefaults.largeTopAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        Column(Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
            StatusCard(strict, locked, now)

            when {
                !strict.enabled -> Unit
                locked && strict.pending != null -> {
                    val readyAt = strict.pending?.readyAt ?: now
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedButton(onClick = { StrictModeManager.cancelPending(vm.store) }, modifier = Modifier.weight(1f)) { Text("Cancel") }
                        Button(onClick = {}, enabled = false, modifier = Modifier.weight(1f)) {
                            Text(countdown(readyAt - now))
                        }
                    }
                }
                locked -> Button(onClick = { askAction = true }, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp).height(56.dp)) {
                    Icon(Icons.Outlined.LockOpen, null); Text("  Unlock")
                }
                else -> Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = { StrictModeManager.apply(vm.store, UnlockAction.TURN_OFF) }, modifier = Modifier.weight(1f)) { Text("Turn off") }
                    Button(onClick = { StrictModeManager.lockNow(vm.store) }, modifier = Modifier.weight(1f)) { Text("Lock now") }
                }
            }

            val editable = !locked
            SectionHeader("Unlock method")
            Group {
                MethodKind.entries.forEach { k ->
                    ListRow(
                        k.title,
                        subtitle = k.subtitle,
                        icon = k.icon,
                        enabled = editable && !strict.enabled,
                        trailing = { RadioButton(selected = kind == k, onClick = null, enabled = editable && !strict.enabled) },
                        onClick = { kind = k; if (k == MethodKind.PIN && pinHash == null) setPin = true },
                    )
                    if (kind == k && !strict.enabled) {
                        when (k) {
                            MethodKind.COOLDOWN -> Choices(COOLDOWNS, cooldown, { "$it min" }) { cooldown = it }
                            MethodKind.TIMER -> Choices(TIMERS, timerMinutes, ::timerLabel) { timerMinutes = it }
                            MethodKind.PIN -> TextButton(onClick = { setPin = true }, modifier = Modifier.padding(start = 56.dp)) {
                                Text(if (pinHash == null) "Set PIN" else "Change PIN")
                            }
                            MethodKind.CHARGER -> Unit
                        }
                    }
                }
            }

            SectionHeader("Advanced options")
            Group {
                SettingsProtectionRow(strict.settingsProtection, editable) { v -> vm.store.updateStrict { it.copy(settingsProtection = v) } }
                SwitchRow("Block Gatekeeper's App info", strict.blockOwnAppInfo, { v -> vm.store.updateStrict { it.copy(blockOwnAppInfo = v) } }, enabled = editable)
                SwitchRow("Prevent uninstall", strict.preventUninstall, { v ->
                    vm.store.updateStrict { it.copy(preventUninstall = v) }
                    if (v && !Permissions.granted(context, Permission.DEVICE_ADMIN)) {
                        Permissions.settingsIntent(context, Permission.DEVICE_ADMIN)?.let { runCatching { context.startActivity(it) } }
                    }
                }, enabled = editable)
                SwitchRow("Block recent apps", strict.blockRecents, { v -> vm.store.updateStrict { it.copy(blockRecents = v) } }, enabled = editable)
                SwitchRow("Block power menu", strict.blockPowerMenu, { v -> vm.store.updateStrict { it.copy(blockPowerMenu = v) } }, enabled = editable)
                SwitchRow("Block notification shade", strict.blockNotificationShade, { v -> vm.store.updateStrict { it.copy(blockNotificationShade = v) } }, enabled = editable)
            }

            if (!strict.enabled) {
                Button(
                    onClick = { confirmOn = true },
                    enabled = chosenMethod() != null,
                    modifier = Modifier.fillMaxWidth().padding(16.dp).height(56.dp),
                ) { Text("Turn on Strict Mode") }
            }
        }
    }

    if (confirmOn) {
        AlertDialog(
            onDismissRequest = { confirmOn = false },
            title = { Text("Turn on Strict Mode?") },
            text = { Text(methodLine(kind, cooldown, timerMinutes)) },
            confirmButton = {
                TextButton(onClick = {
                    chosenMethod()?.let { StrictModeManager.turnOn(vm.store, it) }
                    confirmOn = false
                }) { Text("Turn on") }
            },
            dismissButton = { TextButton(onClick = { confirmOn = false }) { Text("Cancel") } },
        )
    }

    // Step 1 of every unlock: what do you want? Then the method runs.
    if (askAction) {
        val minutes = state.settings.unlockAgainMinutes
        ModalBottomSheet(onDismissRequest = { askAction = false }) {
            Column(Modifier.padding(horizontal = 24.dp).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Unlock Strict Mode", style = MaterialTheme.typography.titleLarge)
                Button(onClick = { request(UnlockAction.UNLOCK_FOR_A_WHILE) }, modifier = Modifier.fillMaxWidth().height(56.dp)) {
                    Text("Unlock for ${Describe.duration(minutes)}")
                }
                OutlinedButton(onClick = { request(UnlockAction.TURN_OFF) }, modifier = Modifier.fillMaxWidth().height(56.dp)) {
                    Text("Turn off")
                }
            }
        }
    }

    pinFor?.let { action ->
        PinDialog(
            title = "Enter PIN",
            onDismiss = { pinFor = null },
            onSubmit = { pin ->
                if (StrictModeManager.verifyPin(vm.store, pin, action)) { pinFor = null; true } else false
            },
        )
    }

    if (setPin) {
        PinDialog(
            title = "Set a PIN",
            onDismiss = { setPin = false; if (pinHash == null) kind = MethodKind.COOLDOWN },
            onSubmit = { pin -> if (pin.length >= 4) { pinHash = StrictModeManager.hash(pin); setPin = false; true } else false },
        )
    }

    notice?.let { msg ->
        AlertDialog(
            onDismissRequest = { notice = null },
            text = { Text(msg) },
            confirmButton = { TextButton(onClick = { notice = null }) { Text("OK") } },
        )
    }
}

@Composable
private fun StatusCard(strict: StrictMode, locked: Boolean, now: Long) {
    val (title, line) = when {
        !strict.enabled -> "Off" to "Locks your profiles until you unlock them."
        locked && strict.pending != null -> "Unlocking" to "Cooldown running."
        locked -> "Locked" to methodStatus(strict.method)
        else -> "Unlocked" to "Locks again at ${formatTime(strict.unlockedUntil ?: now)}."
    }
    Card(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (locked) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLowest,
        ),
        shape = MaterialTheme.shapes.large,
    ) {
        Row(Modifier.padding(20.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Icon(if (locked) Icons.Outlined.Lock else Icons.Outlined.LockOpen, null, tint = MaterialTheme.colorScheme.onPrimaryContainer)
            Column {
                Text(title, style = MaterialTheme.typography.titleLarge)
                Text(line, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun <T> Choices(values: List<T>, selected: T, label: (T) -> String, onPick: (T) -> Unit) {
    Row(Modifier.padding(start = 56.dp, end = 16.dp, bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        values.forEach { v -> FilterChip(selected = v == selected, onClick = { onPick(v) }, label = { Text(label(v)) }) }
    }
}

@Composable
private fun SettingsProtectionRow(value: SettingsProtection, enabled: Boolean, onChange: (SettingsProtection) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        ListRow("Protect Settings", subtitle = protectionLabel(value), enabled = enabled, onClick = { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            SettingsProtection.entries.forEach { v ->
                DropdownMenuItem(text = { Text(protectionLabel(v)) }, onClick = { onChange(v); open = false })
            }
        }
    }
}

@Composable
private fun PinDialog(title: String, onDismiss: () -> Unit, onSubmit: (String) -> Boolean) {
    var pin by remember { mutableStateOf("") }
    var error by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                value = pin,
                onValueChange = { v -> if (v.length <= 8 && v.all { it.isDigit() }) { pin = v; error = false } },
                isError = error,
                supportingText = { if (error) Text("Try again") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            )
        },
        confirmButton = { TextButton(onClick = { if (!onSubmit(pin)) { error = true; pin = "" } }) { Text("OK") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun protectionLabel(v: SettingsProtection) = when (v) {
    SettingsProtection.OFF -> "Off"
    SettingsProtection.BYPASS_SCREENS -> "Only screens that turn Gatekeeper off"
    SettingsProtection.ALL_SETTINGS -> "All of Settings"
}

private fun timerLabel(minutes: Int) = when {
    minutes >= 7 * 24 * 60 -> "1 week"
    minutes >= 24 * 60 -> "1 day"
    else -> "${minutes / 60} h"
}

private fun methodLine(kind: MethodKind, cooldown: Int, timer: Int) = when (kind) {
    MethodKind.COOLDOWN -> "Unlocking will take $cooldown minutes."
    MethodKind.TIMER -> "It stays locked for ${timerLabel(timer)}."
    MethodKind.PIN -> "Unlocking will need your PIN."
    MethodKind.CHARGER -> "Unlocking will need your charger."
}

private fun methodStatus(m: UnlockMethod) = when (m) {
    is UnlockMethod.Cooldown -> "Unlocking takes ${m.minutes} min."
    is UnlockMethod.Timer -> "Until ${formatTime(m.lockedUntil)}."
    is UnlockMethod.Pin -> "Unlock with your PIN."
    UnlockMethod.Charger -> "Unlock while charging."
}

private fun formatTime(t: Long): String = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(t))

private fun countdown(ms: Long): String {
    val s = (ms / 1000).coerceAtLeast(0)
    return "%d:%02d".format(s / 60, s % 60)
}
