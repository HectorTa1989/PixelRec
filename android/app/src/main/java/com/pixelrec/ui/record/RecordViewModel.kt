package com.pixelrec.ui.record

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.auth.AuthManager
import com.pixelrec.data.auth.AuthState
import com.pixelrec.data.repository.RecordingRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

data class RecordState(
    val includeMic: Boolean = true,
    val includeWebcam: Boolean = false,
    val isUploading: Boolean = false,
    val uploadProgress: Int = 0,
    val error: String? = null,
    // Quality Purist settings
    val selectedBitrateMbps: Int = 6,
    val selectedFramerate: Int = 30,
    val selectedResolution: String = "720p", // 720p, 1080p, 4K
    val losslessAudio: Boolean = false,
)

@HiltViewModel
class RecordViewModel @Inject constructor(
    private val repo: RecordingRepository,
    private val authManager: AuthManager,
) : ViewModel() {

    private val _state = MutableStateFlow(RecordState())
    val state: StateFlow<RecordState> = _state.asStateFlow()

    fun toggleMic()     { _state.update { it.copy(includeMic = !it.includeMic) } }
    fun toggleWebcam()  { _state.update { it.copy(includeWebcam = !it.includeWebcam) } }

    fun setBitrate(mbps: Int) { _state.update { it.copy(selectedBitrateMbps = mbps) } }
    fun setFramerate(fps: Int) { _state.update { it.copy(selectedFramerate = fps) } }
    fun setResolution(res: String) { _state.update { it.copy(selectedResolution = res) } }
    fun toggleLosslessAudio() { _state.update { it.copy(losslessAudio = !it.losslessAudio) } }

    fun isPremium(): Boolean {
        val auth = authManager.authState.value
        return auth is AuthState.Authenticated && auth.user.plan != "free"
    }

    /**
     * Called when ScreenRecorderService finishes and produces a file.
     * If user is premium, uploads the file. Otherwise, saves it locally.
     */
    fun onRecordingStopped(filePath: String, onComplete: (String) -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(isUploading = true) }
            val file = File(filePath)
            
            val result = if (isPremium()) {
                repo.uploadRecording(
                    file = file,
                    title = "Recording ${System.currentTimeMillis()}",
                    durationMs = 0L,   // Backend will detect from the file
                    aspectRatio = "16:9",
                )
            } else {
                repo.saveLocalRecordingOnly(
                    file = file,
                    title = "Local Recording ${System.currentTimeMillis()}",
                    durationMs = 0L,
                    aspectRatio = "16:9",
                )
            }
            
            result.fold(
                onSuccess = { recording -> onComplete(recording.id) },
                onFailure = { e ->
                    _state.update { it.copy(isUploading = false, error = e.message) }
                }
            )
        }
    }
}
