package com.igobyharshy.gatekeeper.block.anchors

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.URI
import java.net.URLDecoder

/*
 * "When you're blocked" (code name anchors): the person's plan for the moment a block screen appears,
 * and the private journal of those moments. The same rules as shared/anchors.ts (the web pages); keep
 * the two in step (docs/work/anchors/shape.md §6). Everything here stays on this phone.
 */

object Kind {
    const val BREATHE = "breathe"
    const val NOTE = "note"
    const val THINK = "think"
    const val DO = "do"
    const val LINK = "link"
    const val APP = "app"
    val ALL = listOf(BREATHE, NOTE, THINK, DO, LINK, APP)

    /** Kinds that keep you on a wait screen (the Strict cooldown): no links or apps. */
    val STAY = listOf(BREATHE, NOTE, THINK, DO)
}

@Serializable
data class Anchor(
    val id: String,
    val kind: String,
    val on: Boolean = true,
    /** Note: the note. Something to do: the action. Link: its name (optional). App: the app's name. */
    val text: String? = null,
    /** Think it through: right now, in 15 minutes, tonight at bedtime. */
    val lines: List<String>? = null,
    val url: String? = null,
    val pkg: String? = null,
    /** Breathe: 1, 3 or 5. */
    val minutes: Int? = null,
    /** When it may show; null = any time. */
    val times: List<String>? = null,
    /** Which feelings it is for; null = any feeling. */
    val feelings: List<String>? = null,
    val createdAt: Long? = null,
)

@Serializable
data class Feeling(val id: String, val label: String)

@Serializable
data class AnchorPlan(
    val v: Int = 1,
    val anchors: List<Anchor> = listOf(DEFAULT_BREATHE),
    /** "What's going on?" on the block screen. */
    val ask: Boolean = false,
    /** The feelings shown on the block screen, in order (ids). */
    val shown: List<String> = DEFAULT_SHOWN,
    /** The person's own feelings. */
    val own: List<Feeling> = emptyList(),
    val updatedAt: Long = 0,
)

/** One block screen, as this phone logged it. */
@Serializable
data class JournalEntry(
    val id: String,
    val at: Long,
    /** What was blocked: the matched rule or app. */
    val what: String,
    /** Where: the app or site it happened in. */
    val where: String? = null,
    val profile: String? = null,
    val feeling: String? = null,
    val note: String? = null,
    /** The anchor on screen when it closed (or the one acted on). */
    val anchor: String? = null,
    /** "did", "opened" or "breathed". */
    val acted: String? = null,
    val breathedS: Int? = null,
    val closedAt: Long? = null,
)

object Limits {
    const val NOTE = 400
    const val DO = 80
    const val TITLE = 60
    const val LINE = 160
    const val URL = 500
    const val OWN = 8
    const val OWN_LABEL = 24
    const val SHOWN = 8
    const val ANCHORS = 60
    const val ENTRY_NOTE = 280
}

/** Blocks less than this apart are one episode: the block screen keeps the same anchor. */
const val EPISODE_MS = 10 * 60_000L

/** An anchor "helped" when the next block came at least this long after the screen closed. */
const val HELP_MS = 10 * 60_000L

/** A minute of breathing counts as choosing something else. */
const val BREATHE_COUNTS_S = 60
val BREATHE_MINUTES = listOf(1, 3, 5)
const val BREATHE_ID = "breathe"

val DEFAULT_BREATHE = Anchor(id = BREATHE_ID, kind = Kind.BREATHE, on = false, minutes = 3)

val FEELINGS = listOf(
    Feeling("bored", "Bored"),
    Feeling("stressed", "Stressed"),
    Feeling("lonely", "Lonely"),
    Feeling("tired", "Tired"),
    Feeling("avoiding", "Avoiding something"),
    Feeling("habit", "Out of habit"),
    Feeling("sad", "Sad"),
    Feeling("anxious", "Anxious"),
    Feeling("angry", "Angry"),
    Feeling("restless", "Restless"),
    Feeling("hungry", "Hungry"),
)
val DEFAULT_SHOWN = listOf("bored", "stressed", "lonely", "tired", "avoiding", "habit")

fun allFeelings(plan: AnchorPlan): List<Feeling> = FEELINGS + plan.own

/** The feelings for the block screen's row, in the person's order. */
fun shownFeelings(plan: AnchorPlan): List<Feeling> {
    val all = allFeelings(plan).associateBy { it.id }
    return plan.shown.mapNotNull { all[it] }
}

// Times of day ------------------------------------------------------------------------------------

/** Morning 5-12, afternoon 12-17, evening 17-22, night 22-5. */
fun timeOfDay(hour: Int): String = when (hour) {
    in 5..11 -> "morning"
    in 12..16 -> "afternoon"
    in 17..21 -> "evening"
    else -> "night"
}
private val TIME_IDS = listOf("morning", "afternoon", "evening", "night")

// The plan ----------------------------------------------------------------------------------------

private fun String?.clip(n: Int): String? = this?.take(n)

/** A plan from anything (the bridge, an older app): sizes clamped, unknown parts dropped, Breathe always there. */
fun normalize(p: AnchorPlan): AnchorPlan {
    val own = p.own.filter { it.label.isNotBlank() }.take(Limits.OWN).map { Feeling(it.id.take(40), it.label.trim().take(Limits.OWN_LABEL)) }
    val known = (FEELINGS + own).map { it.id }.toHashSet()
    val anchors = mutableListOf<Anchor>()
    for (a in p.anchors) {
        if (a.kind !in Kind.ALL) continue
        if (anchors.any { it.id == a.id }) continue
        var n = Anchor(id = a.id.take(40), kind = a.kind, on = a.on)
        n = when (a.kind) {
            Kind.NOTE -> n.copy(text = a.text.clip(Limits.NOTE))
            Kind.DO -> n.copy(text = a.text.clip(Limits.DO))
            Kind.LINK -> n.copy(text = a.text.clip(Limits.TITLE), url = a.url.clip(Limits.URL))
            Kind.APP -> n.copy(text = a.text.clip(Limits.TITLE), pkg = a.pkg.clip(200))
            Kind.THINK -> n.copy(lines = (0..2).map { i -> a.lines?.getOrNull(i).clip(Limits.LINE) ?: "" })
            else -> n.copy(minutes = if (a.minutes in BREATHE_MINUTES) a.minutes else 3)
        }
        val times = a.times.orEmpty().filter { it in TIME_IDS }
        if (times.isNotEmpty() && times.size < TIME_IDS.size) n = n.copy(times = times)
        val feelings = a.feelings.orEmpty().filter { it in known }
        if (feelings.isNotEmpty()) n = n.copy(feelings = feelings)
        n = n.copy(createdAt = a.createdAt)
        anchors += n
        if (anchors.size >= Limits.ANCHORS) break
    }
    if (anchors.none { it.id == BREATHE_ID }) anchors.add(0, DEFAULT_BREATHE)
    return AnchorPlan(
        v = 1,
        anchors = anchors,
        ask = p.ask,
        shown = p.shown.filter { it in known }.distinct().take(Limits.SHOWN),
        own = own,
        updatedAt = p.updatedAt,
    )
}

/** Has something to show (empty notes and links don't). */
fun usable(a: Anchor): Boolean = when (a.kind) {
    Kind.BREATHE -> true
    Kind.NOTE, Kind.DO -> !a.text.isNullOrBlank()
    Kind.THINK -> a.lines.orEmpty().any { it.isNotBlank() }
    Kind.LINK -> linkInfo(a.url ?: "") != null
    Kind.APP -> !a.pkg.isNullOrEmpty()
    else -> false
}

/** The block screen changes only once the person has set something up (the owner's choice). */
fun isSetUp(p: AnchorPlan): Boolean = p.ask || p.anchors.any { it.on && usable(it) }

// Words -------------------------------------------------------------------------------------------

val THINK_LABELS = listOf("Right now", "In 15 minutes", "Tonight at bedtime")

fun breatheTitle(minutes: Int) = "Breathe for $minutes minute${if (minutes == 1) "" else "s"}"

/** The words the card leads with. */
fun anchorTitle(a: Anchor): String = when (a.kind) {
    Kind.BREATHE -> breatheTitle(a.minutes ?: 3)
    Kind.NOTE -> a.text?.trim().takeUnless { it.isNullOrEmpty() } ?: "Note to self"
    Kind.DO -> a.text?.trim().takeUnless { it.isNullOrEmpty() } ?: "Something to do"
    Kind.THINK -> a.lines.orEmpty().firstOrNull { it.isNotBlank() }?.trim() ?: "Think it through"
    Kind.LINK -> a.text?.trim().takeUnless { it.isNullOrEmpty() } ?: linkInfo(a.url ?: "")?.label ?: "Link"
    Kind.APP -> a.text?.trim().takeUnless { it.isNullOrEmpty() } ?: a.pkg ?: "App"
    else -> ""
}

// Links -------------------------------------------------------------------------------------------

data class LinkInfo(
    val url: String,
    val domain: String,
    /** "youtube-channel", "youtube-video", "youtube-short" or "website". */
    val kind: String,
    /** "YouTube channel", "YouTube video", "YouTube Short", "Website". */
    val kindLabel: String,
    /** "@handle" (lower case) for a channel address. */
    val handle: String? = null,
    val label: String,
)

private val SCHEME = Regex("^[a-zA-Z][a-zA-Z0-9+.-]*:")
private val HANDLE = Regex("^/(@[\\w.-]+)")
private val CHANNEL_PATH = Regex("^/(channel|c|user)/")
private val VIDEO_PATH = Regex("^/(watch|live|embed)")

/** An http(s) address, understood; null when it isn't one. A bare "example.com" gets https://. */
fun linkInfo(raw: String): LinkInfo? {
    val s = raw.trim()
    if (s.isEmpty() || s.any { it.isWhitespace() }) return null
    val u = runCatching { URI(if (SCHEME.containsMatchIn(s)) s else "https://$s") }.getOrNull() ?: return null
    val scheme = u.scheme?.lowercase()
    if (scheme != "https" && scheme != "http") return null
    val host = u.host?.lowercase() ?: return null
    if ('.' !in host || host.endsWith(".")) return null
    val domain = host.removePrefix("www.").let { if (it == host) host.removePrefix("m.") else it }
    val url = u.toString()
    if (domain == "youtube.com" || domain == "music.youtube.com" || domain == "youtu.be") {
        val path = u.rawPath.orEmpty()
        HANDLE.find(path)?.let { m -> return LinkInfo(url, domain, "youtube-channel", "YouTube channel", m.groupValues[1].lowercase(), m.groupValues[1]) }
        if (CHANNEL_PATH.containsMatchIn(path)) {
            val name = path.split('/').getOrNull(2)?.let { runCatching { URLDecoder.decode(it, "UTF-8") }.getOrDefault(it) } ?: "YouTube channel"
            return LinkInfo(url, domain, "youtube-channel", "YouTube channel", label = name)
        }
        if (path.startsWith("/shorts/")) return LinkInfo(url, domain, "youtube-short", "YouTube Short", label = "YouTube Short")
        val v = u.rawQuery.orEmpty().split('&').any { it.startsWith("v=") && it.length > 2 }
        if (domain == "youtu.be" || v || VIDEO_PATH.containsMatchIn(path)) return LinkInfo(url, domain, "youtube-video", "YouTube video", label = "YouTube video")
    }
    return LinkInfo(url, domain, "website", "Website", label = domain)
}

/** One JSON setup for the plan and the journal: unknown keys ignored, nulls left out. */
val anchorJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    encodeDefaults = true
    coerceInputValues = true
}
