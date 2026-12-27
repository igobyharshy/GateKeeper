package com.igobyharshy.gatekeeper.engine

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import com.igobyharshy.gatekeeper.service.GatekeeperNotificationListener
import java.io.File

/**
 * What plays in the background (Build 31): music or a video playing from a browser, YouTube,
 * Spotify… while you're in another app or the screen is off. Every player shows a media
 * notification (title, artist; a browser's also names the site), which the accessibility service
 * sees; the audio being active says it's playing. Kept for a week and sent as "background" rows,
 * so "Speedboat Sunset" playing from YouTube in Firefox counts under youtube.com.
 */
data class MediaSpan(val pkg: String, val start: Long, val end: Long, val title: String?, val artist: String?, val domain: String?)

class MediaLog private constructor(private val file: File) {
    private data class Now(val pkg: String, val title: String?, val artist: String?, val domain: String?)

    private var spans: MutableList<MediaSpan>? = null
    private var current: Now? = null
    private var open: Pair<Now, Long>? = null
    /** Media sessions are followed (notification access): they, not notifications, name what plays. */
    @Volatile private var followed = false

    private fun load(): MutableList<MediaSpan> = spans ?: run {
        val cutoff = System.currentTimeMillis() - KEEP_MS
        val l = runCatching { file.readLines() }.getOrDefault(emptyList()).mapNotNull { line ->
            val p = line.split('\t')
            if (p.size < 6) return@mapNotNull null
            MediaSpan(p[0], p[1].toLongOrNull() ?: return@mapNotNull null, p[2].toLongOrNull() ?: return@mapNotNull null,
                p[3].ifEmpty { null }, p[4].ifEmpty { null }, p[5].ifEmpty { null })
        }.filter { it.end >= cutoff }.toMutableList()
        spans = l
        l
    }

    private fun clean(s: String?) = s?.replace('\t', ' ')?.replace('\n', ' ')?.take(300).orEmpty()

    private fun save(l: List<MediaSpan>) = runCatching {
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(l.joinToString("\n") { "${it.pkg}\t${it.start}\t${it.end}\t${clean(it.title)}\t${clean(it.artist)}\t${clean(it.domain)}" })
        tmp.renameTo(file)
    }

    /**
     * A notification was posted. A player's (media style, or "transport") says what's playing:
     * title and artist, and from a browser the site (named in the notification, else the page
     * the browser last showed).
     */
    @Synchronized fun notification(pkg: String, n: Notification, lastPageDomain: String?) {
        val ex = n.extras ?: return
        val media = n.category == Notification.CATEGORY_TRANSPORT || ex.containsKey(Notification.EXTRA_MEDIA_SESSION) ||
            ex.getString(Notification.EXTRA_TEMPLATE)?.contains("MediaStyle") == true
        if (!media) return
        // An app's own session already says what it plays, at the moment it changes (Build 53).
        if (followed && !com.igobyharshy.gatekeeper.catalog.Catalog.isKnownBrowser(pkg)) return
        val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim()?.ifEmpty { null }
        val artist = ex.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()?.ifEmpty { null }
        val sub = ex.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim()
        val browser = lastPageDomain != null || com.igobyharshy.gatekeeper.catalog.Catalog.isKnownBrowser(pkg)
        val domain = if (!browser) null else
            listOfNotNull(sub, artist).firstNotNullOfOrNull { Pages.find(it)?.let { a -> Pages.parse(a)?.first } }
                ?: Pages.siteOfTitle(title) ?: lastPageDomain
        // A site's own name as the "artist" (Firefox shows the site there) isn't an artist.
        val who = artist?.takeUnless { domain != null && Pages.find(it) != null }
        val next = Now(pkg, title, who, domain)
        if (next == current) return
        current = next
        // Something else started: the last one ended now.
        if (open != null && open!!.first != next) close(System.currentTimeMillis())
    }

    /**
     * A player said what it plays and whether it plays (Build 53): its media session, read the moment
     * the song changes. Players such as YouTube Music update their notification in place, which posts no
     * new notification event, so the first song of a listen kept the time of every song after it.
     * [pkg]'s session is the truth for its title and artist; a browser's site stays as its notification named it.
     */
    @Synchronized fun session(pkg: String, title: String?, artist: String?, playing: Boolean, now: Long = System.currentTimeMillis()) {
        // Metadata not loaded yet (between songs): nothing to name, so nothing changes but the pause.
        if (title == null && artist == null) {
            if (!playing && open?.first?.pkg == pkg) close(now)
            return
        }
        val cur = current
        val browser = com.igobyharshy.gatekeeper.catalog.Catalog.isKnownBrowser(pkg)
        val domain = cur?.takeIf { it.pkg == pkg && (it.title == title || browser) }?.domain ?: if (browser) Pages.siteOfTitle(title) else null
        val who = artist?.takeUnless { browser && Pages.find(it) != null }
        // A browser's notification names the site better than its session: the same video stays as it named it.
        val next = cur?.takeIf { browser && it.pkg == pkg && it.title == title } ?: Now(pkg, title, who, domain)
        if (!playing) {
            // Another player paused: what plays now goes on.
            if (open?.first?.pkg == pkg) close(now)
            if (cur == null || cur.pkg == pkg) current = next
            return
        }
        if (next != cur) current = next
        val o = open
        if (o != null && o.first != next) close(now)
        if (open == null) open = next to now
    }

    /** Every few seconds: is anything playing? Opens or closes what plays. */
    @Synchronized fun tick(playing: Boolean, now: Long = System.currentTimeMillis()) {
        if (!playing) { close(now); return }
        val c = current ?: return
        if (open == null) open = c to now
    }

    private fun close(now: Long) {
        val (c, start) = open ?: return
        open = null
        if (now - start < MIN_MS) return
        val l = load()
        val last = l.lastOrNull()
        if (last != null && last.pkg == c.pkg && last.title == c.title && start - last.end < 30_000) l[l.size - 1] = last.copy(end = now)
        else l += MediaSpan(c.pkg, start, now, c.title, c.artist, c.domain)
        l.removeAll { it.end < now - KEEP_MS }
        save(l)
    }

    /** The app playing right now, if anything is. */
    @Synchronized fun playing(): String? = open?.first?.pkg

    /** What played in the last week, what plays now included (up to now). */
    @Synchronized fun spans(now: Long = System.currentTimeMillis()): List<MediaSpan> =
        load().toList() + listOfNotNull(open?.let { (c, s) -> MediaSpan(c.pkg, s, now, c.title, c.artist, c.domain).takeIf { now - s >= MIN_MS } })

    /**
     * Something already playing when Gatekeeper started posted its notification before we could see
     * it (Build 52): with notification access, ask Android which player is playing now.
     */
    @Synchronized fun playingNow(context: Context) {
        if (current != null) return
        val c = runCatching {
            val msm = context.getSystemService(MediaSessionManager::class.java) ?: return
            msm.getActiveSessions(ComponentName(context, GatekeeperNotificationListener::class.java))
                .firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
        }.getOrNull() ?: return
        val md = c.metadata
        val title = md?.getString(MediaMetadata.METADATA_KEY_TITLE)?.trim()?.ifEmpty { null }
        val artist = (md?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST))?.trim()?.ifEmpty { null }
        current = Now(c.packageName, title, artist, null)
    }

    /**
     * Checks every 10 seconds whether audio is playing, and (with notification access) follows every
     * player's session: each song change and pause at the moment it happens (Build 53).
     */
    fun start(context: Context, handler: Handler, enabled: () -> Boolean) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val watch = SessionWatch(context, handler) { pkg, title, artist, playing -> if (enabled()) session(pkg, title, artist, playing) }
        handler.postDelayed(object : Runnable {
            override fun run() {
                // Notification access can be given at any time: start following sessions once it is.
                if (!watch.watching) { watch.attach(); followed = watch.watching }
                val playing = enabled() && audio.isMusicActive
                if (playing && !watch.watching) playingNow(context)
                tick(playing)
                handler.postDelayed(this, 10_000)
            }
        }, 10_000)
    }

    /** Every active media session's title, artist and play state, as they change (needs notification access). */
    private class SessionWatch(private val context: Context, private val handler: Handler, private val report: (String, String?, String?, Boolean) -> Unit) {
        var watching = false
            private set
        private val held = HashMap<MediaSession.Token, Pair<MediaController, MediaController.Callback>>()

        fun attach() {
            val msm = context.getSystemService(MediaSessionManager::class.java) ?: return
            val comp = ComponentName(context, GatekeeperNotificationListener::class.java)
            runCatching {
                follow(msm.getActiveSessions(comp))
                msm.addOnActiveSessionsChangedListener({ follow(it.orEmpty()) }, comp, handler)
                watching = true
            }
        }

        private fun follow(list: List<MediaController>) {
            val tokens = list.map { it.sessionToken }.toSet()
            held.keys.filter { it !in tokens }.forEach { t -> held.remove(t)?.let { (c, cb) -> runCatching { c.unregisterCallback(cb) } } }
            for (c in list) {
                if (c.sessionToken in held) continue
                val cb = object : MediaController.Callback() {
                    override fun onMetadataChanged(metadata: MediaMetadata?) = send(c, metadata, c.playbackState)
                    override fun onPlaybackStateChanged(state: PlaybackState?) = send(c, c.metadata, state)
                    override fun onSessionDestroyed() = send(c, c.metadata, null)
                }
                runCatching { c.registerCallback(cb, handler) }
                held[c.sessionToken] = c to cb
                send(c, c.metadata, c.playbackState)
            }
        }

        private fun send(c: MediaController, md: MediaMetadata?, st: PlaybackState?) = runCatching {
            val title = md?.getString(MediaMetadata.METADATA_KEY_TITLE)?.trim()?.ifEmpty { null }
                ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)?.trim()?.ifEmpty { null }
            val artist = (md?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE))?.trim()?.ifEmpty { null }
            report(c.packageName, title, artist, st?.state == PlaybackState.STATE_PLAYING || st?.state == PlaybackState.STATE_BUFFERING)
        }.let { }
    }

    companion object {
        private const val KEEP_MS = 8L * 24 * 3600_000
        private const val MIN_MS = 15_000L
        @Volatile private var instance: MediaLog? = null
        fun get(context: Context): MediaLog = instance ?: synchronized(this) {
            instance ?: MediaLog(File(context.applicationContext.filesDir, "media.tsv")).also { instance = it }
        }
    }
}

/**
 * Music and video time counted once (Build 53). A player in front is the song it plays: a music
 * app's screens ("Now playing", "Video player") say nothing, so its time in front is cut at each
 * song and named by it. What played is "background" only while its app wasn't in front; before,
 * a song listened to in YouTube Music counted twice (front and background) under the wrong names.
 */
object MediaMerge {
    /** The section of a piece named by what played in it. */
    const val PLAYING = "playing"

    /**
     * [front]: the phone's pieces in front. [named]: whether [pkg]'s own reader names what it shows
     * (YouTube, NewPipe: their video pages are better than the player's title). Returns the pieces
     * with music apps' time cut by song, and the media spans left over for the background.
     */
    fun merge(front: List<AppPiece>, media: List<MediaSpan>, named: (String) -> Boolean): Pair<List<AppPiece>, List<MediaSpan>> {
        val byPkg = media.filter { it.end > it.start }.groupBy { it.pkg }.mapValues { (_, l) -> l.sortedBy { it.start } }
        val pieces = front.flatMap { p ->
            val spans = byPkg[p.pkg]
            when {
                spans == null || p.mark?.section == "page" -> listOf(p)
                // YouTube's video page names its channel but no longer its title: the player's session
                // names both, and the next video autoplaying on the same page is its own piece.
                named(p.pkg) -> p.mark?.takeIf { it.section == "video" }?.let { k -> cut(p, spans) { m, s -> k.copy(t = s, item = m.title ?: k.item, who = m.artist ?: k.who) } } ?: listOf(p)
                else -> cut(p, spans) { m, s -> AppMark(p.pkg, s, PLAYING, m.artist, m.title) }
            }
        }
        val inFront = front.groupBy { it.pkg }.mapValues { (_, l) -> l.map { it.start to it.end }.sortedBy { it.first } }
        val left = media.flatMap { m -> minus(m, inFront[m.pkg].orEmpty()) }.filter { it.end - it.start >= 1_000 }
        return pieces to left
    }

    private fun cut(p: AppPiece, spans: List<MediaSpan>, named: (MediaSpan, Long) -> AppMark): List<AppPiece> {
        val out = ArrayList<AppPiece>()
        var at = p.start
        for (m in spans) {
            if (m.end <= at || m.start >= p.end) continue
            val s = maxOf(at, m.start)
            val e = minOf(p.end, m.end)
            if (s > at) out += p.copy(start = at, end = s)
            out += AppPiece(p.pkg, s, e, named(m, s))
            at = e
        }
        if (at < p.end) out += p.copy(start = at)
        // Slivers under a second (a span ending a moment after the screen changed) join their neighbour.
        val joined = ArrayList<AppPiece>()
        for (x in out) {
            val l = joined.lastOrNull()
            if (l != null && (x.end - x.start < 1_000)) joined[joined.size - 1] = l.copy(end = x.end)
            else if (l != null && l.end - l.start < 1_000) joined[joined.size - 1] = x.copy(start = l.start)
            else joined += x
        }
        return joined
    }

    private fun minus(m: MediaSpan, gaps: List<Pair<Long, Long>>): List<MediaSpan> {
        var parts = listOf(m)
        for ((s, e) in gaps) {
            if (e <= m.start || s >= m.end) continue
            parts = parts.flatMap { x ->
                if (e <= x.start || s >= x.end) listOf(x)
                else listOfNotNull(x.copy(end = s).takeIf { s > x.start }, x.copy(start = e).takeIf { e < x.end })
            }
        }
        return parts
    }
}
