// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Foundation

// ── Auth ──────────────────────────────────────────────────────────────────────

struct LoginRequest: Encodable {
    let email: String
    let password: String
}

struct RegisterRequest: Encodable {
    let email: String
    let password: String
    let name: String?
}

struct OAuthRequest: Encodable {
    let provider: String
    let email: String
    let name: String?
}

struct AuthUser: Codable, Equatable {
    let id: String
    let email: String
    let name: String?
    let plan: String    // free|creator|teams|sales|enterprise
}

struct AuthResponse: Decodable {
    let accessToken: String
    let tokenType: String
    let user: AuthUser

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case tokenType = "token_type"
        case user
    }
}

// ── Recordings ────────────────────────────────────────────────────────────────

struct Caption: Codable, Identifiable {
    var id: String { "\(startMs)-\(text)" }
    let startMs: Int
    let endMs: Int
    let text: String

    enum CodingKeys: String, CodingKey {
        case startMs = "start_ms"
        case endMs = "end_ms"
        case text
    }
}

struct ClickMoment: Codable, Identifiable {
    var id: String { "\(timestampMs)" }
    let timestampMs: Int
    let confidence: Double
    let x: Double
    let y: Double

    enum CodingKeys: String, CodingKey {
        case timestampMs = "timestamp_ms"
        case confidence, x, y
    }
}

struct ZoomRegion: Codable {
    let x, y, w, h: Double
}

struct ZoomSuggestion: Codable, Identifiable {
    var id: String { "\(startMs)" }
    let startMs: Int
    let endMs: Int
    let region: ZoomRegion

    enum CodingKeys: String, CodingKey {
        case startMs = "start_ms"
        case endMs = "end_ms"
        case region
    }
}

struct AIMetadata: Codable {
    let script: String?
    let suggestedTitle: String?
    let captions: [Caption]?
    let clickMoments: [ClickMoment]?
    let zoomSuggestions: [ZoomSuggestion]?
    let voiceoverUrl: String?

    enum CodingKeys: String, CodingKey {
        case script
        case suggestedTitle = "suggested_title"
        case captions
        case clickMoments = "click_moments"
        case zoomSuggestions = "zoom_suggestions"
        case voiceoverUrl = "voiceover_url"
    }
}

struct Recording: Codable, Identifiable, Equatable {
    let id: String
    let title: String
    let status: String      // uploading|processing|ready|failed
    let durationMs: Int
    let aspectRatio: String
    let thumbnailUrl: String?
    let processedUrl: String?
    let rawUrl: String?
    let shareToken: String?
    let isPublic: Bool
    let viewCount: Int
    let aiMetadata: AIMetadata?
    let createdAt: String
    let updatedAt: String?

    var videoUrl: URL? {
        guard let path = processedUrl ?? rawUrl else { return nil }
        if path.hasPrefix("http://") || path.hasPrefix("https://") {
            return URL(string: path)
        }
        return URL(fileURLWithPath: path)
    }

    var isReady: Bool { status == "ready" }
    var isProcessing: Bool { status == "processing" || status == "uploading" }

    enum CodingKeys: String, CodingKey {
        case id, title, status
        case durationMs = "duration_ms"
        case aspectRatio = "aspect_ratio"
        case thumbnailUrl = "thumbnail_url"
        case processedUrl = "processed_url"
        case rawUrl = "raw_url"
        case shareToken = "share_token"
        case isPublic = "is_public"
        case viewCount = "view_count"
        case aiMetadata = "ai_metadata"
        case createdAt = "created_at"
        case updatedAt = "updated_at"
    }

    static func == (lhs: Recording, rhs: Recording) -> Bool {
        lhs.id == rhs.id && lhs.status == rhs.status && lhs.updatedAt == rhs.updatedAt
    }
}

extension Recording: Hashable {
    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
        hasher.combine(status)
        hasher.combine(updatedAt)
    }
}

struct RecordingStatus: Decodable {
    let status: String
    let shareUrl: String?
    let thumbnailUrl: String?
    let aiMetadata: AIMetadata?

    enum CodingKeys: String, CodingKey {
        case status
        case shareUrl = "share_url"
        case thumbnailUrl = "thumbnail_url"
        case aiMetadata = "ai_metadata"
    }
}

// ── AI ────────────────────────────────────────────────────────────────────────

struct AIJob: Decodable, Identifiable {
    let id: String
    let recordingId: String
    let jobType: String
    let status: String
    let createdAt: String
    let completedAt: String?

    enum CodingKeys: String, CodingKey {
        case id
        case recordingId = "recording_id"
        case jobType = "job_type"
        case status
        case createdAt = "created_at"
        case completedAt = "completed_at"
    }
}

struct ScriptRequest: Encodable {
    let recordingId: String
    let context: String?

    enum CodingKeys: String, CodingKey {
        case recordingId = "recording_id"
        case context
    }
}

struct ScriptResponse: Decodable {
    let script: String
    let suggestedTitle: String

    enum CodingKeys: String, CodingKey {
        case script
        case suggestedTitle = "suggested_title"
    }
}

// ── Share ─────────────────────────────────────────────────────────────────────

struct CreateShareRequest: Encodable {
    let recordingId: String
    let ctaUrl: String?
    let ctaText: String?

    enum CodingKeys: String, CodingKey {
        case recordingId = "recording_id"
        case ctaUrl = "cta_url"
        case ctaText = "cta_text"
    }
}

struct ShareLinkData: Decodable {
    let token: String
    let shareUrl: String
    let embedCode: String
    let ctaUrl: String?
    let ctaText: String?

    enum CodingKeys: String, CodingKey {
        case token
        case shareUrl = "share_url"
        case embedCode = "embed_code"
        case ctaUrl = "cta_url"
        case ctaText = "cta_text"
    }
}

// ── Billing ───────────────────────────────────────────────────────────────────

struct CheckoutRequest: Encodable {
    let plan: String
}

struct CheckoutResponse: Decodable {
    let checkoutUrl: String

    enum CodingKeys: String, CodingKey {
        case checkoutUrl = "checkout_url"
    }
}

struct SubscriptionInfo: Decodable {
    let plan: String
    let status: String
    let currentPeriodEnd: String?

    enum CodingKeys: String, CodingKey {
        case plan, status
        case currentPeriodEnd = "current_period_end"
    }
}

// ── Analytics ─────────────────────────────────────────────────────────────────

struct AnalyticsOverview: Decodable {
    let totalRecordings: Int
    let totalViews: Int
    let totalDurationMs: Int

    enum CodingKeys: String, CodingKey {
        case totalRecordings = "total_recordings"
        case totalViews = "total_views"
        case totalDurationMs = "total_duration_ms"
    }
}

// ── Brand Kit ─────────────────────────────────────────────────────────────────

struct BrandKit: Decodable, Identifiable {
    let id: String
    let name: String
    let primaryColor: String
    let secondaryColor: String
    let backgroundColor: String
    let logoUrl: String?
    let fontFamily: String
    let createdAt: String

    enum CodingKeys: String, CodingKey {
        case id, name
        case primaryColor = "primary_color"
        case secondaryColor = "secondary_color"
        case backgroundColor = "background_color"
        case logoUrl = "logo_url"
        case fontFamily = "font_family"
        case createdAt = "created_at"
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

extension Int {
    /// Format milliseconds as "1m 30s" or "45s"
    var durationString: String {
        let totalSec = self / 1000
        let min = totalSec / 60
        let sec = totalSec % 60
        if min > 0 { return "\(min)m \(sec)s" }
        return "\(sec)s"
    }

    /// Format milliseconds as "MM:SS"
    var timestampString: String {
        let totalSec = self / 1000
        return String(format: "%02d:%02d", totalSec / 60, totalSec % 60)
    }
}
