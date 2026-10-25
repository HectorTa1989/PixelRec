package com.pixelrec.data.auth

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.pixelrec.data.api.models.AuthUser
 import com.pixelrec.billing.QonversionService
import com.squareup.moshi.Moshi
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

/**
 * AuthManager — encrypted JWT token + user profile storage.
 *
 * Uses EncryptedSharedPreferences backed by Android Keystore so tokens
 * survive process restarts but are never readable in plaintext.
 *
 * The web API uses Bearer JWT tokens with a 24h expiry.
 * Token refresh is handled by the OkHttp AuthInterceptor (see NetworkModule).
 */
@Singleton
class AuthManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val moshi: Moshi,
    private val qonversion: QonversionService,
) {
    private val prefs: SharedPreferences by lazy {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "pixelrec_auth",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    private val userAdapter = moshi.adapter(AuthUser::class.java)

    private val _authState = MutableStateFlow<AuthState>(AuthState.Loading)
    val authState: StateFlow<AuthState> = _authState.asStateFlow()

    init {
        // Restore session from encrypted storage on startup
        val token = prefs.getString(KEY_TOKEN, null)
        val userJson = prefs.getString(KEY_USER, null)
        val isGuestUser = prefs.getBoolean(KEY_IS_GUEST, false)
        _authState.value = if (token != null && userJson != null) {
            val user = runCatching { userAdapter.fromJson(userJson) }.getOrNull()
            if (user != null) AuthState.Authenticated(token, user)
            else AuthState.Unauthenticated
        } else if (isGuestUser) {
            AuthState.Guest
        } else {
            AuthState.Unauthenticated
        }
    }

    val token: String?
        get() = (_authState.value as? AuthState.Authenticated)?.token

    val currentUser: AuthUser?
        get() = (_authState.value as? AuthState.Authenticated)?.user

    val isAuthenticated: Boolean
        get() = _authState.value is AuthState.Authenticated

    val isGuest: Boolean
        get() = _authState.value is AuthState.Guest

    fun saveSession(token: String, user: AuthUser) {
        prefs.edit()
            .putString(KEY_TOKEN, token)
            .putString(KEY_USER, userAdapter.toJson(user))
            .putBoolean(KEY_IS_GUEST, false)
            .apply()
        _authState.value = AuthState.Authenticated(token, user)
        // Sync identity with Qonversion so entitlements follow the user cross-device
        qonversion.identify(user.id)
    }

    fun continueAsGuest() {
        prefs.edit()
            .putBoolean(KEY_IS_GUEST, true)
            .remove(KEY_TOKEN)
            .remove(KEY_USER)
            .apply()
        _authState.value = AuthState.Guest
    }

    fun updateToken(newToken: String) {
        prefs.edit().putString(KEY_TOKEN, newToken).apply()
        val current = _authState.value as? AuthState.Authenticated ?: return
        _authState.value = current.copy(token = newToken)
    }

    fun clearSession() {
        prefs.edit().clear().apply()
        _authState.value = AuthState.Unauthenticated
        // Reset Qonversion to anonymous user
        qonversion.logout()
    }

    companion object {
        private const val KEY_TOKEN = "token"
        private const val KEY_USER = "user"
        private const val KEY_IS_GUEST = "is_guest"
    }
}

sealed class AuthState {
    data object Loading : AuthState()
    data object Unauthenticated : AuthState()
    data object Guest : AuthState()
    data class Authenticated(val token: String, val user: AuthUser) : AuthState()
}
