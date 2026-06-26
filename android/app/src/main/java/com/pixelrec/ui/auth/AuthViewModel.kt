package com.pixelrec.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pixelrec.data.api.PixelRecApi
import com.pixelrec.data.api.models.LoginRequest
import com.pixelrec.data.api.models.OAuthRequest
import com.pixelrec.data.auth.AuthManager
import com.pixelrec.data.auth.AuthState
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class AuthScreenState(
    val isLoading: Boolean = false,
    val isSuccess: Boolean = false,
    val error: String? = null,
)

@HiltViewModel
class AuthViewModel @Inject constructor(
    private val api: PixelRecApi,
    private val authManager: AuthManager,
) : ViewModel() {

    val authState: StateFlow<AuthState> = authManager.authState

    private val _state = MutableStateFlow(AuthScreenState())
    val state: StateFlow<AuthScreenState> = _state.asStateFlow()

    fun login(email: String, password: String) {
        viewModelScope.launch {
            _state.value = AuthScreenState(isLoading = true)
            try {
                val response = api.login(LoginRequest(email, password))
                authManager.saveSession(response.accessToken, response.user)
                _state.value = AuthScreenState(isSuccess = true)
            } catch (e: Exception) {
                _state.value = AuthScreenState(
                    error = when {
                        e.message?.contains("401") == true -> "Invalid email or password"
                        e.message?.contains("connect") == true -> "Cannot connect to server"
                        else -> e.message ?: "Login failed"
                    }
                )
            }
        }
    }

    fun loginWithOAuth(provider: String, email: String, name: String) {
        viewModelScope.launch {
            _state.value = AuthScreenState(isLoading = true)
            try {
                val response = api.oauthLogin(OAuthRequest(provider, email, name))
                authManager.saveSession(response.accessToken, response.user)
                _state.value = AuthScreenState(isSuccess = true)
            } catch (e: Exception) {
                _state.value = AuthScreenState(
                    error = e.message ?: "OAuth login failed"
                )
            }
        }
    }

    fun continueAsGuest() {
        authManager.continueAsGuest()
        _state.value = AuthScreenState(isSuccess = true)
    }

    fun logout() {
        authManager.clearSession()
    }
}
