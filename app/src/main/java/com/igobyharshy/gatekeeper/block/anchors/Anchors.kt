package com.igobyharshy.gatekeeper.block.anchors

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.view.View
import android.view.WindowManager
import androidx.compose.runtime.Composable
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.util.Apps
import java.util.UUID

/**
 * What the block screen's panel works with. [Anchors.forBlock] builds it with the real store and
 * intents; screenshots and tests build it with fakes.
 */
class BlockAnchorState(
    val plan: AnchorPlan,
    val now: Long,
    /** This phone's journal, for choosing (rates, the previous episode). */
    val journal: List<JournalEntry>,
    /** The entry for this block screen (it's excluded when choosing). */
    val entryId: String?,
    /** Links and apps that can be opened now: not blocked, still installed. */
    val canUse: (Anchor) -> Boolean = { true },
    val appName: (String) -> String = { it },
    /** Changes this block screen's journal entry. */
    val log: ((JournalEntry) -> JournalEntry) -> Unit = {},
    /** Opens a link or app; true when it opened (the block screen is then gone). */
    val open: (Anchor) -> Boolean = { false },
    /** Drawn in the accessibility overlay, which takes the keyboard only while the note is open. */
    val inOverlay: Boolean = false,
)

object Anchors {

    /**
     * The block screen's panel, or null when the person hasn't set anything up (the block screen
     * then stays exactly as it was). Logs this block in the journal while the plan is set up.
     * Not on Strict Mode's own protected screens. [leave] closes the block screen.
     */
    fun forBlock(context: Context, reason: BlockReason, leave: () -> Unit): (@Composable () -> Unit)? {
        if (reason.kind == BlockReason.Kind.PROTECTED_SETTING) return null
        val plan = runCatching { AnchorStore.plan(context) }.getOrNull() ?: return null
        if (!isSetUp(plan)) return null
        val now = System.currentTimeMillis()
        val journal = AnchorStore.journal(context, now - AnchorStore.KEEP_MS)
        val entry = JournalEntry(id = UUID.randomUUID().toString(), at = now, what = reason.matched, where = reason.where, profile = reason.profileName)
        AnchorStore.add(context, entry, now)
        val profiles = Store.get(context).current.profiles
        val state = BlockAnchorState(
            plan = plan,
            now = now,
            journal = journal,
            entryId = entry.id,
            canUse = { a -> canOpen(context, a) && blockedBy(a, profiles, now, linkApp(context, a)) == null },
            appName = { pkg -> Apps.label(context, pkg) },
            log = { change -> AnchorStore.update(context, entry.id, change) },
            open = { a -> launch(context, a).also { if (it) leave() } },
            inOverlay = true,
        )
        if (!plan.ask && pickOrder(plan, PickContext(now, journal = journal, blocked = { !state.canUse(it) }, currentId = entry.id)).isEmpty()) return null
        return { BlockAnchors(state) }
    }

    private fun intent(context: Context, a: Anchor): Intent? = when (a.kind) {
        Kind.LINK -> linkInfo(a.url ?: "")?.let { Intent(Intent.ACTION_VIEW, Uri.parse(it.url)) }
        Kind.APP -> a.pkg?.let { context.packageManager.getLaunchIntentForPackage(it) }
        else -> null
    }?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    /** Links and apps need something to open them; other kinds always show. */
    private fun canOpen(context: Context, a: Anchor): Boolean = when (a.kind) {
        Kind.LINK, Kind.APP -> intent(context, a)?.let { it.resolveActivity(context.packageManager) != null } == true
        else -> true
    }

    /** The app a link opens in (null when Android would ask). */
    private fun linkApp(context: Context, a: Anchor): String? {
        if (a.kind != Kind.LINK) return null
        val i = intent(context, a) ?: return null
        return context.packageManager.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName?.takeIf { it != "android" }
    }

    private fun launch(context: Context, a: Anchor): Boolean {
        val i = intent(context, a) ?: return false
        return runCatching { context.startActivity(i) }.isSuccess
    }

    /**
     * The block screen's window doesn't take the keyboard (Back must reach the app underneath).
     * While the note is open it does; afterwards it goes back.
     */
    internal fun setFocusable(view: View, focusable: Boolean) {
        val root = view.rootView ?: return
        val lp = root.layoutParams as? WindowManager.LayoutParams ?: return
        if (lp.type != WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY) return
        val now = lp.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE == 0
        if (now == focusable) return
        lp.flags = if (focusable) lp.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv() else lp.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        @Suppress("DEPRECATION")
        lp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        val wm = view.context.getSystemService(WindowManager::class.java) ?: return
        runCatching { wm.updateViewLayout(root, lp) }
    }
}
