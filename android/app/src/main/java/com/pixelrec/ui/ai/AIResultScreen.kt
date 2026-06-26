package com.pixelrec.ui.ai

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.api.models.AIMetadata
import com.pixelrec.data.api.models.Caption
import com.pixelrec.data.api.models.ClickMoment
import com.pixelrec.data.repository.RecordingRepository
import com.pixelrec.ui.theme.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

// ── ViewModel ─────────────────────────────────────────────────────────────────

data class AIResultState(
    val metadata: AIMetadata? = null,
    val isLoading: Boolean = true,
    val error: String? = null,
)

@HiltViewModel
class AIResultViewModel @Inject constructor(private val repo: RecordingRepository) : ViewModel() {
    private val _state = MutableStateFlow(AIResultState())
    val state: StateFlow<AIResultState> = _state.asStateFlow()

    fun load(id: String) {
        viewModelScope.launch {
            _state.value = AIResultState(isLoading = true)
            repo.getAIResults(id).fold(
                onSuccess = { meta -> _state.value = AIResultState(metadata = meta, isLoading = false) },
                onFailure = { e -> _state.value = AIResultState(isLoading = false, error = e.message) },
            )
        }
    }

    fun triggerEnhance(id: String) {
        viewModelScope.launch { repo.triggerAIEnhance(id) }
    }
}

// ── Screen ────────────────────────────────────────────────────────────────────

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AIResultScreen(
    recordingId: String,
    onBack: () -> Unit,
    vm: AIResultViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(recordingId) { vm.load(recordingId) }

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = { Text("AI Results", color = TextPrimary) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TextPrimary)
                    }
                },
                actions = {
                    IconButton(onClick = { vm.triggerEnhance(recordingId) }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Re-run AI", tint = Brand400)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
            )
        },
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when {
                state.isLoading -> CircularProgressIndicator(Modifier.align(Alignment.Center), color = Brand400)
                state.error != null -> ErrorView(state.error!!, onRetry = { vm.load(recordingId) })
                state.metadata == null -> NoResultsView(onEnhance = { vm.triggerEnhance(recordingId) })
                else -> AIResultContent(state.metadata!!)
            }
        }
    }
}

@Composable
private fun AIResultContent(metadata: AIMetadata) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Script section
        metadata.script?.let { script ->
            AISection(
                title = "Generated Script",
                icon = Icons.Default.Description,
                accentColor = AccentCyan,
            ) {
                Text(script, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
            }
        }

        // Captions
        metadata.captions?.takeIf { it.isNotEmpty() }?.let { captions ->
            AISection(title = "Auto Captions", icon = Icons.Default.ClosedCaption, accentColor = Brand400) {
                captions.take(5).forEach { cap ->
                    CaptionRow(cap)
                }
                if (captions.size > 5) {
                    Text(
                        "+${captions.size - 5} more captions",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextMuted,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
        }

        // Click moments
        metadata.clickMoments?.takeIf { it.isNotEmpty() }?.let { clicks ->
            AISection(title = "Click Detection", icon = Icons.Default.TouchApp, accentColor = AccentCyan) {
                clicks.take(5).forEach { click ->
                    ClickMomentRow(click)
                }
            }
        }

        // Voiceover
        metadata.voiceoverUrl?.let {
            AISection(title = "AI Voiceover", icon = Icons.Default.RecordVoiceOver, accentColor = Brand300) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Success, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Voiceover ready", color = Success, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
private fun AISection(
    title: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    accentColor: Color,
    content: @Composable ColumnScope.() -> Unit,
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface700),
        border = BorderStroke(1.dp, Surface500),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier.size(32.dp).clip(RoundedCornerShape(8.dp))
                        .background(accentColor.copy(alpha = 0.15f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
                }
                Spacer(Modifier.width(10.dp))
                Text(title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = TextPrimary)
            }
            Spacer(Modifier.height(12.dp))
            content()
        }
    }
}

@Composable
private fun CaptionRow(caption: Caption) {
    Row(modifier = Modifier.padding(vertical = 3.dp)) {
        Text(
            text = formatMs(caption.startMs),
            style = MaterialTheme.typography.labelSmall,
            color = Brand400,
            modifier = Modifier.width(48.dp),
        )
        Text(caption.text, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
    }
}

@Composable
private fun ClickMomentRow(click: ClickMoment) {
    Row(
        modifier = Modifier.padding(vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(formatMs(click.timestampMs), style = MaterialTheme.typography.labelSmall, color = Brand400, modifier = Modifier.width(48.dp))
        Text("Click at (${click.x.toInt()}, ${click.y.toInt()})", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        Spacer(Modifier.weight(1f))
        Text("${(click.confidence * 100).toInt()}%", style = MaterialTheme.typography.labelSmall, color = TextMuted)
    }
}

@Composable
private fun NoResultsView(onEnhance: () -> Unit) {
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = Brand400, modifier = Modifier.size(48.dp))
        Spacer(Modifier.height(16.dp))
        Text("No AI results yet", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
        Spacer(Modifier.height(8.dp))
        Text("Run AI Enhancement to generate script, captions, and click detection", color = TextMuted, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.padding(horizontal = 32.dp))
        Spacer(Modifier.height(24.dp))
        Button(onClick = onEnhance, colors = ButtonDefaults.buttonColors(containerColor = Brand400), shape = RoundedCornerShape(12.dp)) {
            Icon(Icons.Default.AutoAwesome, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Run AI Enhance")
        }
    }
}

@Composable
private fun ErrorView(message: String, onRetry: () -> Unit) {
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Text(message, color = Error)
        Spacer(Modifier.height(12.dp))
        TextButton(onClick = onRetry) { Text("Retry", color = Brand400) }
    }
}

private fun formatMs(ms: Long): String {
    val s = ms / 1000
    return "%02d:%02d".format(s / 60, s % 60)
}
