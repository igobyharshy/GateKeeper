package com.igobyharshy.gatekeeper.ui.screens

import com.igobyharshy.gatekeeper.ui.components.GkTopBar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Scaffold
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Computer
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Cable
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Dialpad
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.HourglassBottom
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Splitscreen
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.igobyharshy.gatekeeper.model.SettingsProtection
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.UnlockAction
import com.igobyharshy.gatekeeper.model.UnlockMethod
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.ui.AppViewModel
import com.igobyharshy.gatekeeper.ui.Describe
import com.igobyharshy.gatekeeper.ui.Routes
import com.igobyharshy.gatekeeper.ui.components.BigButton
import com.igobyharshy.gatekeeper.ui.components.BigOutlinedButton
import com.igobyharshy.gatekeeper.ui.components.BigTonalButton
import com.igobyharshy.gatekeeper.ui.components.BottomActions
import com.igobyharshy.gatekeeper.ui.components.ChoiceChips
import com.igobyharshy.gatekeeper.ui.components.Chevron
import com.igobyharshy.gatekeeper.ui.components.GkListItem
import com.igobyharshy.gatekeeper.ui.components.GkScreen
import com.igobyharshy.gatekeeper.ui.components.GkSheet
import com.igobyharshy.gatekeeper.ui.components.Hint
import com.igobyharshy.gatekeeper.ui.components.ListGroup
import com.igobyharshy.gatekeeper.ui.components.LocalSnackbar
import com.igobyharshy.gatekeeper.ui.components.PlainIcon
import com.igobyharshy.gatekeeper.ui.components.SectionLabel
import com.igobyharshy.gatekeeper.ui.components.ShapeIcon
import com.igobyharshy.gatekeeper.ui.components.TabHeader
import com.igobyharshy.gatekeeper.ui.theme.Gk
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.igobyharshy.gatekeeper.cloud.PartnerUnlock
import com.igobyharshy.gatekeeper.model.PendingUnlock

@Composable
internal fun rememberNow(): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    return now
}

fun methodIcon(m: UnlockMethod): ImageVector = when (m) {
    is UnlockMethod.Cooldown -> Icons.Rounded.HourglassBottom
    is UnlockMethod.Timer -> Icons.Rounded.Timer
    is UnlockMethod.Pin -> Icons.Rounded.Dialpad
    UnlockMethod.Charger -> Icons.Rounded.Cable
    UnlockMethod.Partner -> Icons.Rounded.Groups
}

/** 5a · off, 5f · on, 6c · unlocked for a while. */
@Composable
fun StrictScreen(vm: AppViewModel, nav: NavHostController) {
    Column(Modifier.fillMaxSize().background(Gk.colors.background)) {
        GkTopBar("Strict Mode", onNav = { nav.popBackStack() })
        Box(Modifier.weight(1f)) {
            Scaffold(containerColor = Gk.colors.background, snackbarHost = { SnackbarHost(LocalSnackbar.current) }) { pad ->
                StrictTab(vm, nav, Modifier.padding(pad), header = false)
            }
        }
    }
}

@Composable
fun StrictTab(vm: AppViewModel, nav: NavHostController, modifier: Modifier, header: Boolean = true) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val strict = state.strict
    val now = rememberNow()
    LaunchedEffect(now) { StrictModeManager.tick(vm.store) }
    val locked = strict.isLocked(now)
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    var confirmOn by remember { mutableStateOf(false) }
    var unlockSheet by remember { mutableStateOf(false) }
    var pinFor by remember { mutableStateOf<UnlockAction?>(null) }
    var notice by remember { mutableStateOf<Pair<String, String?>?>(null) }
    var unlockLength by remember { mutableStateOf(false) }

    // A partner decides (Build 35): ask, and it unlocks when one allows it (the service checks every 15 s).
    fun askPartner(action: UnlockAction, minutes: Int) {
        unlockSheet = false
        scope.launch {
            val err = withContext(Dispatchers.IO) { PartnerUnlock.ask(context, action, minutes) }
            when {
                err == null -> notice = (if (action == UnlockAction.TURN_OFF) "Asked to turn it off" else "Asked to unlock for $minutes minutes") to
                    (if (action == UnlockAction.TURN_OFF) "Strict Mode turns off as soon as a partner allows it." else "It unlocks as soon as a partner allows it.")
                err == "Add a partner first" -> {
                    // No partner left: an hour's wait instead of never.
                    vm.store.updateStrict { it.copy(pending = PendingUnlock(action, System.currentTimeMillis() + 60 * 60_000L)) }
                    nav.navigate(Routes.COOLDOWN)
                }
                else -> notice = err to null
            }
        }
    }

    fun request(action: UnlockAction) {
        unlockSheet = false
        when (val r = StrictModeManager.request(context, vm.store, action)) {
            StrictModeManager.Result.Applied -> scope.launch {
                snackbar.showSnackbar(if (action == UnlockAction.TURN_OFF) "Strict Mode is off" else "Unlocked for ${Describe.durationLong(state.settings.unlockAgainMinutes)}")
            }
            is StrictModeManager.Result.Waiting -> nav.navigate(Routes.COOLDOWN)
            is StrictModeManager.Result.LockedUntil -> notice = "Locked until ${Describe.clockAt(r.time)}" to "You can't end a timer early."
            StrictModeManager.Result.NeedsPin -> pinFor = action
            StrictModeManager.Result.NeedsCharger -> notice = "Plug in your charger" to "Then try again. It unlocks only while charging."
            StrictModeManager.Result.AskPartner -> askPartner(action, state.settings.unlockAgainMinutes)
        }
    }

    Column(modifier.fillMaxSize()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (header) TabHeader("Strict Mode", null)
            StrictStatusCard(strict, locked, now)
            SectionLabel("Settings")
            ListGroup {
                item {
                    GkListItem("Unlock method", Describe.method(strict.method), leading = { PlainIcon(methodIcon(strict.method)) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.UNLOCK_METHOD) })
                }
                item {
                    GkListItem(
                        "Unlock length", "Unlocking lasts ${Describe.duration(state.settings.unlockAgainMinutes)}",
                        leading = { PlainIcon(Icons.Rounded.Timer) }, trailing = { Chevron() }, enabled = !locked, onClick = { unlockLength = true },
                    )
                }
                item {
                    GkListItem("Advanced options", "Settings, App info, uninstall", leading = { PlainIcon(Icons.Rounded.Tune) }, trailing = { Chevron() }, onClick = { nav.navigate(Routes.ADVANCED) })
                }
            }
            if (!strict.enabled) {
                SectionLabel("When it's on, you can't")
                listOf("Let this phone drop a rule or a profile", "Get around blocking in Settings", "Change these settings").forEach {
                    Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Icon(Icons.Rounded.Close, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
        BottomActions {
            when {
                !strict.enabled -> BigButton("Turn on", { confirmOn = true }, icon = Icons.Rounded.Lock)
                locked -> BigTonalButton("Unlock", {
                    if (strict.method is UnlockMethod.Timer) request(UnlockAction.TURN_OFF) else unlockSheet = true
                }, icon = Icons.Rounded.LockOpen)
                else -> {
                    BigButton("Lock now", { StrictModeManager.lockNow(vm.store) }, icon = Icons.Rounded.Lock)
                    TextButton(onClick = { StrictModeManager.apply(vm.store, UnlockAction.TURN_OFF) }) { Text("Turn off Strict Mode") }
                }
            }
        }
    }

    if (unlockLength) {
        GkSheet({ unlockLength = false }, "Unlock length", "How long Strict Mode stays unlocked before it locks again.") {
            ChoiceChips(listOf(5, 15, 30, 60), state.settings.unlockAgainMinutes, { Describe.duration(it) }) { m ->
                vm.store.updateSettings { it.copy(unlockAgainMinutes = m) }
            }
            Spacer(Modifier.height(8.dp))
            BigButton("Done", { unlockLength = false })
        }
    }
    if (confirmOn) {
        val askAdmin = strict.preventUninstall && !Permissions.granted(context, Permission.DEVICE_ADMIN)
        GkSheet({ confirmOn = false }, "Turn on Strict Mode?", turnOnLine(strict.method) + if (askAdmin) " Next, Android asks to let Gatekeeper prevent its own uninstall." else "") {
            BigButton("Turn on", {
                confirmOn = false
                StrictModeManager.turnOn(vm.store)
                if (askAdmin) Permissions.settingsIntent(context, Permission.DEVICE_ADMIN)?.let { runCatching { context.startActivity(it) } }
                scope.launch { snackbar.showSnackbar("Strict Mode is on") }
            }, icon = Icons.Rounded.Lock)
            TextButton(onClick = { confirmOn = false }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Not yet") }
        }
    }

    // 6a · Choose first, then the method runs.
    if (unlockSheet) {
        val minutes = state.settings.unlockAgainMinutes
        GkSheet(
            onDismiss = { unlockSheet = false },
            title = "Unlock Strict Mode",
            subtitle = when (strict.method) {
                is UnlockMethod.Cooldown -> "Choose before the cooldown starts."
                is UnlockMethod.Pin -> "Choose, then enter the PIN."
                UnlockMethod.Partner -> "A partner allows it in Gatekeeper or from their phone."
                else -> "Plug in your charger, then choose."
            },
        ) {
            if (strict.method == UnlockMethod.Partner) {
                BigButton("Ask for 15 minutes", { askPartner(UnlockAction.UNLOCK_FOR_A_WHILE, 15) })
                BigTonalButton("Ask for 30 minutes", { askPartner(UnlockAction.UNLOCK_FOR_A_WHILE, 30) })
                TextButton(onClick = { askPartner(UnlockAction.TURN_OFF, 0) }, modifier = Modifier.fillMaxWidth()) { Text("Ask to turn it off") }
            } else {
                BigButton("Unlock for ${Describe.durationLong(minutes)}", { request(UnlockAction.UNLOCK_FOR_A_WHILE) })
                TextButton(onClick = { request(UnlockAction.TURN_OFF) }, modifier = Modifier.fillMaxWidth()) { Text("Turn off Strict Mode") }
            }
        }
    }

    pinFor?.let { action ->
        PinSheet("Enter the PIN", null, "Unlock", onDismiss = { pinFor = null }) { pin ->
            val ok = StrictModeManager.verifyPin(vm.store, pin, action)
            if (ok) {
                pinFor = null
                scope.launch { snackbar.showSnackbar(if (action == UnlockAction.TURN_OFF) "Strict Mode is off" else "Unlocked for ${Describe.durationLong(state.settings.unlockAgainMinutes)}") }
            }
            ok
        }
    }
    notice?.let { msg ->
        GkSheet({ notice = null }, msg.first, msg.second) {
            BigTonalButton("OK", { notice = null })
        }
    }
}

private fun turnOnLine(m: UnlockMethod) = when (m) {
    is UnlockMethod.Cooldown -> "Unlocking will take a ${m.minutes}-minute cooldown."
    is UnlockMethod.Timer -> "It stays on for ${Describe.duration(m.minutes)}. You can't end a timer early."
    is UnlockMethod.Pin -> "Unlocking will need the PIN."
    UnlockMethod.Charger -> "Unlocking will need your charger."
    UnlockMethod.Partner -> "Unlocking will need a partner's OK."
}

@Composable
private fun StrictStatusCard(strict: StrictMode, locked: Boolean, now: Long) {
    val c = MaterialTheme.colorScheme
    val timer = strict.method as? UnlockMethod.Timer
    val look = when {
        !strict.enabled -> Look("Off", "Locks your profiles so they can't be changed.", c.surfaceContainerHigh, c.surfaceContainerHighest, c.onSurfaceVariant, true)
        locked -> Look(
            "On",
            if (timer != null) "Locked until ${Describe.clockAt(timer.lockedUntil)}." else "Your profiles are locked.",
            c.primaryContainer, c.primary, c.onPrimary, true,
        )
        else -> Look("Unlocked", "Locks again in ${Describe.countdown((strict.unlockedUntil ?: now) - now)}.", c.secondaryContainer, c.secondary, c.onSecondary, false)
    }
    Surface(shape = RoundedCornerShape(28.dp), color = look.bg, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
        Row(Modifier.padding(24.dp), verticalAlignment = Alignment.CenterVertically) {
            ShapeIcon(if (look.lock) Icons.Rounded.Lock else Icons.Rounded.LockOpen, 72.dp, look.shape, look.icon, MaterialShapes.Cookie9Sided, 24.dp)
            Column(Modifier.padding(start = 20.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(look.title, style = MaterialTheme.typography.headlineSmall)
                Text(look.body, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

// 5b · Unlock method -----------------------------------------------------------------------------------

private enum class MethodKind { COOLDOWN, TIMER, PIN, CHARGER, PARTNER }

private data class MethodRow(val kind: MethodKind, val title: String, val line: String, val icon: ImageVector)

private data class Look(
    val title: String,
    val body: String,
    val bg: androidx.compose.ui.graphics.Color,
    val shape: androidx.compose.ui.graphics.Color,
    val icon: androidx.compose.ui.graphics.Color,
    val lock: Boolean,
)

private fun kindOf(m: UnlockMethod) = when (m) {
    is UnlockMethod.Cooldown -> MethodKind.COOLDOWN
    is UnlockMethod.Timer -> MethodKind.TIMER
    is UnlockMethod.Pin -> MethodKind.PIN
    UnlockMethod.Charger -> MethodKind.CHARGER
    UnlockMethod.Partner -> MethodKind.PARTNER
}

@Composable
fun UnlockMethodScreen(vm: AppViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    val strict = state.strict
    val editable = !strict.enabled
    val current = kindOf(strict.method)
    var sheet by remember { mutableStateOf<MethodKind?>(null) }
    var settingPin by remember { mutableStateOf(false) }

    val rows = listOf(
        MethodRow(MethodKind.COOLDOWN, "Cooldown", "Wait before it unlocks", Icons.Rounded.HourglassBottom),
        MethodRow(MethodKind.TIMER, "Timer", "Locked until a set time", Icons.Rounded.Timer),
        MethodRow(MethodKind.PIN, "PIN", "Someone else keeps the PIN", Icons.Rounded.Dialpad),
        MethodRow(MethodKind.CHARGER, "Charger", "Unlocks only while charging", Icons.Rounded.Cable),
        MethodRow(MethodKind.PARTNER, "A partner", "You ask, a partner allows it", Icons.Rounded.Groups),
    )

    GkScreen(title = "Unlock method", onNav = onBack) {
        Hint(if (editable) "Choose how you unlock Strict Mode." else "Turn off Strict Mode to change this.", Modifier.padding(bottom = 8.dp))
        ListGroup {
            rows.forEach { r ->
                val selected = r.kind == current
                item(selected = selected) {
                    GkListItem(
                        r.title,
                        if (selected) "${Describe.method(strict.method).substringAfter(" · ", "").ifEmpty { r.line }}" else r.line,
                        leading = { PlainIcon(r.icon) },
                        trailing = { if (selected) Icon(Icons.Rounded.CheckCircle, null, tint = MaterialTheme.colorScheme.primary) else Chevron() },
                        headlineColor = if (selected) Gk.colors.onSelected else MaterialTheme.colorScheme.onSurface,
                        enabled = editable || selected,
                        onClick = if (editable) ({ if (r.kind == MethodKind.PIN) settingPin = true else sheet = r.kind }) else null,
                    )
                }
            }
        }
    }

    when (sheet) {
        MethodKind.COOLDOWN -> {
            var minutes by remember { mutableStateOf((strict.method as? UnlockMethod.Cooldown)?.minutes ?: 15) }
            GkSheet({ sheet = null }, "Cooldown", "How long you wait before unlocking.") {
                ChoiceChips(listOf(1, 2, 3, 5, 10, 15, 30), minutes, { "$it min" }) { minutes = it }
                Spacer(Modifier.height(8.dp))
                BigButton("Use cooldown", { StrictModeManager.setMethod(vm.store, UnlockMethod.Cooldown(minutes)); sheet = null })
            }
        }
        MethodKind.TIMER -> {
            var minutes by remember { mutableStateOf((strict.method as? UnlockMethod.Timer)?.minutes ?: 120) }
            val until = Describe.clockAt(System.currentTimeMillis() + minutes * 60_000L)
            GkSheet({ sheet = null }, "Timer", "Strict Mode stays on for this long once you turn it on.") {
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(Describe.duration(minutes), style = MaterialTheme.typography.displaySmall)
                    if (minutes < 24 * 60) Text("until $until", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(bottom = 6.dp))
                }
                ChoiceChips(listOf(60, 120, 240, 480, 24 * 60, 7 * 24 * 60), minutes, {
                    when (it) { 24 * 60 -> "1 day"; 7 * 24 * 60 -> "1 week"; else -> Describe.duration(it) }
                }) { minutes = it }
                Hint("You can't end a timer early.", Modifier.padding(top = 4.dp))
                Spacer(Modifier.height(8.dp))
                BigButton("Use timer", { StrictModeManager.setMethod(vm.store, UnlockMethod.Timer(minutes = minutes)); sheet = null })
            }
        }
        MethodKind.PIN -> Unit // its own sheet: PinSheet below
        MethodKind.CHARGER -> GkSheet({ sheet = null }, "Charger", "Strict Mode unlocks only while your phone is charging.") {
            BigButton("Use charger", { StrictModeManager.setMethod(vm.store, UnlockMethod.Charger); sheet = null })
        }
        MethodKind.PARTNER -> {
            val context = LocalContext.current
            var list by remember { mutableStateOf<List<PartnerUnlock.Choice>?>(null) }
            var chosen by remember { mutableStateOf(strict.partners.toSet()) }
            LaunchedEffect(Unit) { list = withContext(Dispatchers.IO) { PartnerUnlock.partners(context) } ?: emptyList() }
            GkSheet({ sheet = null }, "A partner", "You ask to unlock for 15 or 30 minutes or to turn it off. They allow it in Gatekeeper or from their phone's notification.") {
                val all = list.orEmpty()
                // Ticked: the saved choice, or everyone when nothing (or no one still a partner) is chosen.
                val ticked = chosen.filter { id -> all.any { it.id == id } }.toSet().ifEmpty { all.map { it.id }.toSet() }
                if (all.isNotEmpty()) {
                    Text("Who gets the ask", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Column {
                        all.forEach { p ->
                            val on = p.id in ticked
                            val last = on && ticked.size == 1
                            Row(
                                Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                    .toggleable(on, enabled = !last, role = Role.Checkbox) {
                                        chosen = (if (on) ticked - p.id else ticked + p.id).let { n -> if (n.size == all.size) emptySet() else n }
                                    },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Text(p.name, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                                Checkbox(checked = on, onCheckedChange = null)
                            }
                        }
                    }
                } else if (list != null) {
                    Hint("Add a partner in Partners first.")
                }
                Spacer(Modifier.height(8.dp))
                BigButton("Use a partner", {
                    StrictModeManager.setMethod(vm.store, UnlockMethod.Partner)
                    vm.store.updateStrict { it.copy(partners = chosen.toList()) }
                    sheet = null
                }, enabled = all.isNotEmpty())
            }
        }
        null -> Unit
    }

    if (settingPin) {
        var first by remember { mutableStateOf<String?>(null) }
        PinSheet(
            if (first == null) "Choose a PIN" else "Enter it again",
            if (first == null) "Hand your phone to someone you trust. They choose 4 to 8 digits and keep them." else "The same digits, to be sure.",
            if (first == null) "Next" else "Use this PIN",
            onDismiss = { settingPin = false },
        ) { pin ->
            val f = first
            when {
                f == null -> if (pin.length >= 4) { first = pin; true } else false
                f == pin -> { StrictModeManager.setMethod(vm.store, UnlockMethod.Pin(StrictModeManager.hash(pin))); settingPin = false; true }
                else -> { first = null; false }
            }
        }
    }
}

/** A PIN, typed in a sheet: [onSubmit] returns false to clear it and say so. */
@Composable
fun PinSheet(title: String, subtitle: String?, action: String, onDismiss: () -> Unit, onSubmit: (String) -> Boolean) {
    var pin by remember(title) { mutableStateOf("") }
    var error by remember(title) { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(title) { runCatching { focus.requestFocus() } }
    GkSheet(onDismiss, title, subtitle) {
        OutlinedTextField(
            value = pin,
            onValueChange = { v -> if (v.length <= 8 && v.all { it.isDigit() }) { pin = v; error = false } },
            isError = error,
            supportingText = { Text(if (error) "That's not it. Try again." else "4 to 8 digits") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { if (pin.length >= 4 && !onSubmit(pin)) { error = true; pin = "" } }),
            modifier = Modifier.fillMaxWidth().focusRequester(focus),
        )
        BigButton(action, { if (!onSubmit(pin)) { error = true; pin = "" } }, enabled = pin.length >= 4)
    }
}

// 5c · Advanced options ------------------------------------------------------------------------------------

@Composable
fun AdvancedOptionsScreen(vm: AppViewModel, onBack: () -> Unit) {
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    val s = state.strict
    val editable = !s.isLocked()
    fun update(t: (StrictMode) -> StrictMode) = vm.store.updateStrict(t)

    GkScreen(title = "Advanced options", onNav = onBack) {
        if (!editable) Hint("Unlock Strict Mode to change these.", Modifier.padding(bottom = 4.dp))
        SectionLabel("Settings app", Modifier.padding(bottom = 0.dp))
        ListGroup {
            listOf(
                SettingsProtection.OFF to "Don't block Settings",
                SettingsProtection.BYPASS_SCREENS to "Block only bypass screens",
                SettingsProtection.ALL_SETTINGS to "Block all of Settings",
            ).forEach { (v, label) ->
                val selected = s.settingsProtection == v
                item(selected = selected) {
                    GkListItem(
                        label,
                        if (v == SettingsProtection.BYPASS_SCREENS) "Recommended" else null,
                        leading = { RadioButton(selected = selected, onClick = null, enabled = editable) },
                        headlineColor = if (selected) Gk.colors.onSelected else MaterialTheme.colorScheme.onSurface,
                        enabled = editable,
                        onClick = { update { it.copy(settingsProtection = v) } },
                    )
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        ListGroup {
            item {
                SwitchItem("Block Gatekeeper's App info", "Stops force-stop and disable", Icons.Rounded.Info, s.blockOwnAppInfo, editable) { v -> update { it.copy(blockOwnAppInfo = v) } }
            }
        }
        SectionLabel("More protection")
        ListGroup {
            item {
                SwitchItem("Prevent uninstall", null, Icons.Rounded.Delete, s.preventUninstall, editable) { v ->
                    update { it.copy(preventUninstall = v) }
                    if (v && s.enabled && !Permissions.granted(context, Permission.DEVICE_ADMIN)) {
                        Permissions.settingsIntent(context, Permission.DEVICE_ADMIN)?.let { runCatching { context.startActivity(it) } }
                    }
                }
            }
            item { SwitchItem("Block recent apps", null, Icons.Rounded.Apps, s.blockRecents, editable) { v -> update { it.copy(blockRecents = v) } } }
            item { SwitchItem("Block split screen", null, Icons.Rounded.Splitscreen, s.blockSplitScreen, editable) { v -> update { it.copy(blockSplitScreen = v) } } }
            item { SwitchItem("Block power menu", null, Icons.Rounded.PowerSettingsNew, s.blockPowerMenu, editable) { v -> update { it.copy(blockPowerMenu = v) } } }
            item { SwitchItem("Block notification shade", null, Icons.Rounded.Notifications, s.blockNotificationShade, editable) { v -> update { it.copy(blockNotificationShade = v) } } }
        }
    }
}

@Composable
fun SwitchItem(title: String, subtitle: String?, icon: ImageVector?, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    GkListItem(
        title,
        subtitle,
        leading = if (icon != null) ({ PlainIcon(icon) }) else null,
        trailing = { GkSwitch(checked, onChange, enabled) },
        enabled = enabled,
        onClick = { onChange(!checked) },
    )
}

// 6b / 6d · Cooldown ---------------------------------------------------------------------------------------

/** Counts down while it's open. Leaving the screen cancels the unlock. */
@Composable
fun CooldownScreen(vm: AppViewModel, onDone: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    val pending = state.strict.pending
    val snackbar = LocalSnackbar.current
    val scope = rememberCoroutineScope()
    val now = rememberNow()
    var finished by remember { mutableStateOf(false) }
    val total = remember { ((state.strict.method as? UnlockMethod.Cooldown)?.minutes ?: 15) * 60_000L }

    fun cancel() {
        if (!finished) StrictModeManager.cancelPending(vm.store)
        finished = true
        onDone()
    }

    if (pending == null) {
        LaunchedEffect(Unit) { if (!finished) onDone() }
        return
    }
    val left = pending.readyAt - now
    LaunchedEffect(left <= 0) {
        if (left <= 0 && !finished) {
            finished = true
            StrictModeManager.apply(vm.store, pending.action)
            onDone()
            scope.launch {
                snackbar.showSnackbar(if (pending.action == UnlockAction.TURN_OFF) "Strict Mode is off" else "Unlocked for ${Describe.durationLong(state.settings.unlockAgainMinutes)}")
            }
        }
    }

    BackHandler { cancel() }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_STOP && !finished) { StrictModeManager.cancelPending(vm.store); finished = true; onDone() } }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    val view = LocalView.current
    DisposableEffect(Unit) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }

    val c = MaterialTheme.colorScheme
    val progress = (1f - left.toFloat() / total).coerceIn(0f, 1f)
    Column(Modifier.fillMaxSize().background(c.surface).statusBarsPadding()) {
        IconButton(onClick = ::cancel, modifier = Modifier.padding(4.dp)) { Icon(Icons.Rounded.Close, "Cancel") }
        Column(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.padding(top = 32.dp).size(260.dp), contentAlignment = Alignment.Center) {
                Canvas(Modifier.fillMaxSize()) {
                    val stroke = 16.dp.toPx()
                    val inset = stroke / 2
                    val arcSize = Size(size.width - stroke, size.height - stroke)
                    drawArc(c.secondaryContainer, 0f, 360f, false, Offset(inset, inset), arcSize, style = Stroke(stroke))
                    drawArc(c.primary, -90f, 360f * progress, false, Offset(inset, inset), arcSize, style = Stroke(stroke, cap = StrokeCap.Round))
                }
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(Describe.countdown(left), style = MaterialTheme.typography.displayLarge)
                    Text("cooldown", style = MaterialTheme.typography.titleMedium, color = c.onSurfaceVariant)
                }
            }
            Spacer(Modifier.height(40.dp))
            Text(
                if (pending.action == UnlockAction.TURN_OFF) "Then Strict Mode turns off" else "Then you get ${Describe.durationLong(state.settings.unlockAgainMinutes)} to make changes",
                style = MaterialTheme.typography.headlineSmall,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(8.dp))
            Text("Stay on this screen. Leaving cancels it.", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, textAlign = TextAlign.Center)
        }
        BottomActions(divider = false) { BigOutlinedButton("Cancel", ::cancel) }
    }
}
