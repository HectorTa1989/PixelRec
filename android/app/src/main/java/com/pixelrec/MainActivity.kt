package com.pixelrec

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.pixelrec.data.auth.AuthState
import com.pixelrec.ui.auth.LoginScreen
import com.pixelrec.ui.home.HomeScreen
import com.pixelrec.ui.record.RecordScreen
import com.pixelrec.ui.editor.EditorScreen
import com.pixelrec.ui.player.PlayerScreen
import com.pixelrec.ui.ai.AIResultScreen
import com.pixelrec.ui.share.ShareScreen
import com.pixelrec.ui.billing.BillingScreen
import com.pixelrec.ui.settings.SettingsScreen
import com.pixelrec.ui.theme.PixelRecTheme
import com.pixelrec.ui.theme.Surface800
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            PixelRecTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Surface800,
                ) {
                    PixelRecNavHost()
                }
            }
        }
    }
}

// ── Navigation ────────────────────────────────────────────────────────────────

sealed class Screen(val route: String) {
    data object Login    : Screen("login")
    data object Home     : Screen("home")
    data object Record   : Screen("record")
    data object Editor   : Screen("editor/{recordingId}") {
        fun route(id: String) = "editor/$id"
    }
    data object Player   : Screen("player/{recordingId}") {
        fun route(id: String) = "player/$id"
    }
    data object AIResult : Screen("ai/{recordingId}") {
        fun route(id: String) = "ai/$id"
    }
    data object Share    : Screen("share/{recordingId}") {
        fun route(id: String) = "share/$id"
    }
    data object Billing  : Screen("billing")
    data object Settings : Screen("settings")
}

@Composable
fun PixelRecNavHost() {
    val navController = rememberNavController()
    val authVm: com.pixelrec.ui.auth.AuthViewModel = hiltViewModel()
    val authState by authVm.authState.collectAsState()

    val startDest = when (authState) {
        is AuthState.Authenticated, AuthState.Guest -> Screen.Home.route
        else -> Screen.Login.route
    }

    NavHost(navController = navController, startDestination = startDest) {

        composable(Screen.Login.route) {
            LoginScreen(
                onLoginSuccess = {
                    navController.navigate(Screen.Home.route) {
                        popUpTo(Screen.Login.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.Home.route) {
            HomeScreen(
                onRecordClick    = { navController.navigate(Screen.Record.route) },
                onRecordingClick = { id -> navController.navigate(Screen.Player.route(id)) },
                onEditClick      = { id -> navController.navigate(Screen.Editor.route(id)) },
                onAIClick        = { id -> navController.navigate(Screen.AIResult.route(id)) },
                onShareClick     = { id -> navController.navigate(Screen.Share.route(id)) },
                onBillingClick   = { navController.navigate(Screen.Billing.route) },
                onSettingsClick  = { navController.navigate(Screen.Settings.route) },
            )
        }

        composable(Screen.Record.route) {
            RecordScreen(
                onRecordingComplete = { id ->
                    navController.navigate(Screen.Editor.route(id)) {
                        popUpTo(Screen.Record.route) { inclusive = true }
                    }
                },
                onBack = { navController.popBackStack() },
                onBillingClick = { navController.navigate(Screen.Billing.route) },
            )
        }

        composable(Screen.Editor.route) { backStack ->
            val id = backStack.arguments?.getString("recordingId") ?: return@composable
            EditorScreen(
                recordingId = id,
                onBack = { navController.popBackStack() },
                onAIClick = { navController.navigate(Screen.AIResult.route(id)) },
                onShareClick = { navController.navigate(Screen.Share.route(id)) },
                onBillingClick = { navController.navigate(Screen.Billing.route) },
            )
        }

        composable(Screen.Player.route) { backStack ->
            val id = backStack.arguments?.getString("recordingId") ?: return@composable
            PlayerScreen(
                recordingId = id,
                onBack = { navController.popBackStack() },
                onEditClick = { navController.navigate(Screen.Editor.route(id)) },
            )
        }

        composable(Screen.AIResult.route) { backStack ->
            val id = backStack.arguments?.getString("recordingId") ?: return@composable
            AIResultScreen(
                recordingId = id,
                onBack = { navController.popBackStack() },
            )
        }

        composable(Screen.Share.route) { backStack ->
            val id = backStack.arguments?.getString("recordingId") ?: return@composable
            ShareScreen(
                recordingId = id,
                onBack = { navController.popBackStack() },
            )
        }

        composable(Screen.Billing.route) {
            BillingScreen(onBack = { navController.popBackStack() })
        }

        composable(Screen.Settings.route) {
            SettingsScreen(
                onBack = { navController.popBackStack() },
                onLogout = {
                    authVm.logout()
                    navController.navigate(Screen.Login.route) {
                        popUpTo(0) { inclusive = true }
                    }
                },
            )
        }
    }
}
