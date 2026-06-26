package com.pixelrec.data.api

import com.pixelrec.data.api.models.*
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.*

/**
 * PixelRec REST API — Retrofit interface.
 * Mirrors the FastAPI backend endpoints exactly.
 * All endpoints require Bearer JWT auth except /auth/ endpoints and /share/{token}.
 */
interface PixelRecApi {

    // ── Auth ──────────────────────────────────────────────────────────────────

    @POST("auth/register")
    suspend fun register(@Body request: RegisterRequest): AuthResponse

    @POST("auth/login")
    suspend fun login(@Body request: LoginRequest): AuthResponse

    @POST("auth/oauth")
    suspend fun oauthLogin(@Body request: OAuthRequest): AuthResponse

    @POST("auth/refresh")
    suspend fun refreshToken(): AuthResponse

    @GET("auth/me")
    suspend fun getMe(): AuthUser

    // ── Recordings ────────────────────────────────────────────────────────────

    @GET("recordings")
    suspend fun getRecordings(
        @Query("limit") limit: Int = 50,
        @Query("offset") offset: Int = 0,
    ): List<Recording>

    @GET("recordings/{id}")
    suspend fun getRecording(@Path("id") id: String): Recording

    @GET("recordings/{id}/status")
    suspend fun getRecordingStatus(@Path("id") id: String): RecordingStatus

    @DELETE("recordings/{id}")
    suspend fun deleteRecording(@Path("id") id: String)

    /**
     * Multipart upload — matches POST /recordings/upload on the backend.
     * Parts:
     *   file      — the video MP4 file
     *   title     — recording title
     *   platform  — "android" (for analytics)
     *   duration_ms, aspect_ratio — metadata
     */
    @Multipart
    @POST("recordings/upload")
    suspend fun uploadRecording(
        @Part file: MultipartBody.Part,
        @Part("title") title: RequestBody,
        @Part("platform") platform: RequestBody,
        @Part("duration_ms") durationMs: RequestBody,
        @Part("aspect_ratio") aspectRatio: RequestBody,
    ): Recording

    // ── AI ────────────────────────────────────────────────────────────────────

    @POST("ai/enhance/{id}")
    suspend fun triggerEnhance(@Path("id") id: String): AIJob

    @GET("ai/results/{id}")
    suspend fun getAIResults(@Path("id") id: String): AIMetadata

    @POST("ai/script")
    suspend fun generateScript(@Body request: ScriptRequest): ScriptResponse

    @POST("ai/voiceover")
    suspend fun generateVoiceover(@Body request: VoiceoverRequest): VoiceoverResponse

    // ── Share ─────────────────────────────────────────────────────────────────

    @POST("share")
    suspend fun createShareLink(@Body request: CreateShareRequest): ShareLinkData

    @GET("share/{token}")
    suspend fun getShareLink(@Path("token") token: String): ShareLinkData

    @POST("share/{token}/track")
    suspend fun trackEvent(
        @Path("token") token: String,
        @Body request: TrackEventRequest,
    )

    // ── Billing ───────────────────────────────────────────────────────────────

    @POST("billing/checkout")
    suspend fun createCheckout(@Body request: CheckoutRequest): CheckoutResponse

    @GET("billing/portal")
    suspend fun getBillingPortalUrl(): Map<String, String>

    @GET("billing/subscription")
    suspend fun getSubscription(): SubscriptionInfo

    // ── Analytics ─────────────────────────────────────────────────────────────

    @GET("analytics/overview")
    suspend fun getAnalyticsOverview(): AnalyticsOverview

    @GET("analytics/recordings/{id}")
    suspend fun getRecordingAnalytics(@Path("id") id: String): RecordingAnalytics
}
