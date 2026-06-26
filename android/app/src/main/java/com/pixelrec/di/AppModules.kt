package com.pixelrec.di

import android.content.Context
import androidx.room.Room
import com.pixelrec.BuildConfig
import com.pixelrec.data.api.PixelRecApi
import com.pixelrec.data.auth.AuthManager
import com.pixelrec.data.local.PixelRecDatabase
import com.pixelrec.data.local.RecordingDao
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    @Provides
    @Singleton
    fun provideMoshi(): Moshi = Moshi.Builder()
        .addLast(KotlinJsonAdapterFactory())
        .build()

    @Provides
    @Singleton
    fun provideOkHttpClient(authManager: AuthManager): OkHttpClient {
        val logging = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BODY
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }

        return OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(120, TimeUnit.SECONDS)    // large video uploads
            .writeTimeout(300, TimeUnit.SECONDS)   // 5 min for upload chunks
            .addInterceptor { chain ->
                // Attach Bearer token to every authenticated request
                val token = authManager.token
                val request = if (token != null) {
                    chain.request().newBuilder()
                        .addHeader("Authorization", "Bearer $token")
                        .addHeader("X-Client-Platform", "android")
                        .build()
                } else {
                    chain.request()
                }
                val response = chain.proceed(request)

                // On 401 — clear session and let UI react via AuthState flow
                if (response.code == 401) {
                    authManager.clearSession()
                }
                response
            }
            .addInterceptor(logging)
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(okHttpClient: OkHttpClient, moshi: Moshi): Retrofit =
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL + "/")
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()

    @Provides
    @Singleton
    fun providePixelRecApi(retrofit: Retrofit): PixelRecApi =
        retrofit.create(PixelRecApi::class.java)
}

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): PixelRecDatabase =
        Room.databaseBuilder(context, PixelRecDatabase::class.java, "pixelrec.db")
            .fallbackToDestructiveMigration()
            .build()

    @Provides
    @Singleton
    fun provideRecordingDao(db: PixelRecDatabase): RecordingDao = db.recordingDao()
}
