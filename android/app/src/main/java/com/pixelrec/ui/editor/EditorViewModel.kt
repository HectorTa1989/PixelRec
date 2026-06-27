package com.pixelrec.ui.editor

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

data class EditorState(
    val recording: Recording? = null,
    val title: String = "",
    val selectedPreset: String = "16_9",
    val isLoading: Boolean = false,
    val uploadProgress: Int? = null,
    val error: String? = null,
    val shareUrl: String? = null,
    val viewCount: Int = 0,
    val isAiReady: Boolean = false,
    val embedCode: String? = null,
)

@HiltViewModel
class EditorViewModel @Inject constructor(
    private val repo: RecordingRepository,
    private val authManager: AuthManager,
) : ViewModel() {

    private val _state = MutableStateFlow(EditorState())
    val state: StateFlow<EditorState> = _state.asStateFlow()

    fun isPremium(): Boolean {
        val auth = authManager.authState.value
        return auth is AuthState.Authenticated && auth.user.plan != "free"
    }

    fun load(id: String) {
        viewModelScope.launch {
            repo.observeRecording(id).collect { recording ->
                _state.update { it.copy(recording = recording, title = recording?.title ?: "") }
            }
        }
    }

    fun updateTitle(title: String) { _state.update { it.copy(title = title) } }
    fun selectPreset(id: String) { _state.update { it.copy(selectedPreset = id) } }

    fun triggerAI(id: String) {
        viewModelScope.launch { repo.triggerAIEnhance(id) }
    }

    fun upload(id: String) {
        viewModelScope.launch {
            _state.update { it.copy(uploadProgress = 0, error = null) }

            // Step 1: Create share link for the cloud recording
            val shareResult = repo.createShareLink(id)
            val shareUrl = shareResult.getOrNull()?.shareUrl

            // Step 2: Poll processing status
            repeat(60) {
                val status = repo.pollStatus(id).getOrNull()
                val progress = (_state.value.uploadProgress ?: 0).coerceAtMost(90) + 2
                _state.update { it.copy(uploadProgress = progress) }

                if (status?.status == "ready" || status?.status == "failed") {
                    val isReady = status.status == "ready"
                    _state.update {
                        it.copy(
                            uploadProgress = null,
                            shareUrl = shareUrl,
                            isAiReady = isReady,
                        )
                    }
                    return@launch
                }
                kotlinx.coroutines.delay(2000)
            }
            // Timeout — still expose share URL
            _state.update { it.copy(uploadProgress = null, shareUrl = shareUrl) }
        }
    }

    fun dismissShare() {
        _state.update { it.copy(shareUrl = null) }
    }
}
