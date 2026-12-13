package com.igobyharshy.gatekeeper.block.anchors

import android.provider.Settings
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.igobyharshy.gatekeeper.ui.components.AppIcon
import com.igobyharshy.gatekeeper.ui.components.GkCard
import com.igobyharshy.gatekeeper.ui.components.IconCircle
import kotlin.math.PI
import kotlin.math.cos
import kotlinx.coroutines.delay

/*
 * The block screen's panel: "What's going on?" (when the person turned it on), then the Instead card
 * with one anchor chosen by their plan. Drawn in the accessibility overlay: no dialogs, no sheets,
 * everything opens in place. Plain words, no streaks, nothing that holds Close back.
 */

/** The Android setting "Remove animations": the breathing circle then stays still. */
@Composable
fun rememberReduceMotion(): Boolean {
    val context = LocalContext.current
    return remember {
        runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)
    }
}

/** The block screen's panel. Logs what happens to this block's journal entry; nothing here delays Close. */
@Composable
fun BlockAnchors(s: BlockAnchorState, modifier: Modifier = Modifier, reduceMotion: Boolean = rememberReduceMotion()) {
    val plan = s.plan
    var feeling by remember { mutableStateOf<String?>(null) }
    var shownId by remember { mutableStateOf<String?>(null) }
    var chosenId by remember { mutableStateOf<String?>(null) }
    var breathing by remember { mutableStateOf(false) }
    var breathedS by remember { mutableIntStateOf(0) }
    var liveS by remember { mutableIntStateOf(0) }
    var note by remember { mutableStateOf("") }
    val order = remember(feeling) { pickOrder(plan, PickContext(s.now, feeling, s.journal, blocked = { !s.canUse(it) }, currentId = s.entryId)) }
    val current = order.firstOrNull { it.id == shownId } ?: order.firstOrNull()
    val feelings = remember { if (plan.ask) shownFeelings(plan) else emptyList() }
    val onScreen by rememberUpdatedState(current?.id)

    fun breathed(total: Int) {
        if (total <= 0) return
        s.log { e ->
            val counts = e.acted == null && total >= BREATHE_COUNTS_S
            e.copy(breathedS = total, acted = if (counts) "breathed" else e.acted, anchor = if (counts) BREATHE_ID else e.anchor)
        }
    }

    // When the block screen goes: when it closed, the anchor on screen, the words, any breathing.
    DisposableEffect(Unit) {
        onDispose {
            val total = breathedS + liveS
            val words = note.trim().take(Limits.ENTRY_NOTE).ifEmpty { null }
            s.log { e ->
                val counts = e.acted == null && total >= BREATHE_COUNTS_S
                e.copy(
                    closedAt = e.closedAt ?: System.currentTimeMillis(),
                    anchor = e.anchor ?: if (counts) BREATHE_ID else onScreen,
                    note = words ?: e.note,
                    breathedS = if (total > 0) total else e.breathedS,
                    acted = if (counts) "breathed" else e.acted,
                )
            }
        }
    }

    val scroll = rememberScrollState()
    Column(modifier.fillMaxWidth().fadeWhenMoreBelow(scroll).verticalScroll(scroll), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (feelings.isNotEmpty()) {
            FeelingSection(
                feelings = feelings,
                picked = feeling,
                onPick = { f ->
                    feeling = f
                    // A new feeling brings its anchors to the front, unless you're already doing one.
                    if (!breathing && chosenId == null) shownId = null
                    s.log { it.copy(feeling = f) }
                },
                note = note,
                onNote = { note = it },
                onNoteDone = { val words = note.trim().ifEmpty { null }; s.log { it.copy(note = words) } },
                inOverlay = s.inOverlay,
            )
        }
        if (current != null) {
            InsteadCard(
                anchor = current,
                more = order.size > 1,
                onAnother = { shownId = order[(order.indexOf(current) + 1) % order.size].id },
                chosen = chosenId == current.id,
                onDid = { chosenId = current.id; s.log { it.copy(acted = "did", anchor = current.id) } },
                onOpen = { a -> if (s.open(a)) s.log { it.copy(acted = "opened", anchor = a.id, closedAt = it.closedAt ?: System.currentTimeMillis()) } },
                appName = s.appName,
                reduceMotion = reduceMotion,
                onBreathing = { breathing = it },
                onSeconds = { liveS = it },
                onBreathEnd = { n -> breathedS += n; liveS = 0; breathed(breathedS) },
            )
        }
    }
}

/** The order for the Strict cooldown: anchors that keep you on the screen. Empty = no card. */
@Composable
fun rememberCooldownAnchors(): List<Anchor> {
    val context = LocalContext.current
    return remember {
        runCatching {
            val plan = AnchorStore.plan(context)
            if (!isSetUp(plan)) return@runCatching emptyList<Anchor>()
            val now = System.currentTimeMillis()
            pickOrder(plan, PickContext(now, journal = AnchorStore.journal(context, now - AnchorStore.KEEP_MS), kinds = Kind.STAY))
        }.getOrDefault(emptyList())
    }
}

/** The Instead card on the Strict cooldown (nothing is logged: it isn't a block). */
@Composable
fun CooldownAnchors(order: List<Anchor>, modifier: Modifier = Modifier, reduceMotion: Boolean = rememberReduceMotion()) {
    if (order.isEmpty()) return
    var shownId by remember { mutableStateOf<String?>(null) }
    var chosenId by remember { mutableStateOf<String?>(null) }
    val current = order.firstOrNull { it.id == shownId } ?: order.first()
    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
        InsteadCard(
            anchor = current,
            more = order.size > 1,
            onAnother = { shownId = order[(order.indexOf(current) + 1) % order.size].id },
            chosen = chosenId == current.id,
            onDid = { chosenId = current.id },
            onOpen = {},
            appName = { it },
            reduceMotion = reduceMotion,
            onBreathing = {},
            onSeconds = {},
            onBreathEnd = {},
        )
    }
}

// The card ----------------------------------------------------------------------------------------

@Composable
private fun InsteadCard(
    anchor: Anchor,
    more: Boolean,
    onAnother: () -> Unit,
    chosen: Boolean,
    onDid: () -> Unit,
    onOpen: (Anchor) -> Unit,
    appName: (String) -> String,
    reduceMotion: Boolean,
    onBreathing: (Boolean) -> Unit,
    onSeconds: (Int) -> Unit,
    onBreathEnd: (Int) -> Unit,
) {
    val c = MaterialTheme.colorScheme
    GkCard {
        // "Another" keeps its place whatever the card holds.
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Instead", style = MaterialTheme.typography.labelLarge, color = c.onSurfaceVariant, modifier = Modifier.weight(1f).semantics { heading() })
            if (more) TextButton(onClick = onAnother) { Text("Another") }
        }
        AnimatedContent(
            targetState = anchor,
            contentKey = { it.id },
            transitionSpec = { fadeIn(tween(150)) togetherWith fadeOut(tween(150)) },
            label = "anchor",
            modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        ) { a ->
            Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) {
                when (a.kind) {
                    Kind.NOTE -> Text(a.text.orEmpty().trim(), style = MaterialTheme.typography.bodyLarge)
                    Kind.THINK -> ThinkContent(a)
                    Kind.DO -> DoContent(a, chosen, onDid)
                    Kind.LINK, Kind.APP -> OpenContent(a, appName, onOpen)
                    Kind.BREATHE -> BreatheContent(a.minutes ?: 3, reduceMotion, onBreathing, onSeconds, onBreathEnd)
                }
            }
        }
    }
}

@Composable
private fun ThinkContent(a: Anchor) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        a.lines.orEmpty().forEachIndexed { i, line ->
            if (line.isBlank()) return@forEachIndexed
            Column(Modifier.semantics(mergeDescendants = true) {}) {
                Text(THINK_LABELS.getOrElse(i) { "" }, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(2.dp))
                Text(line.trim(), style = MaterialTheme.typography.bodyLarge)
            }
        }
    }
}

@Composable
private fun DoContent(a: Anchor, chosen: Boolean, onDid: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Text(a.text.orEmpty().trim(), style = MaterialTheme.typography.titleMedium)
    Spacer(Modifier.height(12.dp))
    // The button and "Chosen" share one height, so nothing under them moves.
    Crossfade(chosen, animationSpec = tween(150), label = "chosen") { done ->
        if (done) {
            Row(Modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = c.primary)
                Spacer(Modifier.width(8.dp))
                Text("Chosen", style = MaterialTheme.typography.labelLarge, color = c.primary)
            }
        } else {
            Box(Modifier.heightIn(min = 48.dp), contentAlignment = Alignment.CenterStart) {
                FilledTonalButton(onClick = onDid) { Text("I'll do this") }
            }
        }
    }
}

@Composable
private fun OpenContent(a: Anchor, appName: (String) -> String, onOpen: (Anchor) -> Unit) {
    val c = MaterialTheme.colorScheme
    val info = if (a.kind == Kind.LINK) linkInfo(a.url.orEmpty()) else null
    val title = if (a.kind == Kind.APP) a.text?.trim().takeUnless { it.isNullOrEmpty() } ?: appName(a.pkg.orEmpty()) else anchorTitle(a)
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (a.kind == Kind.APP) AppIcon(a.pkg.orEmpty(), title, 40.dp)
        else IconCircle(if (info?.kind == "website") Icons.Rounded.Public else Icons.Rounded.VideoLibrary, c.secondaryContainer, c.onSecondaryContainer, 40.dp)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(if (a.kind == Kind.APP) "App" else info?.kindLabel ?: "Link", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        }
    }
    Spacer(Modifier.height(12.dp))
    FilledTonalButton(onClick = { onOpen(a) }) { Text("Open") }
}

// Breathing ---------------------------------------------------------------------------------------

private const val CYCLE_MS = 10_000L
private const val IN_MS = 4_000L
private val PROMPTS = listOf(
    "Let it rise and fall.",
    "You don't have to act on it.",
    "Notice where you feel it.",
    "It's allowed to be here.",
    "Nothing to fix. Just this breath.",
    "Stay with it a little longer.",
)

/** 0.6 → 1.0 over 4 seconds in, back over 6 seconds out, on a smooth curve. */
internal fun breathScale(ms: Long): Float {
    val t = ms % CYCLE_MS
    fun ease(x: Float) = ((1 - cos(PI * x)) / 2).toFloat()
    return if (t < IN_MS) 0.6f + 0.4f * ease(t / IN_MS.toFloat()) else 1f - 0.4f * ease((t - IN_MS) / (CYCLE_MS - IN_MS).toFloat())
}

internal fun stayedLine(seconds: Int): String = when {
    seconds < 60 -> "You stayed with it for $seconds seconds."
    seconds < 120 -> "You stayed with it for 1 minute."
    else -> "You stayed with it for ${seconds / 60} minutes."
}

/**
 * About six slow breaths a minute, driven by the time since Start, so the words and the circle never
 * drift. With animations removed the circle stays still and the seconds are written out.
 */
@Composable
private fun BreatheContent(minutes: Int, reduceMotion: Boolean, onRunning: (Boolean) -> Unit, onSeconds: (Int) -> Unit, onEnd: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    val total = minutes * 60_000L
    var running by remember { mutableStateOf(false) }
    var elapsed by remember { mutableLongStateOf(0L) }
    var last by remember { mutableIntStateOf(-1) }

    fun stop() {
        if (!running) return
        val n = (elapsed / 1000).toInt()
        running = false
        last = n
        onRunning(false)
        onEnd(n)
    }

    LaunchedEffect(running) {
        if (!running) return@LaunchedEffect
        val start = withFrameMillis { it }
        while (true) {
            val t = withFrameMillis { it } - start
            elapsed = t.coerceAtMost(total)
            onSeconds((elapsed / 1000).toInt())
            if (t >= total) { stop(); break }
        }
    }
    DisposableEffect(Unit) {
        onDispose { if (running) { running = false; onRunning(false); onEnd((elapsed / 1000).toInt()) } }
    }
    // The screen stays on while you breathe (and goes back to how it was).
    val view = LocalView.current
    DisposableEffect(running) {
        val before = view.keepScreenOn
        if (running) view.keepScreenOn = true
        onDispose { view.keepScreenOn = before }
    }

    val inhale by remember { derivedStateOf { elapsed % CYCLE_MS < IN_MS } }
    val phaseLeft by remember { derivedStateOf { val t = elapsed % CYCLE_MS; (((if (t < IN_MS) IN_MS else CYCLE_MS) - t + 999) / 1000).toInt() } }
    val left by remember { derivedStateOf { ((total - elapsed + 999) / 1000).toInt() } }
    val prompt by remember { derivedStateOf { PROMPTS[((elapsed / 30_000) % PROMPTS.size).toInt()] } }

    Row(verticalAlignment = Alignment.CenterVertically) {
        // The circle is only motion; the words beside it carry the same cues for TalkBack.
        Box(Modifier.size(96.dp).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
            Box(Modifier.fillMaxSize().border(2.dp, c.outlineVariant, CircleShape))
            Box(
                Modifier.fillMaxSize()
                    .graphicsLayer { val k = if (running && !reduceMotion) breathScale(elapsed) else 0.6f; scaleX = k; scaleY = k }
                    .background(c.primaryContainer, CircleShape),
            )
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            if (running) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(if (inhale) "Breathe in" else "Breathe out", style = MaterialTheme.typography.titleMedium, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                    if (reduceMotion) Text(" · $phaseLeft", style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"), color = c.onSurfaceVariant)
                }
            } else {
                Text(breatheTitle(minutes), style = MaterialTheme.typography.titleMedium)
            }
            Text(
                when {
                    running -> prompt
                    last >= 10 -> stayedLine(last)
                    else -> "In for 4, out for 6."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = c.onSurfaceVariant,
                minLines = 2,
            )
            Spacer(Modifier.height(8.dp))
            // Stop takes Start's place; the time left sits beside it.
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (running) {
                    OutlinedButton(onClick = { stop() }) { Text("Stop") }
                    Spacer(Modifier.width(12.dp))
                    Text("%d:%02d left".format(left / 60, left % 60), style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum"), color = c.onSurfaceVariant)
                } else {
                    FilledTonalButton(onClick = { elapsed = 0; running = true; onRunning(true) }) { Text("Start") }
                }
            }
        }
    }
}

// What's going on? --------------------------------------------------------------------------------

@Composable
private fun FeelingSection(
    feelings: List<Feeling>,
    picked: String?,
    onPick: (String?) -> Unit,
    note: String,
    onNote: (String) -> Unit,
    onNoteDone: () -> Unit,
    inOverlay: Boolean,
) {
    var editing by remember { mutableStateOf(false) }
    val view = LocalView.current
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    val focusManager = LocalFocusManager.current

    fun finish() {
        if (!editing) return
        editing = false
        keyboard?.hide()
        focusManager.clearFocus()
        if (inOverlay) Anchors.setFocusable(view, false)
        onNoteDone()
    }
    LaunchedEffect(editing) {
        if (!editing) return@LaunchedEffect
        // The block screen's window takes the keyboard only now.
        if (inOverlay) { Anchors.setFocusable(view, true); delay(100) }
        runCatching { focus.requestFocus() }
        keyboard?.show()
    }

    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("What's going on?", style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(4.dp))
        // No check icon when picked, so a chip never changes width and nothing reflows.
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
            feelings.forEach { f ->
                FilterChip(selected = picked == f.id, onClick = { onPick(if (picked == f.id) null else f.id) }, label = { Text(f.label) })
            }
        }
        if (editing || note.isNotEmpty()) {
            Spacer(Modifier.height(4.dp))
            OutlinedTextField(
                value = note,
                onValueChange = { onNote(it.take(Limits.ENTRY_NOTE)) },
                label = { Text("A few words") },
                supportingText = { Text("Only on this phone.") },
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { finish() }),
                maxLines = 4,
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(focus)
                    .onFocusChanged { if (it.isFocused) editing = true }
                    .onPreviewKeyEvent { e ->
                        if (e.key != Key.Back) return@onPreviewKeyEvent false
                        if (e.type == KeyEventType.KeyUp) finish()
                        true
                    },
            )
        } else {
            // "Only on this phone." is the field's supporting text, where words are typed.
            TextButton(onClick = { editing = true }) { Text("Add a few words") }
        }
    }
}

/** Fades the bottom edge while there is more below, so a long note (or big text) shows that it scrolls. */
private fun Modifier.fadeWhenMoreBelow(scroll: ScrollState): Modifier = this
    .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
    .drawWithContent {
        drawContent()
        if (scroll.canScrollForward) {
            val h = 40.dp.toPx().coerceAtMost(size.height / 3)
            drawRect(
                Brush.verticalGradient(listOf(Color.Black, Color.Transparent), startY = size.height - h, endY = size.height),
                topLeft = Offset(0f, size.height - h), size = Size(size.width, h), blendMode = BlendMode.DstIn,
            )
        }
    }
