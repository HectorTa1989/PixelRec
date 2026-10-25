// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Foundation

// ── API Error ─────────────────────────────────────────────────────────────────

enum APIError: LocalizedError {
    case unauthorized
    case notFound
    case serverError(Int, String)
    case networkError(Error)
    case decodingError(Error)
    case invalidURL

    var errorDescription: String? {
        switch self {
        case .unauthorized:          return "Session expired. Please sign in again."
        case .notFound:              return "Resource not found."
        case .serverError(let code, let msg): return "Server error (\(code)): \(msg)"
        case .networkError(let e):   return "Network error: \(e.localizedDescription)"
        case .decodingError(let e):  return "Decode error: \(e.localizedDescription)"
        case .invalidURL:            return "Invalid URL."
        }
    }
}

// ── API Client ────────────────────────────────────────────────────────────────

/// `PixelRecAPIClient` — async/await URLSession REST client.
///
/// Mirrors `web/lib/api.ts` endpoints exactly.
/// Injects `Authorization: Bearer <token>` and `X-Client-Platform: ios` headers.
/// On 401, clears the auth session.
actor PixelRecAPIClient {

    static let shared = PixelRecAPIClient()

    // Injected by AuthManager after login
    var token: String?

    private let baseURL: String
    private let session: URLSession
    private let decoder: JSONDecoder

    init(
        baseURL: String = APIConfig.baseURL,
        session: URLSession = .shared
    ) {
        self.baseURL = baseURL
        self.session = session
        self.decoder = {
            let d = JSONDecoder()
            return d
        }()
    }

    // ── Auth ──────────────────────────────────────────────────────────────────

    func login(email: String, password: String) async throws -> AuthResponse {
        try await post("auth/login", body: LoginRequest(email: email, password: password))
    }

    func oauthLogin(provider: String, email: String, name: String?) async throws -> AuthResponse {
        try await post("auth/oauth", body: OAuthRequest(provider: provider, email: email, name: name))
    }

    func register(email: String, password: String, name: String?) async throws -> AuthResponse {
        try await post("auth/register", body: RegisterRequest(email: email, password: password, name: name))
    }

    func refreshToken() async throws -> AuthResponse {
        try await post("auth/refresh", body: EmptyBody())
    }

    func getMe() async throws -> AuthUser {
        try await get("auth/me")
    }

    func deleteAccount() async throws {
        try await delete("auth/account")
    }

    // ── Recordings ────────────────────────────────────────────────────────────

    func getRecordings(limit: Int = 50, offset: Int = 0) async throws -> [Recording] {
        try await get("recordings?limit=\(limit)&offset=\(offset)")
    }

    func getRecording(id: String) async throws -> Recording {
        try await get("recordings/\(id)")
    }

    func getRecordingStatus(id: String) async throws -> RecordingStatus {
        try await get("recordings/\(id)/status")
    }

    func deleteRecording(id: String) async throws {
        try await delete("recordings/\(id)")
    }

    /// Multipart upload — matches POST /recordings/upload on backend.
    func uploadRecording(
        fileURL: URL,
        title: String,
        durationMs: Int,
        aspectRatio: String
    ) async throws -> Recording {
        guard let url = URL(string: "\(baseURL)/recordings/upload") else {
            throw APIError.invalidURL
        }
        let boundary = UUID().uuidString
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        attachHeaders(&request)

        var body = Data()
        func appendField(_ name: String, _ value: String) {
            body.append("--\(boundary)\r\n".data(using: .utf8)!)
            body.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            body.append("\(value)\r\n".data(using: .utf8)!)
        }
        appendField("title", title)
        appendField("platform", "ios")
        appendField("duration_ms", "\(durationMs)")
        appendField("aspect_ratio", aspectRatio)

        let fileData = try Data(contentsOf: fileURL)
        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"file\"; filename=\"\(fileURL.lastPathComponent)\"\r\n".data(using: .utf8)!)
        body.append("Content-Type: video/mp4\r\n\r\n".data(using: .utf8)!)
        body.append(fileData)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = body

        let (data, response) = try await session.data(for: request)
        try validate(response, data: data)
        return try decoder.decode(Recording.self, from: data)
    }

    // ── AI ────────────────────────────────────────────────────────────────────

    func triggerEnhance(id: String) async throws -> AIJob {
        try await post("ai/enhance/\(id)", body: EmptyBody())
    }

    func getAIResults(id: String) async throws -> AIMetadata {
        try await get("ai/results/\(id)")
    }

    func generateScript(recordingId: String, context: String? = nil) async throws -> ScriptResponse {
        try await post("ai/script", body: ScriptRequest(recordingId: recordingId, context: context))
    }

    // ── Share ─────────────────────────────────────────────────────────────────

    func createShareLink(recordingId: String, ctaUrl: String? = nil, ctaText: String? = nil) async throws -> ShareLinkData {
        try await post("share", body: CreateShareRequest(recordingId: recordingId, ctaUrl: ctaUrl, ctaText: ctaText))
    }

    func getShareLink(token shareToken: String) async throws -> ShareLinkData {
        try await get("share/\(shareToken)")
    }

    // ── Billing ───────────────────────────────────────────────────────────────

    func createCheckout(plan: String) async throws -> CheckoutResponse {
        try await post("billing/checkout", body: CheckoutRequest(plan: plan))
    }

    func getBillingPortalUrl() async throws -> String {
        let result: [String: String] = try await get("billing/portal")
        return result["portal_url"] ?? "\(APIConfig.dashboardURL)/billing"
    }

    func getSubscription() async throws -> SubscriptionInfo {
        try await get("billing/subscription")
    }

    // ── Analytics ─────────────────────────────────────────────────────────────

    func getAnalyticsOverview() async throws -> AnalyticsOverview {
        try await get("analytics/overview")
    }

    // ── HTTP Helpers ──────────────────────────────────────────────────────────

    private func get<T: Decodable>(_ path: String) async throws -> T {
        guard let url = URL(string: "\(baseURL)/\(path)") else { throw APIError.invalidURL }
        var request = URLRequest(url: url)
        attachHeaders(&request)
        let (data, response) = try await session.data(for: request)
        try validate(response, data: data)
        return try decodeOrThrow(T.self, from: data)
    }

    private func post<B: Encodable, T: Decodable>(_ path: String, body: B) async throws -> T {
        guard let url = URL(string: "\(baseURL)/\(path)") else { throw APIError.invalidURL }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        attachHeaders(&request)
        let (data, response) = try await session.data(for: request)
        try validate(response, data: data)
        return try decodeOrThrow(T.self, from: data)
    }

    private func delete(_ path: String) async throws {
        guard let url = URL(string: "\(baseURL)/\(path)") else { throw APIError.invalidURL }
        var request = URLRequest(url: url)
        request.httpMethod = "DELETE"
        attachHeaders(&request)
        let (data, response) = try await session.data(for: request)
        try validate(response, data: data)
    }

    private func attachHeaders(_ request: inout URLRequest) {
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.setValue("ios", forHTTPHeaderField: "X-Client-Platform")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
    }

    private func validate(_ response: URLResponse, data: Data) throws {
        guard let http = response as? HTTPURLResponse else { return }
        switch http.statusCode {
        case 200...299: return
        case 401:
            token = nil
            NotificationCenter.default.post(name: .pixelRecUnauthorized, object: nil)
            throw APIError.unauthorized
        case 404: throw APIError.notFound
        default:
            let message = String(data: data, encoding: .utf8) ?? "Unknown error"
            throw APIError.serverError(http.statusCode, message)
        }
    }

    private func decodeOrThrow<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try decoder.decode(type, from: data)
        } catch {
            throw APIError.decodingError(error)
        }
    }
}

// ── Config ────────────────────────────────────────────────────────────────────

enum APIConfig {
    #if DEBUG
    static let baseURL = "http://localhost:8000"
    static let dashboardURL = "http://localhost:3000"
    #else
    static let baseURL = "https://api.pixelrec.app"
    static let dashboardURL = "https://app.pixelrec.app"
    #endif
}

// ── Helpers ───────────────────────────────────────────────────────────────────

private struct EmptyBody: Encodable {}

extension Notification.Name {
    static let pixelRecUnauthorized = Notification.Name("PixelRecUnauthorized")
}
