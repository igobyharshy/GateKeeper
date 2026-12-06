package com.igobyharshy.gatekeeper.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.igobyharshy.gatekeeper.data.Store
import com.igobyharshy.gatekeeper.engine.UsageTracker
import com.igobyharshy.gatekeeper.model.AppState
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

/** One view model for the phone's own screens (Strict Mode, permissions, block screen, browsers). */
class AppViewModel(app: Application) : AndroidViewModel(app) {

    val store = Store.get(app)

    val state: StateFlow<AppState> = store.state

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
}
