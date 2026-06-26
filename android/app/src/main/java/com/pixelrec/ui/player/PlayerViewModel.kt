package com.pixelrec.ui.player

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.repository.RecordingRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class PlayerState(
    val title: String = "",
    val videoUrl: String? = null,
    val isLoading: Boolean = true,
    val error: String? = null,
)

@HiltViewModel
class PlayerViewModel @Inject constructor(
    private val repo: RecordingRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(PlayerState())
    val state: StateFlow<PlayerState> = _state.asStateFlow()

    fun load(id: String) {
        viewModelScope.launch {
            repo.observeRecording(id).collect { recording ->
                if (recording != null) {
                    _state.value = PlayerState(
                        title = recording.title,
                        videoUrl = recording.processedUrl ?: recording.rawUrl,
                        isLoading = false,
                    )
                } else {
                    // Fetch from network
                    repo.getRecording(id).fold(
                        onSuccess = { rec ->
                            _state.value = PlayerState(
                                title = rec.title,
                                videoUrl = rec.processedUrl ?: rec.rawUrl,
                                isLoading = false,
                            )
                        },
                        onFailure = { e ->
                            _state.value = PlayerState(isLoading = false, error = e.message)
                        }
                    )
                }
            }
        }
    }
}
