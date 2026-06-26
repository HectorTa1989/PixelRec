package com.pixelrec.data.repository

import com.pixelrec.data.api.PixelRecApi
import com.pixelrec.data.api.models.*
import com.pixelrec.data.local.RecordingDao
import com.pixelrec.data.local.RecordingEntity
import com.pixelrec.data.auth.AuthManager
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.Date
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * RecordingRepository — single source of truth.
 *
 * The UI always observes Room (offline-first). Network calls refresh Room,
 * which triggers UI updates automatically via Flow.
 */
@Singleton
class RecordingRepository @Inject constructor(
    private val api: PixelRecApi,
    private val dao: RecordingDao,
    private val authManager: AuthManager,
) {
    /** All recordings, sorted newest first. Emits on every DB change. */
    val recordings: Flow<List<Recording>> = dao.observeAll().map { entities ->
        entities.map { it.toApiModel() }
    }

    fun observeRecording(id: String): Flow<Recording?> =
        dao.observeById(id).map { it?.toApiModel() }

    /**
     * Refresh recordings list from the API and upsert into Room.
     * Call this on pull-to-refresh or initial load.
     */
    suspend fun syncRecordings(limit: Int = 50, offset: Int = 0): Result<Unit> = runCatching {
        if (!authManager.isAuthenticated) return@runCatching // Skip sync for guests
        val remote = api.getRecordings(limit, offset)
        dao.upsertAll(remote.map { it.toEntity() })
    }

    suspend fun getRecording(id: String): Result<Recording> = runCatching {
        val recording = api.getRecording(id)
        dao.upsert(recording.toEntity())
        recording
    }

    suspend fun pollStatus(id: String): Result<RecordingStatus> = runCatching {
        val status = api.getRecordingStatus(id)
        // Partial update — preserve local fields
        dao.getById(id)?.let { existing ->
            dao.upsert(
                existing.copy(
                    status = status.status,
                    thumbnailUrl = status.thumbnailUrl ?: existing.thumbnailUrl,
                    aiMetadata = status.aiMetadata ?: existing.aiMetadata,
                )
            )
        }
        status
    }

    /**
     * Upload a locally recorded file.
     * Saves a local entity first so it appears immediately in the UI.
     */
    suspend fun uploadRecording(
        file: File,
        title: String,
        durationMs: Long,
        aspectRatio: String,
    ): Result<Recording> = runCatching {
        val filePart = MultipartBody.Part.createFormData(
            "file",
            file.name,
            file.asRequestBody("video/mp4".toMediaTypeOrNull()),
        )
        val recording = api.uploadRecording(
            file = filePart,
            title = title.toRequestBody("text/plain".toMediaTypeOrNull()),
            platform = "android".toRequestBody("text/plain".toMediaTypeOrNull()),
            durationMs = durationMs.toString().toRequestBody("text/plain".toMediaTypeOrNull()),
            aspectRatio = aspectRatio.toRequestBody("text/plain".toMediaTypeOrNull()),
        )
        dao.upsert(recording.toEntity(localFilePath = file.absolutePath))
        recording
    }

    /**
     * For Guest/Free tier users: save the recording locally in Room.
     * Generates a local UUID, marked as "ready".
     */
    suspend fun saveLocalRecordingOnly(
        file: File,
        title: String,
        durationMs: Long,
        aspectRatio: String,
    ): Result<Recording> = runCatching {
        val id = UUID.randomUUID().toString()
        val formattedDate = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).format(Date())
        val recording = Recording(
            id = id,
            title = title,
            status = "ready",
            durationMs = durationMs,
            aspectRatio = aspectRatio,
            thumbnailUrl = null,
            processedUrl = null,
            rawUrl = null,
            shareToken = null,
            isPublic = false,
            viewCount = 0,
            aiMetadata = null,
            createdAt = formattedDate,
            updatedAt = null,
        )
        dao.upsert(recording.toEntity(localFilePath = file.absolutePath))
        recording
    }

    suspend fun deleteRecording(id: String): Result<Unit> = runCatching {
        if (authManager.isAuthenticated) {
            api.deleteRecording(id)
        }
        dao.deleteById(id)
    }

    suspend fun triggerAIEnhance(id: String): Result<AIJob> = runCatching {
        api.triggerEnhance(id)
    }

    suspend fun getAIResults(id: String): Result<AIMetadata> = runCatching {
        val metadata = api.getAIResults(id)
        dao.updateAIMetadata(id, metadata)
        metadata
    }

    suspend fun generateScript(id: String, context: String? = null): Result<ScriptResponse> =
        runCatching { api.generateScript(ScriptRequest(id, context)) }

    suspend fun createShareLink(id: String, ctaUrl: String? = null, ctaText: String? = null): Result<ShareLinkData> =
        runCatching { api.createShareLink(CreateShareRequest(id, ctaUrl, ctaText)) }
}

// ── Mapping helpers ───────────────────────────────────────────────────────────

private fun Recording.toEntity(localFilePath: String? = null) = RecordingEntity(
    id = id,
    title = title,
    status = status,
    durationMs = durationMs,
    aspectRatio = aspectRatio,
    thumbnailUrl = thumbnailUrl,
    processedUrl = processedUrl,
    rawUrl = rawUrl,
    shareToken = shareToken,
    isPublic = isPublic,
    viewCount = viewCount,
    aiMetadata = aiMetadata,
    createdAt = createdAt,
    updatedAt = updatedAt,
    localFilePath = localFilePath,
)

private fun RecordingEntity.toApiModel() = Recording(
    id = id,
    title = title,
    status = status,
    durationMs = durationMs,
    aspectRatio = aspectRatio,
    thumbnailUrl = thumbnailUrl,
    processedUrl = processedUrl,
    rawUrl = rawUrl ?: localFilePath,
    shareToken = shareToken,
    isPublic = isPublic,
    viewCount = viewCount,
    aiMetadata = aiMetadata,
    createdAt = createdAt,
    updatedAt = updatedAt,
)
