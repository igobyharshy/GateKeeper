package com.igobyharshy.gatekeeper.block

import android.accessibilityservice.AccessibilityService
import android.graphics.PixelFormat
import android.os.Build
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.igobyharshy.gatekeeper.model.BlockReason
import com.igobyharshy.gatekeeper.strict.StrictModeManager
import com.igobyharshy.gatekeeper.ui.theme.GatekeeperTheme

/**
 * Full-screen block screen drawn as an accessibility overlay (TYPE_ACCESSIBILITY_OVERLAY), the way
 * NopoX does it. It appears instantly on top of everything, needs no extra permission, and isn't
 * subject to Android's limits on starting activities from the background. Main thread only.
 */
class BlockOverlay(private val service: AccessibilityService, private val onHidden: () -> Unit) {

    private val wm = service.getSystemService(WindowManager::class.java)
    private var view: View? = null
    private var owner: OverlayOwner? = null

    val isShowing: Boolean get() = view != null

    fun show(reason: BlockReason, seconds: Int, headline: String, showWhy: Boolean, onUnblock: (() -> Unit)? = null) {
        if (view != null) return
        com.igobyharshy.gatekeeper.ui.theme.ThemePrefs.load(service)
        // Not focusable: Gatekeeper's own Back press must reach the app underneath. Touches still
        // land on the block screen, so Close is the only way out.
        add(focusable = false, onBack = null) {
            BlockScreen(
                headline, reason, showWhy, seconds, quick = quickFor(reason),
                onUnblock = onUnblock?.let { u -> { hide(); u() } },
                onClose = this@BlockOverlay::hide,
            )
        }
    }

    /**
     * The 10-second pause over Gatekeeper's own App info or uninstall dialog. Focusable, so Back
     * means close (the X), like the pause in the app. [onContinue] and [onLeave] run after it's gone.
     */
    fun showPause(title: String, line: String, seconds: Int, onContinue: () -> Unit, onLeave: () -> Unit) {
        if (view != null) return
        com.igobyharshy.gatekeeper.ui.theme.ThemePrefs.load(service)
        val leave = { hide(); onLeave() }
        // Locking is the opposite of going ahead: once locked, the pause leaves as the close button does.
        val quick = quickFor(null)?.let { q -> q.copy(onLock = { m -> q.onLock(m).also { android.os.Handler(android.os.Looper.getMainLooper()).post(leave) } }) }
        add(focusable = true, onBack = leave) {
            PauseScreen(title, line, seconds, quick = quick, onContinue = { hide(); onContinue() }, onLeave = leave)
        }
    }

    /**
     * The check after 30 minutes in one app (block/CheckScreen.kt). Focusable: Back means Close.
     * Each answer runs after the sheet is gone. False when something else is on screen.
     */
    fun showCheck(app: String, minutes: Int, counted: String?, onClose: () -> Unit, onMore: (Int) -> Unit, onBlock: () -> Unit): Boolean {
        if (view != null) return false
        com.igobyharshy.gatekeeper.ui.theme.ThemePrefs.load(service)
        val close = { hide(); onClose() }
        add(focusable = true, onBack = close) {
            CheckScreen(app, minutes, counted, onClose = close, onMore = { m -> hide(); onMore(m) }, onBlock = { hide(); onBlock() })
        }
        return view != null
    }

    private fun add(focusable: Boolean, onBack: (() -> Unit)?, content: @androidx.compose.runtime.Composable () -> Unit) {
        val o = OverlayOwner().also { it.start() }
        val compose = ComposeView(service).apply {
            setContent { GatekeeperTheme { content() } }
        }
        val v = object : FrameLayout(service) {
            override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                if (onBack != null && event.keyCode == KeyEvent.KEYCODE_BACK) {
                    if (event.action == KeyEvent.ACTION_UP) onBack()
                    return true
                }
                return super.dispatchKeyEvent(event)
            }
        }.apply {
            setViewTreeLifecycleOwner(o)
            setViewTreeSavedStateRegistryOwner(o)
            setViewTreeViewModelStoreOwner(o)
            addView(compose, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        }
        val flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED or
            (if (focusable) 0 else WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            flags,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            if (Build.VERSION.SDK_INT >= 28) {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        runCatching { wm.addView(v, lp) }.onSuccess {
            view = v
            owner = o
            if (focusable) v.requestFocus()
        }.onFailure { o.stop() }
    }

    /** Quick Strict, except where this phone is already locked: Strict Mode's own screens, or Strict Mode locked. */
    private fun quickFor(reason: BlockReason?): QuickStrict? {
        if (reason?.kind == BlockReason.Kind.PROTECTED_SETTING) return null
        val store = com.igobyharshy.gatekeeper.data.Store.get(service)
        if (!StrictModeManager.quickOffered(store.current.strict)) return null
        return QuickStrict(
            minutes = QuickStrictPrefs.minutes(service),
            lockedUntil = StrictModeManager.quickUntil(store.current.strict),
            onLock = { m -> QuickStrictPrefs.setMinutes(service, m); StrictModeManager.quickLock(store, m) },
            onPick = { m -> QuickStrictPrefs.setMinutes(service, m) },
        )
    }

    fun hide() {
        view?.let { runCatching { wm.removeView(it) } }
        owner?.stop()
        view = null
        owner = null
        onHidden()
    }
}

/** Lifecycle, saved state and view models for Compose inside a window that has no activity. */
internal class OverlayOwner : LifecycleOwner, SavedStateRegistryOwner, ViewModelStoreOwner {
    private val registry = LifecycleRegistry(this)
    private val saved = SavedStateRegistryController.create(this)

    override val lifecycle: Lifecycle get() = registry
    override val savedStateRegistry: SavedStateRegistry get() = saved.savedStateRegistry
    override val viewModelStore = ViewModelStore()

    fun start() {
        saved.performAttach()
        saved.performRestore(null)
        registry.currentState = Lifecycle.State.RESUMED
    }

    fun stop() {
        registry.currentState = Lifecycle.State.DESTROYED
        viewModelStore.clear()
    }
}
