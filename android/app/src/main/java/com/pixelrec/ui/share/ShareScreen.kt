package com.pixelrec.ui.share

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.api.models.ShareLinkData
import com.pixelrec.data.repository.RecordingRepository
import com.pixelrec.ui.theme.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ShareViewModel @Inject constructor(private val repo: RecordingRepository) : ViewModel() {
    private val _state = MutableStateFlow<ShareState>(ShareState.Idle)
    val state: StateFlow<ShareState> = _state.asStateFlow()

    fun createLink(id: String) {
        viewModelScope.launch {
            _state.value = ShareState.Loading
            repo.createShareLink(id).fold(
                onSuccess = { link -> _state.value = ShareState.Ready(link) },
                onFailure = { e -> _state.value = ShareState.Error(e.message ?: "Failed") },
            )
        }
    }
}

sealed class ShareState {
    data object Idle : ShareState()
    data object Loading : ShareState()
    data class Ready(val link: ShareLinkData) : ShareState()
    data class Error(val message: String) : ShareState()
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShareScreen(
    recordingId: String,
    onBack: () -> Unit,
    vm: ShareViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var copied by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = { Text("Share Recording", color = TextPrimary) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TextPrimary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Gradient share icon
            Box(
                modifier = Modifier.size(80.dp)
                    .background(Brush.linearGradient(listOf(Brand400, AccentIndigo)), RoundedCornerShape(24.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Default.Share, contentDescription = null, tint = Color.White, modifier = Modifier.size(40.dp))
            }

            Spacer(Modifier.height(24.dp))
            Text("Share your recording", style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold), color = TextPrimary)
            Spacer(Modifier.height(8.dp))
            Text("Generate a shareable link with viewer analytics and CTA", style = MaterialTheme.typography.bodyMedium, color = TextMuted, textAlign = androidx.compose.ui.text.style.TextAlign.Center)

            Spacer(Modifier.height(32.dp))

            when (val s = state) {
                is ShareState.Idle -> {
                    Button(
                        onClick = { vm.createLink(recordingId) },
                        colors = ButtonDefaults.buttonColors(containerColor = Brand400),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                    ) {
                        Icon(Icons.Default.Link, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("Generate Share Link")
                    }
                }
                is ShareState.Loading -> CircularProgressIndicator(color = Brand400)
                is ShareState.Ready -> {
                    // URL display card
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = Surface700),
                        border = BorderStroke(1.dp, Brand400.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Link, contentDescription = null, tint = Brand400)
                            Spacer(Modifier.width(12.dp))
                            Text(
                                text = s.link.shareUrl,
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                                modifier = Modifier.weight(1f),
                                maxLines = 2,
                            )
                        }
                    }

                    Spacer(Modifier.height(12.dp))

                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                        // Copy link
                        Button(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("PixelRec Share Link", s.link.shareUrl))
                                copied = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = if (copied) Success else Brand400),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(if (copied) Icons.Default.Check else Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (copied) "Copied!" else "Copy Link")
                        }
                        // Share via system
                        OutlinedButton(
                            onClick = {
                                val intent = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(android.content.Intent.EXTRA_TEXT, s.link.shareUrl)
                                }
                                context.startActivity(android.content.Intent.createChooser(intent, "Share via…"))
                            },
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, Brand400.copy(alpha = 0.5f)),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Brand400),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Share")
                        }
                    }
                }
                is ShareState.Error -> {
                    Text(s.message, color = Error)
                    Spacer(Modifier.height(8.dp))
                    TextButton(onClick = { vm.createLink(recordingId) }) { Text("Retry", color = Brand400) }
                }
            }
        }
    }
}
