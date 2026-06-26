// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import Foundation
import SwiftData

// ── SwiftData Model ───────────────────────────────────────────────────────────

/// Local cache of a Recording for offline-first library display.
/// Mirrors the API `Recording` struct — Room RecordingEntity equivalent.
@Model
final class RecordingCache {
    @Attribute(.unique) var id: String
    var title: String
    var status: String
    var durationMs: Int
    var aspectRatio: String
    var thumbnailUrl: String?
    var processedUrl: String?
    var rawUrl: String?
    var shareToken: String?
    var isPublic: Bool
    var viewCount: Int
    var createdAt: String
    var updatedAt: String?
    /// Path to a locally recorded video (before upload)
    var localFilePath: String?
    var lastSyncedAt: Date

    init(from recording: Recording) {
        self.id          = recording.id
        self.title       = recording.title
        self.status      = recording.status
        self.durationMs  = recording.durationMs
        self.aspectRatio = recording.aspectRatio
        self.thumbnailUrl = recording.thumbnailUrl
        self.processedUrl = recording.processedUrl
        self.rawUrl       = recording.rawUrl
        self.shareToken   = recording.shareToken
        self.isPublic     = recording.isPublic
        self.viewCount    = recording.viewCount
        self.createdAt    = recording.createdAt
        self.updatedAt    = recording.updatedAt
        self.lastSyncedAt = Date()
    }

    func toRecording() -> Recording {
        Recording(
            id: id, title: title, status: status,
            durationMs: durationMs, aspectRatio: aspectRatio,
            thumbnailUrl: thumbnailUrl, processedUrl: processedUrl,
            rawUrl: rawUrl ?? localFilePath, shareToken: shareToken,
            isPublic: isPublic, viewCount: viewCount,
            aiMetadata: nil, createdAt: createdAt, updatedAt: updatedAt
        )
    }
}

// ── Recording Store ───────────────────────────────────────────────────────────

/// Offline-first data store backed by SwiftData + API sync.
/// Equivalent to Android's `RecordingRepository` + `RecordingDao`.
@MainActor
final class RecordingStore: ObservableObject {

    @Published private(set) var recordings: [Recording] = []
    @Published private(set) var isLoading = false
    @Published private(set) var error: String?

    private let api = PixelRecAPIClient.shared
    private let container: ModelContainer

    init() {
        container = try! ModelContainer(for: RecordingCache.self)
        Task { await loadFromCache(); await sync() }
    }

    // ── Public API ────────────────────────────────────────────────────────────

    func sync() async {
        guard case .authenticated = AuthManager.shared.authState else {
            await loadFromCache()
            return
        }
        isLoading = true
        defer { isLoading = false }
        do {
            let remote = try await api.getRecordings()
            await upsertAll(remote)
            await loadFromCache()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func getRecording(id: String) async throws -> Recording {
        let rec = try await api.getRecording(id: id)
        await upsert(rec)
        return rec
    }

    func pollStatus(id: String) async throws -> RecordingStatus {
        let status = try await api.getRecordingStatus(id: id)
        // Update cached status
        if let idx = recordings.firstIndex(where: { $0.id == id }) {
            // We can only mutate via the cache; rebuild the recording
            let ctx = container.mainContext
            let pred = #Predicate<RecordingCache> { $0.id == id }
            let cached = try? ctx.fetch(FetchDescriptor(predicate: pred)).first
            cached?.status = status.status
            try? ctx.save()

            var updated = recordings[idx]
            recordings[idx] = Recording(
                id: updated.id, title: updated.title, status: status.status,
                durationMs: updated.durationMs, aspectRatio: updated.aspectRatio,
                thumbnailUrl: status.thumbnailUrl ?? updated.thumbnailUrl,
                processedUrl: updated.processedUrl, rawUrl: updated.rawUrl,
                shareToken: updated.shareToken, isPublic: updated.isPublic,
                viewCount: updated.viewCount,
                aiMetadata: status.aiMetadata ?? updated.aiMetadata,
                createdAt: updated.createdAt, updatedAt: updated.updatedAt
            )
        }
        return status
    }

    func uploadRecording(fileURL: URL, title: String, durationMs: Int, aspectRatio: String) async throws -> Recording {
        let recording = try await api.uploadRecording(
            fileURL: fileURL, title: title, durationMs: durationMs, aspectRatio: aspectRatio
        )
        await upsert(recording)
        if !recordings.contains(where: { $0.id == recording.id }) {
            recordings.insert(recording, at: 0)
        }
        return recording
    }

    func saveLocalRecordingOnly(fileURL: URL, title: String, durationMs: Int, aspectRatio: String) async throws -> Recording {
        let id = UUID().uuidString
        let df = ISO8601DateFormatter()
        let createdAtString = df.string(from: Date())
        
        let recording = Recording(
            id: id,
            title: title,
            status: "ready",
            durationMs: durationMs,
            aspectRatio: aspectRatio,
            thumbnailUrl: nil,
            processedUrl: nil,
            rawUrl: fileURL.path,
            shareToken: nil,
            isPublic: false,
            viewCount: 0,
            aiMetadata: nil,
            createdAt: createdAtString,
            updatedAt: nil
        )
        
        await upsert(recording)
        
        let ctx = container.mainContext
        let pred = #Predicate<RecordingCache> { $0.id == id }
        if let cached = try? ctx.fetch(FetchDescriptor(predicate: pred)).first {
            cached.localFilePath = fileURL.path
            try? ctx.save()
        }
        
        if !recordings.contains(where: { $0.id == recording.id }) {
            recordings.insert(recording, at: 0)
        }
        return recording
    }

    func deleteRecording(id: String) async throws {
        if case .authenticated = AuthManager.shared.authState {
            try await api.deleteRecording(id: id)
        }
        recordings.removeAll { $0.id == id }
        let ctx = container.mainContext
        let pred = #Predicate<RecordingCache> { $0.id == id }
        if let cached = try? ctx.fetch(FetchDescriptor(predicate: pred)).first {
            ctx.delete(cached)
            try? ctx.save()
        }
    }

    func triggerAIEnhance(id: String) async throws -> AIJob {
        try await api.triggerEnhance(id: id)
    }

    func getAIResults(id: String) async throws -> AIMetadata {
        try await api.getAIResults(id: id)
    }

    func createShareLink(id: String) async throws -> ShareLinkData {
        try await api.createShareLink(recordingId: id)
    }

    // ── Local Helpers ─────────────────────────────────────────────────────────

    private func loadFromCache() async {
        let ctx = container.mainContext
        let cached = (try? ctx.fetch(FetchDescriptor<RecordingCache>(
            sortBy: [SortDescriptor(\.createdAt, order: .reverse)]
        ))) ?? []
        if !cached.isEmpty {
            recordings = cached.map { $0.toRecording() }
        }
    }

    private func upsert(_ recording: Recording) async {
        let ctx = container.mainContext
        let id = recording.id
        let pred = #Predicate<RecordingCache> { $0.id == id }
        if let existing = try? ctx.fetch(FetchDescriptor(predicate: pred)).first {
            ctx.delete(existing)
        }
        ctx.insert(RecordingCache(from: recording))
        try? ctx.save()
    }

    private func upsertAll(_ recordings: [Recording]) async {
        for r in recordings { await upsert(r) }
    }
}
