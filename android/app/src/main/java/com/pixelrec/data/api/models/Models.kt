package com.pixelrec.data.api.models

import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

// ── Auth ──────────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class LoginRequest(
    val email: String,
    val password: String,
)

@JsonClass(generateAdapter = true)
data class RegisterRequest(
    val email: String,
    val password: String,
    val name: String? = null,
)

@JsonClass(generateAdapter = true)
data class OAuthRequest(
    val provider: String,
    val email: String,
    val name: String? = null,
)

@JsonClass(generateAdapter = true)
data class AuthUser(
    val id: String,
    val email: String,
    val name: String?,
    val plan: String,  // free|creator|teams|sales|enterprise
)

@JsonClass(generateAdapter = true)
data class AuthResponse(
    @Json(name = "access_token") val accessToken: String,
    @Json(name = "token_type") val tokenType: String,
    val user: AuthUser,
)

// ── Recordings ────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class Caption(
    @Json(name = "start_ms") val startMs: Long,
    @Json(name = "end_ms") val endMs: Long,
    val text: String,
)

@JsonClass(generateAdapter = true)
data class ClickMoment(
    @Json(name = "timestamp_ms") val timestampMs: Long,
    val confidence: Float,
    val x: Float,
    val y: Float,
)

@JsonClass(generateAdapter = true)
data class ZoomSuggestion(
    @Json(name = "start_ms") val startMs: Long,
    @Json(name = "end_ms") val endMs: Long,
    val region: ZoomRegion,
)

@JsonClass(generateAdapter = true)
data class ZoomRegion(
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
)

@JsonClass(generateAdapter = true)
data class AIMetadata(
    val script: String? = null,
    @Json(name = "suggested_title") val suggestedTitle: String? = null,
    val captions: List<Caption>? = null,
    @Json(name = "click_moments") val clickMoments: List<ClickMoment>? = null,
    @Json(name = "zoom_suggestions") val zoomSuggestions: List<ZoomSuggestion>? = null,
    @Json(name = "voiceover_url") val voiceoverUrl: String? = null,
)

@JsonClass(generateAdapter = true)
data class Recording(
    val id: String,
    val title: String,
    val status: String,     // uploading|processing|ready|failed
    @Json(name = "duration_ms") val durationMs: Long,
    @Json(name = "aspect_ratio") val aspectRatio: String,
    @Json(name = "thumbnail_url") val thumbnailUrl: String? = null,
    @Json(name = "processed_url") val processedUrl: String? = null,
    @Json(name = "raw_url") val rawUrl: String? = null,
    @Json(name = "share_token") val shareToken: String? = null,
    @Json(name = "is_public") val isPublic: Boolean = false,
    @Json(name = "view_count") val viewCount: Int = 0,
    @Json(name = "ai_metadata") val aiMetadata: AIMetadata? = null,
    @Json(name = "created_at") val createdAt: String,
    @Json(name = "updated_at") val updatedAt: String? = null,
)

@JsonClass(generateAdapter = true)
data class RecordingStatus(
    val status: String,
    @Json(name = "share_url") val shareUrl: String? = null,
    @Json(name = "thumbnail_url") val thumbnailUrl: String? = null,
    @Json(name = "ai_metadata") val aiMetadata: AIMetadata? = null,
)

// ── AI ────────────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class AIJob(
    val id: String,
    @Json(name = "recording_id") val recordingId: String,
    @Json(name = "job_type") val jobType: String,   // enhance|script|voiceover|pii_blur
    val status: String,                             // queued|processing|done|failed
    val result: Map<String, Any>? = null,
    val error: String? = null,
    @Json(name = "created_at") val createdAt: String,
    @Json(name = "completed_at") val completedAt: String? = null,
)

@JsonClass(generateAdapter = true)
data class ScriptRequest(
    @Json(name = "recording_id") val recordingId: String,
    val context: String? = null,
)

@JsonClass(generateAdapter = true)
data class ScriptResponse(
    val script: String,
    @Json(name = "suggested_title") val suggestedTitle: String,
)

@JsonClass(generateAdapter = true)
data class VoiceoverRequest(
    @Json(name = "recording_id") val recordingId: String,
    val script: String,
    @Json(name = "voice_id") val voiceId: String? = null,
)

@JsonClass(generateAdapter = true)
data class VoiceoverResponse(
    @Json(name = "voiceover_url") val voiceoverUrl: String,
    @Json(name = "duration_ms") val durationMs: Long,
)

// ── Share ─────────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class CreateShareRequest(
    @Json(name = "recording_id") val recordingId: String,
    @Json(name = "cta_url") val ctaUrl: String? = null,
    @Json(name = "cta_text") val ctaText: String? = null,
)

@JsonClass(generateAdapter = true)
data class ShareLinkData(
    val token: String,
    @Json(name = "share_url") val shareUrl: String,
    @Json(name = "embed_code") val embedCode: String,
    @Json(name = "cta_url") val ctaUrl: String? = null,
    @Json(name = "cta_text") val ctaText: String? = null,
)

@JsonClass(generateAdapter = true)
data class TrackEventRequest(
    val event: String,
    @Json(name = "timestamp_ms") val timestampMs: Long? = null,
)

// ── Billing ───────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class CheckoutRequest(
    val plan: String,  // creator|teams|sales
)

@JsonClass(generateAdapter = true)
data class CheckoutResponse(
    @Json(name = "checkout_url") val checkoutUrl: String,
)

@JsonClass(generateAdapter = true)
data class SubscriptionInfo(
    val plan: String,
    val status: String,
    @Json(name = "current_period_end") val currentPeriodEnd: String? = null,
)

// ── Analytics ─────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class AnalyticsOverview(
    @Json(name = "total_recordings") val totalRecordings: Int,
    @Json(name = "total_views") val totalViews: Int,
    @Json(name = "total_duration_ms") val totalDurationMs: Long,
)

@JsonClass(generateAdapter = true)
data class RecordingAnalytics(
    @Json(name = "total_views") val totalViews: Int,
    @Json(name = "cta_clicks") val ctaClicks: Int,
    val completions: Int,
    @Json(name = "completion_rate") val completionRate: Float,
)

// ── Brand Kit ─────────────────────────────────────────────────────────────────

@JsonClass(generateAdapter = true)
data class BrandKit(
    val id: String,
    val name: String,
    @Json(name = "primary_color") val primaryColor: String,
    @Json(name = "secondary_color") val secondaryColor: String,
    @Json(name = "background_color") val backgroundColor: String,
    @Json(name = "logo_url") val logoUrl: String? = null,
    @Json(name = "font_family") val fontFamily: String,
    @Json(name = "created_at") val createdAt: String,
)
