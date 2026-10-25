# PixelRec — iOS App

Swift + SwiftUI screen recording app for iPhone and iPad.
Shares the same FastAPI backend as the desktop Electron app and Next.js web dashboard.

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Swift 5.9 |
| UI | SwiftUI |
| Navigation | NavigationStack |
| HTTP | URLSession async/await (actor) |
| Local DB | SwiftData |
| Video Player | AVKit (VideoPlayer) |
| Screen Recording | RPScreenRecorder (in-app) + Broadcast Extension (cross-app) |
| Webcam BG Blur | Vision `VNGeneratePersonSegmentationRequest` + Core Image |
| Auth Storage | Keychain Services |
| Reactive | Combine + `@Published` |

## Prerequisites

- Xcode 15.2+
- iOS 17+ deployment target
- Apple Developer account (for device testing + Broadcast Extension)

## Project Structure

```
ios/
├── Package.swift                       ← Swift Package Manager manifest
├── PixelRec/
│   ├── App/
│   │   ├── PixelRecApp.swift           ← @main entry + RootView
│   │   └── DesignSystem.swift          ← Brand colors, fonts, view modifiers
│   ├── Core/
│   │   ├── API/
│   │   │   ├── PixelRecAPIClient.swift ← actor URLSession REST client
│   │   │   └── Models.swift            ← Codable structs (mirrors backend)
│   │   ├── Auth/
│   │   │   └── AuthManager.swift       ← Keychain JWT + AuthState publisher
│   │   └── Storage/
│   │       └── RecordingStore.swift    ← SwiftData offline-first store
│   ├── Features/
│   │   ├── MainTabView.swift           ← Tab container (Library/Record/Settings)
│   │   ├── Auth/LoginView.swift        ← Login screen
│   │   ├── Home/HomeView.swift         ← Recordings library + NavigationStack
│   │   ├── Record/
│   │   │   ├── RecordSetupView.swift   ← Setup + RPScreenRecorder + broadcast
│   │   │   └── ScreenRecordManager.swift ← RPScreenRecorder + AVAssetWriter
│   │   ├── Editor/EditorView.swift     ← Export presets + AI trigger
│   │   ├── Player/PlayerView.swift     ← AVKit VideoPlayer
│   │   ├── AIResults/AIResultsView.swift ← Script + captions + click detection
│   │   ├── Share/ShareView.swift       ← ShareLink + UIPasteboard
│   │   ├── Billing/BillingView.swift   ← WKWebView → Polar.sh
│   │   └── Settings/SettingsView.swift ← Profile + plan + logout
│   └── Services/
│       └── BackgroundSegmentation.swift ← Vision selfie segmentation
├── PixelRecBroadcast/
│   └── SampleHandler.swift             ← RPBroadcastSampleHandler (cross-app)
└── PixelRecTests/
```

## Setup

### 1. Generate and open the Xcode project

```bash
brew install xcodegen
cd ios
xcodegen generate --spec project.yml
open PixelRec.xcodeproj
```

### 2. Configure Signing

In Xcode → Targets → PixelRec → Signing & Capabilities:
- Set your Apple Developer Team
- Bundle ID: `com.pixelrec.app`

For the Broadcast Extension target (PixelRecBroadcast):
- Bundle ID: `com.pixelrec.PixelRecBroadcast`

### 3. App Group (Broadcast Extension)

Both targets need the same App Group for shared storage:
1. Add capability **App Groups** to both `PixelRec` and `PixelRecBroadcast`
2. Create group: `group.com.pixelrec.shared`

### 4. API URL

Edit `ios/PixelRec/Core/API/PixelRecAPIClient.swift`:

```swift
enum APIConfig {
    #if DEBUG
    static let baseURL = "http://localhost:8000"    // ← your dev server
    #else
    static let baseURL = "https://api.pixelrec.app" // ← production
    #endif
}
```

> **Note**: To connect to a local server from a physical device, use your Mac's IP
> address (e.g. `http://192.168.1.x:8000`) instead of `localhost`.

### 5. Run

```
Product → Run (⌘R)
```

Use a real device for:
- Broadcast Extension testing (simulator cannot use ReplayKit extensions)
- Camera/microphone access

## Screen Recording

### In-App Recording (RPScreenRecorder)
Records PixelRec's own UI content:
1. User taps **Record** tab
2. Taps the big record button
3. `ScreenRecordManager` starts `RPScreenRecorder` + `AVAssetWriter` (H264/AAC)
4. Stop → file written to Documents/Recordings/
5. Upload dialog appears → file sent to backend via multipart

### Cross-App Recording (Broadcast Extension)
Records any app on the device:
1. User taps "Record Any App"
2. `RPSystemBroadcastPickerView` launches
3. System starts `PixelRecBroadcast` extension process
4. `SampleHandler` writes frames to App Group shared container
5. Main app reads path from shared UserDefaults and uploads

## Webcam Background Blur

`BackgroundSegmentation.swift` uses **Vision** `VNGeneratePersonSegmentationRequest`:
- Equivalent of the desktop `useWebcamBackground.ts` (MediaPipe)
- Uses `CIBlendWithMask` + `CIGaussianBlur` Core Image filters
- No third-party dependencies
- Modes: `none`, `blur(radius:)`, `remove(color:)`

## Adding Inter Font

1. Download `Inter.ttc` from [rsms.me/inter](https://rsms.me/inter/)
2. Add to Xcode project → PixelRec target
3. Add to `Info.plist`:
```xml
<key>UIAppFonts</key>
<array>
    <string>Inter.ttc</string>
</array>
```

## Known Limitations

| Feature | Desktop | iOS |
|---|---|---|
| System audio capture | ✅ | ⚠️ Broadcast Extension only |
| Full video editor (FFmpeg) | ✅ | ❌ Server-side only |
| Whisper local captions | ✅ | ❌ Backend Whisper |
| Social export (FFmpeg) | ✅ | ❌ Server-side only |
| Keystroke display | ✅ | ❌ (iOS privacy) |
| Webcam background blur | ✅ MediaPipe | ✅ Vision |
| AI script gen | ✅ Groq | ✅ via backend |
