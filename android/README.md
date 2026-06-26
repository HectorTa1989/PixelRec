# PixelRec — Android App

Kotlin + Jetpack Compose screen recording app for Android.
Shares the same FastAPI backend as the desktop Electron app and Next.js web dashboard.

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Kotlin |
| UI | Jetpack Compose + Material3 |
| Navigation | Navigation Compose |
| DI | Hilt |
| HTTP | Retrofit 2 + OkHttp + Moshi |
| Local DB | Room |
| Video Player | Media3 (ExoPlayer) |
| Screen Recording | MediaProjection API (Foreground Service) |
| Webcam BG Blur | ML Kit Selfie Segmentation |
| Camera | CameraX |
| Images | Coil |
| Auth Storage | EncryptedSharedPreferences (AES256-GCM) |
| Background Jobs | WorkManager |

## Prerequisites

- Android Studio Hedgehog (2023.1) or newer
- Android SDK 35 (compileSdk) with min SDK 26 (Android 8.0)
- Java 17

## Setup

### 1. Open in Android Studio

```
File → Open → PixelRec-v4_Recordly-based/android/
```

### 2. Configure Build Variants

| Variant | API Base URL | Notes |
|---|---|---|
| `debug` | `http://10.0.2.2:8000` | `10.0.2.2` = host machine from emulator |
| `release` | `https://api.pixelrec.app` | Production |

The URLs are set in `app/build.gradle.kts` via `buildConfigField`.

### 3. Run

On emulator or physical device:
```
Run → app (debug)
```

Or via Gradle:
```bash
./gradlew installDebug
```

## Architecture

```
android/app/src/main/java/com/pixelrec/
├── PixelRecApplication.kt       ← @HiltAndroidApp
├── MainActivity.kt              ← NavHost + all navigation destinations
├── data/
│   ├── api/
│   │   ├── PixelRecApi.kt       ← Retrofit interface (mirrors backend REST)
│   │   └── models/Models.kt     ← Moshi data classes (snake_case ↔ camelCase)
│   ├── auth/
│   │   └── AuthManager.kt       ← EncryptedSharedPreferences JWT storage
│   ├── local/
│   │   └── Database.kt          ← Room DB + RecordingDao
│   └── repository/
│       └── RecordingRepository.kt ← Offline-first (Room + API sync)
├── di/
│   └── AppModules.kt            ← Hilt: NetworkModule + DatabaseModule
├── recording/
│   ├── ScreenRecorderService.kt ← MediaProjection foreground service
│   └── WebcamSegmentation.kt    ← ML Kit background blur/removal
├── ui/
│   ├── auth/                    ← LoginScreen + AuthViewModel
│   ├── home/                    ← HomeScreen + HomeViewModel
│   ├── record/                  ← RecordScreen + RecordViewModel
│   ├── editor/                  ← EditorScreen + EditorViewModel
│   ├── player/                  ← PlayerScreen (Media3 ExoPlayer)
│   ├── ai/                      ← AIResultScreen
│   ├── share/                   ← ShareScreen
│   ├── billing/                 ← BillingScreen (WebView → Polar.sh)
│   └── settings/                ← SettingsScreen
└── theme/
    ├── Color.kt                 ← Brand palette (matches desktop CSS)
    ├── Type.kt                  ← Inter font + M3 typography
    └── Theme.kt                 ← Material3 dark scheme
```

## Screen Recording

The app uses **MediaProjection API** via a foreground service:

1. User taps Record → `RecordScreen` launches `ScreenRecorderService`
2. Android shows consent dialog
3. Service captures screen via `MediaProjection` → `VirtualDisplay` → `MediaRecorder`
4. Output: `H264/AAC MP4` at 6 Mbps / 30 fps in app-private storage
5. On stop → file uploaded via `RecordingRepository.uploadRecording()`

> **Requires**: `FOREGROUND_SERVICE_MEDIA_PROJECTION` permission (Android 14+)

## Webcam Background Blur

`WebcamSegmentation.kt` uses **ML Kit Selfie Segmentation** (STREAM_MODE):
- Same concept as the desktop `useWebcamBackground.ts` (MediaPipe)
- Real-time foreground/background mask → pixel-level alpha blend
- Modes: `NONE`, `BLUR`, `REMOVE`

## Adding Inter Font

Download the Inter font files from [rsms.me/inter](https://rsms.me/inter/) and place in:
```
android/app/src/main/res/font/
  inter_regular.ttf
  inter_medium.ttf
  inter_semibold.ttf
  inter_bold.ttf
```

## App Icon

Replace `res/mipmap-*/ic_launcher*` with your PixelRec icon. Use Android Studio's
**Image Asset** tool (File → New → Image Asset).
