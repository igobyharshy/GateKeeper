package com.igobyharshy.gatekeeper.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.igobyharshy.gatekeeper.model.AppState
import com.igobyharshy.gatekeeper.model.Profile
import com.igobyharshy.gatekeeper.model.StrictMode
import com.igobyharshy.gatekeeper.model.AppSettings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import java.time.LocalDate

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "gatekeeper")
private val STATE_KEY = stringPreferencesKey("state_v1")

/**
 * Single source of truth. The whole app state is one small JSON document, kept in memory as a
 * StateFlow (the accessibility service reads it on every event, so reads must be instant).
 */
class Store private constructor(private val context: Context) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutex = Mutex()
    private val _state = MutableStateFlow(load())
    val state: StateFlow<AppState> = _state.asStateFlow()

    val current: AppState get() = _state.value

    private fun load(): AppState = runBlocking(Dispatchers.IO) {
        val raw = context.dataStore.data.first()[STATE_KEY] ?: return@runBlocking AppState()
        runCatching { json.decodeFromString(AppState.serializer(), raw) }.getOrDefault(AppState())
    }

    /**
     * Changes the state. Profiles that changed get a new updatedAt, so sync knows which copy is newer;
     * sync itself passes [touch] = false to keep the other device's time.
     */
    fun update(touch: Boolean = true, transform: (AppState) -> AppState) {
        scope.launch { updateNow(touch, transform) }
    }

    /** Like [update], but waits until the change is saved and returns the new state. */
    suspend fun updateNow(touch: Boolean = true, transform: (AppState) -> AppState): AppState = mutex.withLock {
        val prev = _state.value
        var next = transform(prev)
        if (next == prev) return@withLock prev
        if (touch && next.profiles !== prev.profiles) {
            val now = System.currentTimeMillis()
            val old = prev.profiles.associateBy { it.id }
            next = next.copy(profiles = next.profiles.map { p -> if (old[p.id] == p) p else p.copy(updatedAt = now) })
        }
        _state.value = next
        context.dataStore.edit { it[STATE_KEY] = json.encodeToString(AppState.serializer(), next) }
        next
    }

    /** Replaces the whole state at once (used by screenshot tests and restore). */
    fun replace(state: AppState) {
        _state.value = state
    }

    // Convenience helpers -----------------------------------------------------------------

    fun upsertProfile(profile: Profile) = update { s ->
        val exists = s.profiles.any { it.id == profile.id }
        s.copy(profiles = if (exists) s.profiles.map { if (it.id == profile.id) profile else it } else s.profiles + profile)
    }

    fun deleteProfile(id: String) = update { s -> s.copy(profiles = s.profiles.filterNot { it.id == id }) }

    fun duplicateProfile(id: String) = update { s ->
        val p = s.profiles.firstOrNull { it.id == id } ?: return@update s
        s.copy(profiles = s.profiles + p.copy(id = java.util.UUID.randomUUID().toString(), name = "${p.name} (copy)", pausedUntil = Long.MAX_VALUE))
    }

    fun pauseProfile(id: String, until: Long?) = update { s ->
        s.copy(profiles = s.profiles.map { if (it.id == id) it.copy(pausedUntil = until) else it })
    }

    fun updateStrict(transform: (StrictMode) -> StrictMode) = update { it.copy(strict = transform(it.strict)) }
    fun updateSettings(transform: (AppSettings) -> AppSettings) = update { it.copy(settings = transform(it.settings)) }

    /** Drops stats older than [days] days so the JSON document stays small. */
    fun pruneStats(days: Long = 35) = update { s ->
        val cutoff = LocalDate.now().minusDays(days).toString()
        s.copy(
            stats = s.stats.copy(
                blocks = s.stats.blocks.filterKeys { it.substringBefore('|') >= cutoff },
                launches = s.stats.launches.filterKeys { it.substringBefore('|') >= cutoff },
            ),
        )
    }

    fun recordBlock(profileId: String, label: String) = update { s ->
        val key = "${LocalDate.now()}|$profileId|$label"
        s.copy(stats = s.stats.copy(blocks = s.stats.blocks + (key to ((s.stats.blocks[key] ?: 0) + 1))))
    }

    fun recordLaunch(pkg: String) = update { s ->
        val now = java.time.LocalDateTime.now()
        val key = "${now.toLocalDate()}|${"%02d".format(now.hour)}|$pkg"
        s.copy(stats = s.stats.copy(launches = s.stats.launches + (key to ((s.stats.launches[key] ?: 0) + 1))))
    }

    companion object {
        val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

        @Volatile private var instance: Store? = null
        fun get(context: Context): Store = instance ?: synchronized(this) {
            instance ?: Store(context.applicationContext).also { instance = it }
        }
    }
}
