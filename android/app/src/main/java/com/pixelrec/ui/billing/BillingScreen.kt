package com.pixelrec.ui.billing

import android.annotation.SuppressLint
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.pixelrec.BuildConfig
import com.pixelrec.data.api.PixelRecApi
import com.pixelrec.data.api.models.CheckoutRequest
import com.pixelrec.ui.theme.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class BillingViewModel @Inject constructor(private val api: PixelRecApi) : ViewModel() {
    private val _url = MutableStateFlow<String?>(null)
    val url: StateFlow<String?> = _url.asStateFlow()
    private val _isLoading = MutableStateFlow(true)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    init {
        viewModelScope.launch {
            try {
                // Default to billing portal for existing users
                val portal = api.getBillingPortalUrl()
                _url.value = portal["portal_url"] ?: "${BuildConfig.WEB_DASHBOARD_URL}/billing"
            } catch (_: Exception) {
                _url.value = "${BuildConfig.WEB_DASHBOARD_URL}/billing"
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun getCheckoutUrl(plan: String) {
        viewModelScope.launch {
            try {
                val checkout = api.createCheckout(CheckoutRequest(plan))
                _url.value = checkout.checkoutUrl
            } catch (_: Exception) { }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BillingScreen(
    onBack: () -> Unit,
    vm: BillingViewModel = hiltViewModel(),
) {
    val url by vm.url.collectAsStateWithLifecycle()
    val isLoading by vm.isLoading.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = Surface800,
        topBar = {
            TopAppBar(
                title = { Text("Billing & Plans", color = TextPrimary) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TextPrimary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Surface800),
            )
        },
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            if (isLoading) {
                CircularProgressIndicator(Modifier.align(Alignment.Center), color = Brand400)
            } else {
                url?.let { targetUrl ->
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                webViewClient = WebViewClient()
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                loadUrl(targetUrl)
                            }
                        },
                        update = { webView -> webView.loadUrl(targetUrl) },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
            }
        }
    }
}
