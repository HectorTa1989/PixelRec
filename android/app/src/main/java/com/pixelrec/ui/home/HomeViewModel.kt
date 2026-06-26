package com.pixelrec.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.auth.AuthManager
import com.pixelrec.data.auth.AuthState
import com.pixelrec.data.api.models.Recording
import com.pixelrec.data.repository.RecordingRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class HomeState(
    val recordings: List<Recording> = emptyList(),
    val isLoading: Boolean = false,
    val error: String? = null,
)

@HiltViewModel
class HomeViewModel @Inject constructor(
    private val repo: RecordingRepository,
    private val authManager: AuthManager,
) : ViewModel() {

    fun isPremium(): Boolean {
        val auth = authManager.authState.value
        return auth is AuthState.Authenticated && auth.user.plan != "free"
    }

    private val _isLoading = MutableStateFlow(false)

    val state: StateFlow<HomeState> = combine(
        repo.recordings,
        _isLoading,
    ) { recordings, loading ->
        HomeState(recordings = recordings, isLoading = loading)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), HomeState(isLoading = true))

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _isLoading.value = true
            repo.syncRecordings()
            _isLoading.value = false
        }
    }

    fun delete(id: String) {
        viewModelScope.launch {
            repo.deleteRecording(id)
        }
    }
}
