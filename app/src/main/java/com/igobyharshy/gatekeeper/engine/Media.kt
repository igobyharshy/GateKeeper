package com.igobyharshy.gatekeeper.engine

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.media.AudioManager
import android.media.MediaMetadata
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

    /** Checks every 10 seconds whether audio is playing. */
    fun start(context: Context, handler: Handler, enabled: () -> Boolean) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        handler.postDelayed(object : Runnable {
            override fun run() {
                val playing = enabled() && audio.isMusicActive
                if (playing) playingNow(context)
                tick(playing)
                handler.postDelayed(this, 10_000)
            }
        }, 10_000)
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
