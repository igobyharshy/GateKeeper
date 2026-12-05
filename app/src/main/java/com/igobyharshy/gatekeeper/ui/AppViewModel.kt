package com.igobyharshy.gatekeeper.ui

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.Condition
import com.igobyharshy.gatekeeper.model.Item
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.util.Apps
import com.igobyharshy.gatekeeper.util.InstalledApp
import com.igobyharshy.gatekeeper.util.Permission
import com.igobyharshy.gatekeeper.util.Permissions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** One view model for the whole app; the profile being edited lives here as a draft. */
class AppViewModel(app: Application) : AndroidViewModel(app) {

    val store = Store.get(app)

    /** Selected bottom tab; lives here so other screens can switch it ("Go to Strict Mode"). */
    var tab by mutableStateOf(Tab.DASHBOARD)
    /** Which side the Blocking tab shows: this phone (default) or your computers. */
    var blockingSide by mutableStateOf(BlockingSide.PHONE)
    val state: StateFlow<AppState> = store.state

    private val _draft = MutableStateFlow<Profile?>(null)
    val draft: StateFlow<Profile?> = _draft.asStateFlow()

    /** True when the draft is a new profile that isn't saved yet. */
    var draftIsNew = false
        private set

    private val _apps = MutableStateFlow<List<InstalledApp>>(emptyList())
    val installedApps: StateFlow<List<InstalledApp>> = _apps.asStateFlow()

    private val _usage = MutableStateFlow<Map<String, Long>>(emptyMap())
    val usageToday: StateFlow<Map<String, Long>> = _usage.asStateFlow()

    fun loadApps() {
        val app = getApplication<Application>()
        if (_apps.value.isEmpty()) {
            viewModelScope.launch { _apps.value = withContext(Dispatchers.IO) { Apps.launchable(app) } }
        }
        if (Permissions.granted(app, Permission.USAGE_ACCESS)) {
            viewModelScope.launch {
                _usage.value = withContext(Dispatchers.IO) { runCatching { UsageTracker(app).foregroundMillis(false) }.getOrDefault(emptyMap()) }
            }
        }
    }

    // Draft -------------------------------------------------------------------------------

    fun newDraft() {
        draftIsNew = true
        _draft.value = Profile(name = "")
    }

    fun editDraft(id: String) {
        if (_draft.value?.id == id) return
        draftIsNew = false
        _draft.value = state.value.profiles.firstOrNull { it.id == id }
    }

    fun updateDraft(transform: (Profile) -> Profile) {
        _draft.value = _draft.value?.let(transform)
    }

    fun putItem(index: Int, item: Item) = updateDraft { p ->
        val items = p.items.toMutableList()
        if (index in items.indices) items[index] = item else items += item
        p.copy(items = items)
    }

    fun removeItem(index: Int) = updateDraft { p -> p.copy(items = p.items.filterIndexed { i, _ -> i != index }) }

    fun putCondition(index: Int, c: Condition) = updateDraft { p ->
        val list = p.conditions.toMutableList()
        if (index in list.indices) list[index] = c else list += c
        p.copy(conditions = list)
    }

    fun removeCondition(index: Int) = updateDraft { p -> p.copy(conditions = p.conditions.filterIndexed { i, _ -> i != index }) }

    /** Saves the draft (active right away) and returns it. */
    fun saveDraft(): Profile? {
        val p = _draft.value ?: return null
        val named = if (p.name.isBlank()) p.copy(name = defaultName()) else p.copy(name = p.name.trim())
        store.upsertProfile(named)
        _draft.value = named
        draftIsNew = false
        return named
    }

    fun discardDraft() {
        _draft.value = null
        draftIsNew = false
    }

    private fun defaultName(): String {
        val names = state.value.profiles.map { it.name }.toSet()
        var n = 1
        while ("Profile $n" in names) n++
        return "Profile $n"
    }
}
