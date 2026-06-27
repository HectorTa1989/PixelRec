// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Foundation
import Combine

/// CloudUploadService — iOS mirror of Android's RecordingRepository upload flow.
///
/// Implements the three-step Loom-style cloud upload:
///   1. POST /recordings/presign  → get presigned S3/R2 URL + recording ID
///   2. PUT presigned URL         → multipart upload with progress tracking
///   3. POST /recordings/{id}/confirm → kick off AI processing
///   4. Poll GET /recordings/{id}/status every 2s until ready
///
/// Publishes uploadProgress (0–100) and shareUrl for UI binding.

@MainActor
final class CloudUploadService: ObservableObject {

    static let shared = CloudUploadService()

    @Published var uploadProgress: Double = 0
    @Published var shareUrl: String?
    @Published var isUploading = false
    @Published var isAiReady = false
    @Published var error: String?

    private var cancellables = Set<AnyCancellable>()
    private let session = URLSession.shared

    private var apiBase: String {
        // Match iOS APIClient base URL
        ProcessInfo.processInfo.environment["API_BASE_URL"] ?? "https://api.pixelrec.app"
    }

    private var authToken: String? {
        if case .authenticated(let user) = AuthManager.shared.authState {
            return user.accessToken
        }
        return nil
    }

    // MARK: — Main upload entry point

    func uploadRecording(fileURL: URL, title: String, durationMs: Int, aspectRatio: String) async {
        guard let token = authToken else {
            error = "Please sign in to upload recordings."
            return
        }

        isUploading = true
        uploadProgress = 0
        error = nil
        shareUrl = nil
        isAiReady = false

        do {
            let fileSize = (try? fileURL.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0

            // Step 1: Presign
            let presignResp = try await presign(
                token: token,
                filename: fileURL.lastPathComponent,
                fileSize: fileSize,
                title: title,
                durationMs: durationMs,
                aspectRatio: aspectRatio
            )
            uploadProgress = 5

            // Step 2: Upload to S3/R2
            try await uploadFile(fileURL: fileURL, to: presignResp.uploadUrl, fields: presignResp.fields)
            uploadProgress = 80

            // Step 3: Confirm
            try await confirm(token: token, recordingId: presignResp.recordingId)
            uploadProgress = 90

            // Step 4: Create share link
            let shareLink = try await createShareLink(token: token, recordingId: presignResp.recordingId)
            shareUrl = shareLink

            // Step 5: Poll until AI ready
            try await pollUntilReady(token: token, recordingId: presignResp.recordingId)

            uploadProgress = 100
            isUploading = false

        } catch {
            self.error = error.localizedDescription
            isUploading = false
        }
    }

    // MARK: — Step implementations

    private struct PresignResponse: Decodable {
        let uploadUrl: String
        let recordingId: String
        let fields: [String: String]

        enum CodingKeys: String, CodingKey {
            case uploadUrl = "upload_url"
            case recordingId = "recording_id"
            case fields
        }
    }

    private func presign(token: String, filename: String, fileSize: Int, title: String, durationMs: Int, aspectRatio: String) async throws -> PresignResponse {
        var req = URLRequest(url: URL(string: "\(apiBase)/recordings/presign")!)
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let body: [String: Any] = [
            "filename": filename,
            "file_size": fileSize,
            "content_type": "video/mp4",
            "metadata": [
                "title": title,
                "duration": durationMs,
                "aspectRatio": aspectRatio
            ]
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, _) = try await session.data(for: req)
        return try JSONDecoder().decode(PresignResponse.self, from: data)
    }

    private func uploadFile(fileURL: URL, to uploadUrl: String, fields: [String: String]) async throws {
        // Multipart form-data upload to presigned URL
        let boundary = UUID().uuidString
        var req = URLRequest(url: URL(string: uploadUrl)!)
        req.httpMethod = "POST"
        req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        var body = Data()
        for (key, value) in fields {
            body.append("--\(boundary)\r\n".data(using: .utf8)!)
            body.append("Content-Disposition: form-data; name=\"\(key)\"\r\n\r\n".data(using: .utf8)!)
            body.append("\(value)\r\n".data(using: .utf8)!)
        }

        let fileData = try Data(contentsOf: fileURL)
        body.append("--\(boundary)\r\n".data(using: .utf8)!)
        body.append("Content-Disposition: form-data; name=\"file\"; filename=\"\(fileURL.lastPathComponent)\"\r\n".data(using: .utf8)!)
        body.append("Content-Type: video/mp4\r\n\r\n".data(using: .utf8)!)
        body.append(fileData)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        req.httpBody = body

        let _ = try await session.data(for: req)
    }

    private func confirm(token: String, recordingId: String) async throws {
        var req = URLRequest(url: URL(string: "\(apiBase)/recordings/\(recordingId)/confirm")!)
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let _ = try await session.data(for: req)
    }

    private func createShareLink(token: String, recordingId: String) async throws -> String {
        var req = URLRequest(url: URL(string: "\(apiBase)/share")!)
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = ["recording_id": recordingId, "viewer_tracking": true]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, _) = try await session.data(for: req)
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        return json?["share_url"] as? String ?? ""
    }

    private func pollUntilReady(token: String, recordingId: String) async throws {
        var req = URLRequest(url: URL(string: "\(apiBase)/recordings/\(recordingId)/status")!)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        for i in 0..<60 {
            try await Task.sleep(nanoseconds: 2_000_000_000)
            let (data, _) = try await session.data(for: req)
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            let status = json?["status"] as? String ?? ""
            uploadProgress = 90 + min(Double(i), 9)

            if status == "ready" {
                isAiReady = true
                return
            } else if status == "failed" {
                return
            }
        }
    }

    func reset() {
        uploadProgress = 0
        shareUrl = nil
        isUploading = false
        isAiReady = false
        error = nil
    }
}
