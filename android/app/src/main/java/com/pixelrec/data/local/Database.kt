package com.pixelrec.data.local

import androidx.room.*
import com.pixelrec.data.api.models.AIMetadata
import com.squareup.moshi.Moshi
import kotlinx.coroutines.flow.Flow

// ── Type Converters ───────────────────────────────────────────────────────────

class Converters {
    private val moshi = Moshi.Builder().build()
    private val adapter = moshi.adapter(AIMetadata::class.java)

    @TypeConverter
    fun fromAIMetadata(value: AIMetadata?): String? =
        value?.let { adapter.toJson(it) }

    @TypeConverter
    fun toAIMetadata(value: String?): AIMetadata? =
        value?.let { adapter.fromJson(it) }
}

// ── Entity ────────────────────────────────────────────────────────────────────

/**
 * Local Room cache of a recording. Mirrors the API Recording model.
 * Kept offline-first so the library loads even without network.
 */
@Entity(tableName = "recordings")
data class RecordingEntity(
    @PrimaryKey val id: String,
    val title: String,
    val status: String,
    val durationMs: Long,
    val aspectRatio: String,
    val thumbnailUrl: String?,
    val processedUrl: String?,
    val rawUrl: String?,
    val shareToken: String?,
    val isPublic: Boolean,
    val viewCount: Int,
    val aiMetadata: AIMetadata?,
    val createdAt: String,
    val updatedAt: String?,
    /** Path to locally recorded file (before upload completes) */
    val localFilePath: String? = null,
    /** Upload progress 0-100, null if not uploading */
    val uploadProgress: Int? = null,
    val lastSyncedAt: Long = System.currentTimeMillis(),
)

// ── DAO ───────────────────────────────────────────────────────────────────────

@Dao
interface RecordingDao {

    @Query("SELECT * FROM recordings ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<RecordingEntity>>

    @Query("SELECT * FROM recordings WHERE id = :id")
    fun observeById(id: String): Flow<RecordingEntity?>

    @Query("SELECT * FROM recordings WHERE id = :id")
    suspend fun getById(id: String): RecordingEntity?

    @Query("SELECT * FROM recordings WHERE status = 'uploading' OR localFilePath IS NOT NULL")
    suspend fun getPendingUploads(): List<RecordingEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(recording: RecordingEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(recordings: List<RecordingEntity>)

    @Query("UPDATE recordings SET status = :status, uploadProgress = :progress WHERE id = :id")
    suspend fun updateUploadState(id: String, status: String, progress: Int?)

    @Query("UPDATE recordings SET aiMetadata = :metadata, status = 'ready' WHERE id = :id")
    suspend fun updateAIMetadata(id: String, metadata: AIMetadata?)

    @Delete
    suspend fun delete(recording: RecordingEntity)

    @Query("DELETE FROM recordings WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM recordings WHERE lastSyncedAt < :cutoffMs AND localFilePath IS NULL")
    suspend fun evictStale(cutoffMs: Long)
}

// ── Database ──────────────────────────────────────────────────────────────────

@Database(
    entities = [RecordingEntity::class],
    version = 1,
    exportSchema = true,
)
@TypeConverters(Converters::class)
abstract class PixelRecDatabase : RoomDatabase() {
    abstract fun recordingDao(): RecordingDao
}
