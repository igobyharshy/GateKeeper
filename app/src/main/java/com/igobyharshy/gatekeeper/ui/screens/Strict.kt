package com.igobyharshy.gatekeeper.ui.screens

import com.igobyharshy.gatekeeper.ui.components.GkTopBar
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Scaffold
import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Splitscreen
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import com.igobyharshy.gatekeeper.ui.components.GkSwitch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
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
import com.igobyharshy.gatekeeper.ui.components.BigTonalButton
import com.igobyharshy.gatekeeper.ui.components.BottomActions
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
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.graphics.Color
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.fillMaxHeight
import com.igobyharshy.gatekeeper.ui.components.HoursMinutesPicker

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
    var hoursSheet by remember { mutableStateOf(false) }

    // A partner decides (Build 35): ask, and it unlocks when one allows it (the service checks every 15 s).
    fun askPartner(action: UnlockAction, minutes: Int) {
        unlockSheet = false
        scope.launch {
            val err = withContext(Dispatchers.IO) { PartnerUnlock.ask(context, action, minutes) }
            when {
                err == null -> notice = (if (action == UnlockAction.TURN_OFF) "Asked to turn it off" else "Asked to unlock for ${Describe.durationLong(minutes)}") to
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
            is StrictModeManager.Result.LockedUntil -> notice = "Locked until ${Describe.clockAt(r.time)}" to
                (if (strict.quickActive()) "It can't be ended early." else "You can't end a timer early.")
            StrictModeManager.Result.NeedsPin -> pinFor = action
            StrictModeManager.Result.NeedsCharger -> notice = "Plug in your charger" to "Then try again. It unlocks only while charging."
            StrictModeManager.Result.AskPartner -> askPartner(action, state.settings.unlockAgainMinutes.coerceIn(1, MAX_UNLOCK))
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
                    // Like the computers': locked during these hours, free outside them. A Timer ignores hours.
                    val timer = strict.method is UnlockMethod.Timer
                    GkListItem(
                        "Only at certain hours",
                        when { timer -> "Not with a timer"; strict.hours.on -> Describe.strictHours(strict.hours); else -> "Off: locked whenever it's on" },
                        leading = { PlainIcon(Icons.Rounded.Schedule) }, trailing = { Chevron() }, enabled = !locked && !timer, onClick = { hoursSheet = true },
                    )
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
            if (!strict.enabled && !locked) {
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
                strict.quickActive(now) -> BigTonalButton("Unlock", { request(UnlockAction.UNLOCK_FOR_A_WHILE) }, icon = Icons.Rounded.LockOpen)
                !strict.enabled -> BigButton("Turn on", { confirmOn = true }, icon = Icons.Rounded.Lock)
                strict.outsideHours(now) -> BigTonalButton("Turn off", { StrictModeManager.apply(vm.store, UnlockAction.TURN_OFF) }, icon = Icons.Rounded.PowerSettingsNew)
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

    if (hoursSheet) {
        StrictHoursSheet(strict.hours, { h -> vm.store.updateStrict { it.copy(hours = h) } }, { hoursSheet = false })
    }
    if (unlockLength) {
        val minutes = state.settings.unlockAgainMinutes.coerceIn(1, MAX_UNLOCK)
        GkSheet({ unlockLength = false }, "Unlock length") {
            HoursMinutesPicker(minutes, MAX_UNLOCK, { m -> vm.store.updateSettings { it.copy(unlockAgainMinutes = m) } })
            Say("Unlock now and it locks again by itself at ${Describe.whenAt(now + minutes * 60_000L)}.")
            Spacer(Modifier.height(8.dp))
            BigTonalButton("Done", { unlockLength = false })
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
        val minutes = state.settings.unlockAgainMinutes.coerceIn(1, MAX_UNLOCK)
        val m = strict.method
        val wait = (m as? UnlockMethod.Cooldown)?.minutes ?: 0
        val partner = m == UnlockMethod.Partner
        GkSheet(onDismiss = { unlockSheet = false }, title = "Unlock Strict Mode") {
            Say(
                "Either way, it takes " + when (m) {
                    is UnlockMethod.Cooldown -> "a wait of ${Describe.durationLong(m.minutes)}."
                    is UnlockMethod.Pin -> "the PIN."
                    UnlockMethod.Charger -> "your charger plugged in."
                    else -> "a partner's OK."
                },
                Modifier.padding(bottom = 8.dp),
            )
            ChoiceCard(
                Icons.Rounded.LockOpen,
                "Unlock for ${Describe.durationLong(minutes)}",
                if (partner) "Once a partner allows it, then it locks again by itself" else "Locks again by itself at ${Describe.whenAt(now + (wait + minutes) * 60_000L)}",
                primary = true,
            ) { if (partner) askPartner(UnlockAction.UNLOCK_FOR_A_WHILE, minutes) else request(UnlockAction.UNLOCK_FOR_A_WHILE) }
            ChoiceCard(Icons.Rounded.PowerSettingsNew, "Turn Strict Mode off", "Stays off until you turn it on", primary = false) {
                if (partner) askPartner(UnlockAction.TURN_OFF, 0) else request(UnlockAction.TURN_OFF)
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
    is UnlockMethod.Cooldown -> "Unlocking will take a wait of ${Describe.durationLong(m.minutes)}."
    is UnlockMethod.Timer -> "It stays on for ${Describe.duration(m.minutes)}. You can't end a timer early."
    is UnlockMethod.Pin -> "Unlocking will need the PIN."
    UnlockMethod.Charger -> "Unlocking will need your charger."
    UnlockMethod.Partner -> "Unlocking will need a partner's OK."
}

@Composable
private fun StrictStatusCard(strict: StrictMode, locked: Boolean, now: Long) {
    val c = MaterialTheme.colorScheme
    val timer = strict.method as? UnlockMethod.Timer
    val quickUntil = StrictModeManager.quickUntil(strict, now)
    val look = when {
        quickUntil != null -> Look("On", "Locked until ${Describe.clockAt(quickUntil)}.", c.primaryContainer, c.primary, c.onPrimary, true)
        !strict.enabled -> Look("Off", "Locks your profiles so they can't be changed.", c.surfaceContainerHigh, c.surfaceContainerHighest, c.onSurfaceVariant, true)
        strict.outsideHours(now) -> Look("On", "Free outside its hours. Locked ${Describe.strictHours(strict.hours)}.", c.secondaryContainer, c.secondary, c.onSecondary, false)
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
            var minutes by remember { mutableStateOf(((strict.method as? UnlockMethod.Cooldown)?.minutes ?: 15).coerceIn(1, MAX_COOLDOWN)) }
            GkSheet({ sheet = null }, "Cooldown") {
                HoursMinutesPicker(minutes, MAX_COOLDOWN, { minutes = it })
                Say("To unlock, you wait ${Describe.durationLong(minutes)} on a countdown. Leave it and you start over.")
                Spacer(Modifier.height(8.dp))
                BigButton("Use cooldown", { StrictModeManager.setMethod(vm.store, UnlockMethod.Cooldown(minutes)); sheet = null })
            }
        }
        MethodKind.TIMER -> {
            var minutes by remember { mutableStateOf(((strict.method as? UnlockMethod.Timer)?.minutes ?: 120).coerceIn(1, MAX_TIMER)) }
            GkSheet({ sheet = null }, "Timer") {
                HoursMinutesPicker(minutes, MAX_TIMER, { minutes = it })
                Say("Turn it on now and it stays locked until ${Describe.whenAt(System.currentTimeMillis() + minutes * 60_000L)}. Nothing ends it early, this included.")
                Spacer(Modifier.height(8.dp))
                BigButton("Use timer", { StrictModeManager.setMethod(vm.store, UnlockMethod.Timer(minutes = minutes)); sheet = null })
            }
        }
        MethodKind.PIN -> Unit // its own sheet: PinSheet below
        MethodKind.CHARGER -> {
            val context = LocalContext.current
            val charging = remember { StrictModeManager.isCharging(context) }
            val c = MaterialTheme.colorScheme
            GkSheet({ sheet = null }, "Charger") {
                Surface(shape = RoundedCornerShape(16.dp), color = if (charging) c.secondaryContainer else c.surfaceContainerHigh, modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Box(Modifier.size(48.dp).background(c.surface, CircleShape), contentAlignment = Alignment.Center) {
                            Icon(Icons.Rounded.Cable, null, tint = if (charging) c.primary else c.onSurfaceVariant)
                        }
                        Column {
                            Text(if (charging) "Charging now" else "Not charging now", style = MaterialTheme.typography.titleMedium)
                            Text(if (charging) "Unlocking would work right now." else "Unlocking waits until it's plugged in.", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                Say("Unlocking works only while your phone is charging. Keep the charger somewhere you'd have to walk to.")
                Spacer(Modifier.height(8.dp))
                BigButton("Use charger", { StrictModeManager.setMethod(vm.store, UnlockMethod.Charger); sheet = null })
            }
        }
        MethodKind.PARTNER -> {
            val context = LocalContext.current
            var list by remember { mutableStateOf<List<PartnerUnlock.Choice>?>(null) }
            var chosen by remember { mutableStateOf(strict.partners.toSet()) }
            LaunchedEffect(Unit) { list = withContext(Dispatchers.IO) { PartnerUnlock.partners(context) } ?: emptyList() }
            val length = Describe.durationLong(state.settings.unlockAgainMinutes.coerceIn(1, MAX_UNLOCK))
            GkSheet({ sheet = null }, "A partner") {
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
                Say("You ask to unlock for $length, or to turn it off. They answer from Gatekeeper or a notification.")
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
        var mismatch by remember { mutableStateOf(false) }
        PinSheet(
            if (first == null) "Choose a PIN" else "Enter it again",
            when {
                first != null -> "The same digits again, to be sure."
                mismatch -> "They didn't match. Choose it again."
                else -> "Hand your phone to someone you trust. They choose 4 to 8 digits and keep them."
            },
            if (first == null) "Next" else "Use this PIN",
            onDismiss = { settingPin = false },
        ) { pin ->
            val f = first
            when {
                f == null -> if (pin.length >= 4) { first = pin; mismatch = false; true } else false
                f == pin -> { StrictModeManager.setMethod(vm.store, UnlockMethod.Pin(StrictModeManager.hash(pin))); settingPin = false; true }
                else -> { first = null; mismatch = true; true }
            }
        }
    }
}

/** A PIN, typed on its own keypad in the sheet (no system keyboard): [onSubmit] returns false to clear it and say so. */
@Composable
fun PinSheet(title: String, subtitle: String?, action: String, onDismiss: () -> Unit, onSubmit: (String) -> Boolean) {
    var pin by remember(title, subtitle) { mutableStateOf("") }
    var error by remember(title, subtitle) { mutableStateOf(false) }
    GkSheet(onDismiss, title, if (error) "That's not it. Try again." else subtitle) {
        PinKeypad(pin, error) { pin = it; error = false }
        BigButton(action, { if (!onSubmit(pin)) { error = true; pin = "" } }, enabled = pin.length >= 4)
    }
}

/** Dots for the digits so far, then a 3 × 4 keypad. */
@Composable
private fun PinKeypad(pin: String, error: Boolean, onPin: (String) -> Unit) {
    val c = MaterialTheme.colorScheme
    fun press(k: String) { if (k == "del") onPin(pin.dropLast(1)) else if (pin.length < 8) onPin(pin + k) }
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Row(
            Modifier.height(16.dp).semantics { contentDescription = "${pin.length} digits entered" },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            repeat(maxOf(4, minOf(8, pin.length + 1))) { i ->
                val on = i < pin.length
                Box(
                    Modifier.size(14.dp).clip(CircleShape)
                        .background(if (on) c.primary else Color.Transparent)
                        .border(if (on) 0.dp else 2.dp, if (error) c.error else c.outline, CircleShape),
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("", "0", "del")).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                    row.forEach { k ->
                        if (k.isEmpty()) Spacer(Modifier.size(72.dp, 56.dp))
                        else {
                            val off = k == "del" && pin.isEmpty()
                            Surface(
                                onClick = { press(k) },
                                enabled = !off,
                                shape = CircleShape,
                                color = if (k == "del") Color.Transparent else c.surfaceContainerHigh,
                                contentColor = c.onSurface,
                                modifier = Modifier.size(72.dp, 56.dp).semantics { if (k == "del") contentDescription = "Delete" },
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    if (k == "del") Icon(Icons.AutoMirrored.Rounded.Backspace, null, tint = c.onSurfaceVariant.copy(alpha = if (off) 0.38f else 1f))
                                    else Text(k, fontSize = 28.sp, lineHeight = 36.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** One plain sentence under a control: what will happen. */
@Composable
private fun Say(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = modifier)
}

/** A whole-row choice in a sheet: icon, title, one line, chevron. */
@Composable
private fun ChoiceCard(icon: ImageVector, title: String, line: String, primary: Boolean, onClick: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = if (primary) c.primaryContainer else c.surfaceContainerHigh,
        contentColor = if (primary) c.onPrimaryContainer else c.onSurface,
        modifier = Modifier.fillMaxWidth().heightIn(min = 72.dp),
    ) {
        Row(Modifier.padding(start = 16.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Box(Modifier.size(40.dp).background(c.surface, CircleShape), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = if (primary) c.primary else c.onSurfaceVariant)
            }
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(line, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.alpha(0.85f))
            }
            Chevron()
        }
    }
}

private const val MAX_COOLDOWN = 24 * 60
private const val MAX_TIMER = 7 * 24 * 60
/** A partner's ask can be at most 2 hours, so every method uses the same limit. */
private const val MAX_UNLOCK = 120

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
    val length = Describe.durationLong(state.settings.unlockAgainMinutes)
    Column(Modifier.fillMaxSize().background(c.surface).statusBarsPadding()) {
        Column(
            Modifier.weight(1f).fillMaxWidth().padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        ) {
            Text(if (pending.action == UnlockAction.TURN_OFF) "Turning Strict Mode off" else "Unlocking for $length", style = MaterialTheme.typography.titleMedium, color = c.onSurfaceVariant)
            val long = left >= 3_600_000L
            Text(
                Describe.countdown(left),
                style = MaterialTheme.typography.displayLarge.copy(
                    fontSize = if (long) 64.sp else 88.sp, lineHeight = if (long) 72.sp else 96.sp,
                    letterSpacing = if (long) (-0.5).sp else (-1).sp, fontFeatureSettings = "tnum",
                ),
                modifier = Modifier.semantics { contentDescription = "${Describe.countdown(left)} left" },
            )
            Box(Modifier.widthIn(max = 320.dp).fillMaxWidth().height(4.dp).clip(CircleShape).background(c.surfaceContainerHighest)) {
                Box(Modifier.fillMaxWidth(progress).fillMaxHeight().background(c.primary))
            }
            Text(
                "Ready at ${Describe.whenAt(pending.readyAt)}. Stay on this screen: leaving it starts the wait over.",
                style = MaterialTheme.typography.bodyLarge,
                color = c.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = 300.dp),
            )
        }
        BottomActions(divider = false) { BigTonalButton("Stay locked", ::cancel) }
    }
}
