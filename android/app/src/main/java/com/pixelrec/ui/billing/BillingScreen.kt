package com.pixelrec.ui.billing

import android.app.Activity
import androidx.compose.animation.*
import androidx.compose.animation.core.spring
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.pixelrec.billing.QonversionService
import com.pixelrec.billing.QEntitlementId
import com.pixelrec.billing.QProductId
import com.pixelrec.ui.theme.*
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

// ── Data Models ───────────────────────────────────────────────────────────────

data class PlanTier(
    val entitlementId: String,
    val name: String,
    val description: String,
    val icon: ImageVector,
    val accentColor: Color,
    val monthlyProductId: String,
    val annualProductId: String,
    val monthlyPrice: String,
    val annualPrice: String,
    val features: List<String>,
)

private val planTiers = listOf(
    PlanTier(
        entitlementId   = QEntitlementId.CREATOR,
        name            = "Creator",
        description     = "For founders & marketers",
        icon            = Icons.Default.AutoAwesome,
        accentColor     = Brand400,
        monthlyProductId = QProductId.CREATOR_MONTHLY,
        annualProductId  = QProductId.CREATOR_ANNUAL,
        monthlyPrice    = "$12",
        annualPrice     = "$99",
        features        = listOf("AI zoom & captions", "Script generation", "Social exports", "Brand kit", "50 recordings/mo"),
    ),
    PlanTier(
        entitlementId   = QEntitlementId.TEAMS,
        name            = "Teams",
        description     = "For product teams",
        icon            = Icons.Default.Groups,
        accentColor     = Color(0xFF818CF8),
        monthlyProductId = QProductId.TEAMS_MONTHLY,
        annualProductId  = QProductId.TEAMS_ANNUAL,
        monthlyPrice    = "$99",
        annualPrice     = "$899",
        features        = listOf("Everything in Creator", "Team library", "Landing page embed", "Analytics dashboard", "Unlimited recordings"),
    ),
    PlanTier(
        entitlementId   = QEntitlementId.SALES,
        name            = "Sales",
        description     = "For AEs & SDRs",
        icon            = Icons.Default.TrendingUp,
        accentColor     = Color(0xFF38BDF8),
        monthlyProductId = QProductId.SALES_MONTHLY,
        annualProductId  = QProductId.SALES_ANNUAL,
        monthlyPrice    = "$49",
        annualPrice     = "$449",
        features        = listOf("Personalised AI intro", "CRM sync", "Viewer tracking", "CTAs & lead capture", "Priority support"),
    ),
)

// ── ViewModel ─────────────────────────────────────────────────────────────────

sealed class BillingUiState {
    object Loading : BillingUiState()
    data class Ready(
        val activePlan: String,
        val selectedTier: PlanTier,
        val isAnnual: Boolean,
        val isPurchasing: Boolean,
    ) : BillingUiState()
    data class Error(val message: String) : BillingUiState()
}

@HiltViewModel
class BillingViewModel @Inject constructor(
    private val qonversion: QonversionService,
) : ViewModel() {

    private val _uiState = MutableStateFlow<BillingUiState>(BillingUiState.Loading)
    val uiState: StateFlow<BillingUiState> = _uiState.asStateFlow()

    private val _snackbar = MutableSharedFlow<String>()
    val snackbar: SharedFlow<String> = _snackbar.asSharedFlow()

    init { refreshPlan() }

    private fun refreshPlan() {
        viewModelScope.launch {
            _uiState.value = BillingUiState.Loading
            try {
                val plan = qonversion.activePlan()
                _uiState.value = BillingUiState.Ready(
                    activePlan   = plan,
                    selectedTier = planTiers.first(),
                    isAnnual     = false,
                    isPurchasing = false,
                )
            } catch (e: Exception) {
                _uiState.value = BillingUiState.Error(e.message ?: "Failed to load plan")
            }
        }
    }

    fun selectTier(tier: PlanTier) {
        val current = _uiState.value as? BillingUiState.Ready ?: return
        _uiState.value = current.copy(selectedTier = tier)
    }

    fun setAnnual(annual: Boolean) {
        val current = _uiState.value as? BillingUiState.Ready ?: return
        _uiState.value = current.copy(isAnnual = annual)
    }

    fun purchase(activity: Activity) {
        val current = _uiState.value as? BillingUiState.Ready ?: return
        if (current.isPurchasing) return
        _uiState.value = current.copy(isPurchasing = true)
        val productId = if (current.isAnnual) current.selectedTier.annualProductId
                        else current.selectedTier.monthlyProductId
        viewModelScope.launch {
            try {
                qonversion.purchase(activity, productId)
                _snackbar.emit("Purchase successful! Welcome to ${current.selectedTier.name}.")
                refreshPlan()
            } catch (e: Exception) {
                _snackbar.emit("Purchase failed: ${e.message}")
                val state = _uiState.value as? BillingUiState.Ready ?: return@launch
                _uiState.value = state.copy(isPurchasing = false)
            }
        }
    }

    fun restore() {
        viewModelScope.launch {
            try {
                qonversion.restore()
                _snackbar.emit("Purchases restored successfully.")
                refreshPlan()
            } catch (e: Exception) {
                _snackbar.emit("Restore failed: ${e.message}")
            }
        }
    }
}

// ── Screen ────────────────────────────────────────────────────────────────────

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BillingScreen(
    onBack: () -> Unit,
    vm: BillingViewModel = hiltViewModel(),
) {
    val uiState by vm.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current

    LaunchedEffect(Unit) {
        vm.snackbar.collect { msg -> snackbarHostState.showSnackbar(msg) }
    }

    Scaffold(
        containerColor = Surface800,
        snackbarHost = { SnackbarHost(snackbarHostState) },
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
            when (val state = uiState) {
                is BillingUiState.Loading -> {
                    CircularProgressIndicator(
                        modifier = Modifier.align(Alignment.Center),
                        color = Brand400,
                    )
                }
                is BillingUiState.Error -> {
                    Column(
                        modifier = Modifier.align(Alignment.Center),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(Icons.Default.ErrorOutline, contentDescription = null, tint = TextMuted, modifier = Modifier.size(48.dp))
                        Text(state.message, color = TextMuted, fontSize = 14.sp)
                    }
                }
                is BillingUiState.Ready -> {
                    ReadyContent(
                        state = state,
                        onSelectTier = vm::selectTier,
                        onSetAnnual  = vm::setAnnual,
                        onPurchase   = { (context as? Activity)?.let(vm::purchase) },
                        onRestore    = vm::restore,
                    )
                }
            }
        }
    }
}

@Composable
private fun ReadyContent(
    state: BillingUiState.Ready,
    onSelectTier: (PlanTier) -> Unit,
    onSetAnnual: (Boolean) -> Unit,
    onPurchase: () -> Unit,
    onRestore: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        // Header
        BillingHeader()

        // Billing cycle toggle
        BillingToggle(isAnnual = state.isAnnual, onToggle = onSetAnnual)

        // Plan cards
        planTiers.forEach { tier ->
            PlanCard(
                tier = tier,
                isSelected = state.selectedTier.entitlementId == tier.entitlementId,
                isAnnual = state.isAnnual,
                onSelect = { onSelectTier(tier) },
            )
        }

        // CTA
        PurchaseCta(
            tier = state.selectedTier,
            isAnnual = state.isAnnual,
            isPurchasing = state.isPurchasing,
            onClick = onPurchase,
        )

        // Footer
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
        ) {
            TextButton(onClick = onRestore) {
                Text("Restore Purchases", color = TextMuted, fontSize = 12.sp)
            }
        }

        Spacer(Modifier.height(40.dp))
    }
}

@Composable
private fun BillingHeader() {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            modifier = Modifier
                .size(72.dp)
                .background(
                    Brush.linearGradient(listOf(Brand400, Color(0xFF818CF8))),
                    RoundedCornerShape(20.dp)
                ),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = Color.White, modifier = Modifier.size(36.dp))
        }
        Text("Unlock PixelRec Pro", color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 22.sp)
        Text(
            "Turn recordings into polished product stories.\nAI-powered. One click.",
            color = TextMuted,
            fontSize = 14.sp,
            lineHeight = 20.sp,
        )
    }
}

@Composable
private fun BillingToggle(isAnnual: Boolean, onToggle: (Boolean) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Surface700, RoundedCornerShape(12.dp))
            .border(1.dp, SurfaceBorder, RoundedCornerShape(12.dp))
            .padding(4.dp),
    ) {
        listOf(false to "Monthly", true to "Annual  🎉 Save 30%").forEach { (annual, label) ->
            val selected = isAnnual == annual
            Box(
                modifier = Modifier
                    .weight(1f)
                    .background(
                        if (selected) Brand400 else Color.Transparent,
                        RoundedCornerShape(10.dp)
                    )
                    .clickable { onToggle(annual) }
                    .padding(vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    color = if (selected) Color.White else TextMuted,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    fontSize = 13.sp,
                )
            }
        }
    }
}

@Composable
private fun PlanCard(
    tier: PlanTier,
    isSelected: Boolean,
    isAnnual: Boolean,
    onSelect: () -> Unit,
) {
    val borderColor = if (isSelected) tier.accentColor else SurfaceBorder
    val shadowColor = if (isSelected) tier.accentColor.copy(alpha = 0.25f) else Color.Transparent

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(if (isSelected) 12.dp else 0.dp, RoundedCornerShape(16.dp), ambientColor = shadowColor, spotColor = shadowColor)
            .border(if (isSelected) 2.dp else 1.dp, borderColor, RoundedCornerShape(16.dp))
            .clickable(onClick = onSelect),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Surface700),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // Title row
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .background(tier.accentColor.copy(alpha = 0.15f), RoundedCornerShape(10.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(tier.icon, contentDescription = null, tint = tier.accentColor, modifier = Modifier.size(22.dp))
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(tier.name, color = TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                    Text(tier.description, color = TextMuted, fontSize = 12.sp)
                }
                Text(
                    text = if (isAnnual) "${tier.annualPrice}/yr" else "${tier.monthlyPrice}/mo",
                    color = tier.accentColor,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                )
            }
            // Feature list
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                tier.features.forEach { feature ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, tint = tier.accentColor, modifier = Modifier.size(14.dp))
                        Text(feature, color = TextMuted, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun PurchaseCta(
    tier: PlanTier,
    isAnnual: Boolean,
    isPurchasing: Boolean,
    onClick: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(
            onClick = onClick,
            enabled = !isPurchasing,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
            contentPadding = PaddingValues(0.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.horizontalGradient(listOf(Brand400, Color(0xFF818CF8))),
                        RoundedCornerShape(14.dp)
                    ),
                contentAlignment = Alignment.Center,
            ) {
                if (isPurchasing) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
                } else {
                    Text("Start ${tier.name} Plan", color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
            }
        }
        Text(
            text = if (isAnnual) "${tier.annualPrice}/year — billed annually via Google Play"
                   else "${tier.monthlyPrice}/month — billed monthly via Google Play",
            color = TextMuted,
            fontSize = 11.sp,
            modifier = Modifier.align(Alignment.CenterHorizontally),
        )
    }
}
