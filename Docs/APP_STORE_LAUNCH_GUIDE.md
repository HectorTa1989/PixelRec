# Hướng Dẫn Launch App lên App Store & Play Store

Hướng dẫn chi tiết để đăng tải PixelRec lên Apple App Store (iOS) và Google Play Store (Android).

---

## Mục Lục

- [Điều Kiện Cần Thiết](#điều-kiện-cần-thiết)
- [Launch lên iOS App Store](#launch-lên-ios-app-store)
- [Launch lên Android Play Store](#launch-lên-android-play-store)
- [Checklist Sau Launch](#checklist-sau-launch)

---

## Điều Kiện Cần Thiết

### Yêu Cầu Chung

- **Backend Production Server**: FastAPI backend đã được deploy và có thể truy cập
- **Storage**: Cloudflare R2 hoặc AWS S3 đã cấu hình để lưu trữ video
- **Payment Integration**: Polar.sh billing đã được cấu hình
- **Domain**: `api.pixelrec.app` và `pixelrec.app` đã đăng ký
- **Privacy Policy**: Đã đăng tại `pixelrec.app/privacy`
- **Terms of Service**: Đã đăng tại `pixelrec.app/terms`

### Tài Khoản Developer

| Platform | Loại Tài Khoản | Chi Phí | Link |
|---|---|---|---|
| Apple Developer | Cá nhân/Tổ chức | $99/năm | [developer.apple.com](https://developer.apple.com) |
| Google Play Developer | Cá nhân/Tổ chức | $25 (một lần) | [play.google.com/console](https://play.google.com/console) |

---

## Launch lên iOS App Store

### Giai Đoạn 1: Thiết Lập Apple Developer

#### 1.1 Tạo Tài Khoản Apple Developer

1. Truy cập [developer.apple.com](https://developer.apple.com)
2. Click "Account" → "Enroll"
3. Chọn **Individual** (Cá nhân) hoặc **Organization** (Tổ chức)
4. Hoàn tất thanh toán ($99/năm)
5. Chờ email xác nhận (1-3 ngày cho tổ chức)

#### 1.2 Cấu Hình App ID

1. Đi đến **Certificates, Identifiers & Profiles**
2. Chọn **Identifiers** → **App IDs**
3. Click **+** để tạo App ID mới
4. Đặt **Bundle ID**: `com.pixelrec.app`
5. Bật các capabilities:
   - **App Groups** (bắt buộc - để chia sẻ dữ liệu với Broadcast Extension)
   - **iCloud** (tùy chọn, cho backup)
   - **Push Notifications** (tùy chọn, cho thông báo)

**Lưu ý về Screen Recording**:
- **In-app recording** (RPScreenRecorder): Không cần capability riêng, chỉ cần import ReplayKit framework trong Xcode
- **Cross-app recording** (Broadcast Extension): Tạo extension target trong Xcode, không cần cấu hình capability trong Developer Portal (xem Giai Đoạn 2)

#### 1.3 Tạo Provisioning Profiles

**Development Profile** (để test):
1. Đi đến **Profiles** → **Development**
2. Click **+** → **iOS App Development**
3. Chọn App ID: `com.pixelrec.app`
4. Chọn development team của bạn
5. Chọn thiết bị test
6. Download và cài trong Xcode

**App Store Profile** (để phân phối):
1. Đi đến **Profiles** → **Distribution**
2. Click **+** → **App Store**
3. Chọn App ID: `com.pixelrec.app`
4. Chọn distribution team của bạn
5. Download và cài trong Xcode

### Giai Đoạn 2: Cấu Hình Xcode

#### 2.1 Cập Nhật Bundle Identifiers

Mở `ios/PixelRec.xcodeproj`:

**Main App Target (PixelRec)**:
- Bundle Identifier: `com.pixelrec.app`
- Team: Chọn Apple Developer Team của bạn
- Version: `1.0.0`
- Build: `1`

#### 2.2 Tạo Broadcast Extension (cho Cross-App Recording)

Nếu chưa có Broadcast Extension:

1. Trong Xcode, chọn File → New → Target
2. Chọn **Broadcast Upload Extension** (dưới mục Application Extension)
3. Product Name: `PixelRecBroadcast`
4. Bundle Identifier sẽ tự động là `com.pixelrec.app.PixelRecBroadcast`
5. Đảm bảo "Embed in Application" chọn **PixelRec**
6. Click **Finish**

Xcode sẽ tự động:
- Tạo extension target với Bundle ID `com.pixelrec.app.PixelRecBroadcast`
- Thêm extension vào project
- Tạo file `SampleHandler.swift` (xử lý recording)

#### 2.3 Cấu Hình App Groups

Cả 2 targets cần cùng App Group:

1. Chọn **PixelRec** target → **Signing & Capabilities**
2. Click **+ Capability** → **App Groups**
3. Thêm: `group.com.pixelrec.shared`
4. Làm lại cho **PixelRecBroadcast** target

#### 2.4 Cập Nhật URL API Production

Edit `ios/PixelRec/Core/API/PixelRecAPIClient.swift`:

```swift
enum APIConfig {
    #if DEBUG
    static let baseURL = "http://localhost:8000"
    #else
    static let baseURL = "https://api.pixelrec.app" // Production
    #endif
}
```

#### 2.5 Thêm App Icons

Tạo icons cho tất cả kích thước cần thiết:
- Sử dụng [AppIconGenerator](https://appicon.co) hoặc công cụ Image Asset của Xcode
- Kích thước bắt buộc: 1024x1024 (App Store), tất cả kích thước iOS
- Đặt trong `PixelRec/Assets.xcassets/AppIcon.appiconset`

#### 2.6 Cấu Hình Info.plist

Thêm các keys bắt buộc vào `PixelRec/Info.plist`:

```xml
<key>NSMicrophoneUsageDescription</key>
<string>PixelRec needs microphone access to record audio with your screen recordings.</string>

<key>NSCameraUsageDescription</key>
<string>PixelRec needs camera access for webcam recording with background blur effects.</string>

<key>NSPhotoLibraryAddUsageDescription</key>
<string>PixelRec needs permission to save recordings to your photo library.</string>

<key>NSPhotoLibraryUsageDescription</key>
<string>PixelRec needs access to your photo library to import videos for editing.</string>

<key>UIFileSharingEnabled</key>
<true/>

<key>LSSupportsOpeningDocumentsInPlace</key>
<true/>
```

#### 2.6 Thêm Privacy Manifest (iOS 17+)

Tạo `PixelRec/PrivacyInfo.xcprivacy`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSPrivacyTracking</key>
    <false/>
    <key>NSPrivacyCollectedDataTypes</key>
    <array/>
    <key>NSPrivacyAccessedAPITypes</key>
    <array>
        <dict>
            <key>NSPrivacyAccessedAPIType</key>
            <string>NSPrivacyAccessedAPICategoryDiskSpace</string>
            <key>NSPrivacyAccessedAPITypeReasons</key>
            <array>
                <string>CA92.1</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
```

### Giai Đoạn 3: Build & Archive

#### 3.1 Clean Build

```bash
cd ios
xcodebuild clean -project PixelRec.xcodeproj -scheme PixelRec
```

#### 3.2 Archive cho App Store

**Qua Xcode**:
1. Chọn **Any iOS Device (arm64)** làm target
2. Product → Archive (⌘⇧B)
3. Chờ archive hoàn thành
4. Archive Organizer sẽ hiện ra

**Qua Command Line**:
```bash
xcodebuild archive \
  -project PixelRec.xcodeproj \
  -scheme PixelRec \
  -archivePath ./build/PixelRec.xcarchive \
  -configuration Release \
  -destination 'generic/platform=iOS'
```

#### 3.3 Validate Archive

1. Trong Archive Organizer, chọn archive của bạn
2. Click **Validate App**
3. Đăng nhập với Apple ID
4. Sửa các lỗi validation (thiếu icons, bundle ID sai, v.v.)

### Giai Đoạn 4: Thiết Lập App Store Connect

#### 4.1 Tạo App Record

1. Đi đến [App Store Connect](https://appstoreconnect.apple.com)
2. **My Apps** → **+** → **New App**
3. Điền thông tin:
   - **Platform**: iOS
   - **Name**: PixelRec
   - **Primary Language**: English
   - **Bundle ID**: `com.pixelrec.app`
   - **SKU**: `PIXELREC-001` (định danh duy nhất)
4. Click **Create**

#### 4.2 Thông Tin App

**Pricing & Availability**:
- Price: Free (với in-app purchases qua Polar.sh web)
- Availability: Tất cả quốc gia
- Content Rights: Xác nhận bạn sở hữu tất cả nội dung

**App Information**:
- **Category**: Productivity → Video
- **Subcategory**: Screen Recording
- **Age Rating**: 4+ (không có nội dung hạn chế)
- **Export Compliance**: Yes (sử dụng encryption)

#### 4.3 Upload Build

1. Trong Archive Organizer, click **Distribute App**
2. Chọn **App Store Connect**
3. Chọn **Automatically manage signing**
4. Click **Upload**
5. Chờ xử lý (10-30 phút)
6. Build xuất hiện trong App Store Connect → **TestFlight** → **iOS**

### Giai Đoạn 5: Metadata App Store

#### 5.1 Thông Tin App

**Name (tối đa 30 ký tự)**: `PixelRec`

**Subtitle (tối đa 30 ký tự)**: `AI Screen Recorder`

**Description (tối đa 4000 ký tự)**:
```
PixelRec is the AI-powered screen recording app that transforms raw captures into polished demos, sales videos, and bug reports in seconds.

KEY FEATURES:
• Screen Recording: Record your screen with system audio and microphone
• Cross-App Recording: Record any app on your device via Broadcast Extension
• AI Enhancement: Auto-generate scripts, captions, and click highlights
• Webcam Background Blur: Blur or remove your webcam background instantly
• Social Export: Export to YouTube, TikTok, Instagram, LinkedIn, and X (Twitter)
• Cloud Sync: Access recordings across desktop, web, and mobile
• Brand Kits: Apply your brand colors, fonts, and logos automatically

PERFECT FOR:
• Product demos and walkthroughs
• Sales videos and personalized intros
• Bug reports and developer feedback
• Tutorial and educational content
• Social media content creation

PixelRec uses advanced AI (Groq, Gemini) to analyze your recordings and generate professional scripts, captions, and highlights. The local-first approach ensures privacy while cloud processing delivers powerful AI features.

Download PixelRec and start creating professional screen recordings in minutes.

Privacy Policy: pixelrec.app/privacy
Terms of Service: pixelrec.app/terms
```

**Keywords (100 char max)**: `screen recorder, video capture, AI, demo, tutorial`

**Support URL**: `https://pixelrec.app/support`

**Marketing URL**: `https://pixelrec.app`

#### 5.2 Screenshots (Bắt Buộc)

Upload screenshots cho tất cả kích thước thiết bị cần thiết:

**iPhone 6.7" Display** (1290x2796):
- 1. Màn hình chính với thư viện recordings
- 2. Đang recording
- 3. Panel AI enhancement
- 4. Tùy chọn export
- 5. Preview social export
- 6. Màn hình settings

**iPhone 5.5" Display** (1242x2208):
- Cùng 6 screenshots được scale

**iPad Pro 12.9" Display** (2048x2732):
- 6 screenshots hiển thị layout tối ưu cho iPad

#### 5.3 App Preview Videos (Tùy Chọn)

Tạo video preview 15-30 giây:
- iPhone 6.7" (2160x3840, portrait)
- iPad Pro 12.9" (2160x3840, portrait)

#### 5.4 Age Rating

Hoàn tất bảng câu hỏi age rating:
- **Violence**: None
- **Sexual Content**: None
- **Profanity**: None
- **Drugs**: None
- **Gambling**: None
- **Unrestricted Web Access**: No

Kết quả: **4+**

### Giai Đoạn 6: Submit để Review

#### 6.1 Thêm Thông Tin Version

1. Đi đến **App Store** → **iOS App** → **1.0 Prepare for Submission**
2. Điền tất cả các trường bắt buộc (metadata từ Giai Đoạn 5)
3. Upload screenshots và preview videos
4. Click **Add for Review**

#### 6.2 Thông Tin Review

**Export Compliance**:
- "Yes, this app uses encryption"
- "App uses encryption for authentication only"

**Content Rights**:
- "I own all rights to the content"

**App ID and Privacy**:
- Hoàn tất tất cả câu hỏi privacy
- Không thu thập dữ liệu (tất cả dữ liệu xử lý server-side)

#### 6.3 Submit

1. Click **Submit for Review**
2. Xác nhận submission
3. Chờ review (thường 1-3 ngày)

#### 6.4 Quy Trình Review

Apple sẽ review:
- Chức năng và độ ổn định của app
- Chất lượng UI/UX
- Tuân thủ App Store guidelines
- Privacy và xử lý dữ liệu
- In-app purchases (nếu có)

**Lý Do Bị Reject Thường Gặp**:
- Thiếu hoặc sai metadata
- App crash hoặc bug
- Vi phạm Human Interface Guidelines
- Privacy policy không thể truy cập
- Thiếu mô tả permissions bắt buộc

### Giai Đoạn 7: Release

#### 7.1 Được Duyệt

Sau khi được duyệt:
1. Đi đến **Pricing and Availability**
2. Đặt **Release Date** hoặc chọn **Manual Release**
3. Click **Release**
4. App xuất hiện trên App Store trong vòng 24 giờ

#### 7.2 Manual Release

Để kiểm soát rollout:
1. Chọn **Manual Release** trong phần pricing
2. Sau khi được duyệt, click **Release** khi sẵn sàng

---

## Launch lên Android Play Store

### Giai Đoạn 1: Thiết Lập Google Play Developer

#### 1.1 Tạo Tài Khoản Google Play Developer

1. Đi đến [play.google.com/console](https://play.google.com/console)
2. Click **Create account**
3. Thanh toán phí đăng ký $25 (một lần)
4. Hoàn tất hồ sơ developer (tên, email, số điện thoại)
5. Chờ xác minh (1-2 ngày)

#### 1.2 Tạo App

1. Trong Play Console, click **Create app**
2. Điền thông tin:
   - **App name**: PixelRec
   - **App language**: English
   - **Free or Paid**: Free
3. Click **Create app**

#### 1.3 Hoàn Tất Dashboard Checklist

Hoàn tất tất cả các phần bắt buộc:
- Store listing
- Content rating
- Target audience
- Data safety
- Privacy policy URL
- App access

### Giai Đoạn 2: Cấu Hình Android Studio

#### 2.1 Cập Nhật Cấu Hình Build

Edit `android/app/build.gradle.kts`:

```kotlin
android {
    namespace = "com.pixelrec.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.pixelrec.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        // Production API URL
        buildConfigField("String", "API_BASE_URL", "\"https://api.pixelrec.app\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
    }

    signingConfigs {
        create("release") {
            storeFile = file("../keystore/pixelrec-release.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = System.getenv("KEY_ALIAS")
            keyPassword = System.getenv("KEY_PASSWORD")
        }
    }
}
```

#### 2.2 Tạo Signing Key

**Quan Trọng**: Giữ file keystore an toàn và không bao giờ commit vào git.

```bash
cd android
keytool -genkey -v -keystore keystore/pixelrec-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias pixelrec \
  -storepass YOUR_STORE_PASSWORD \
  -keypass YOUR_KEY_PASSWORD \
  -dname "CN=PixelRec, OU=Development, O=PixelRec, L=City, ST=State, C=US"
```

Thêm vào `.gitignore`:
```
android/keystore/
```

Lưu trữ environment variables trong CI/CD (GitHub Actions, v.v.):
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

#### 2.3 Cập Nhật Manifest

Edit `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Permissions -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <!-- Screen recording requires at least Android 8.0 -->
    <uses-feature android:name="android.hardware.camera.any" android:required="false" />

    <application
        android:name=".PixelRecApplication"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="PixelRec"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.PixelRec"
        android:requestLegacyExternalStorage="true"
        tools:targetApi="35">

        <!-- Foreground Service for Screen Recording -->
        <service
            android:name=".recording.ScreenRecorderService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="mediaProjection" />

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:theme="@style/Theme.PixelRec">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
```

#### 2.4 Thêm App Icons

Tạo icons bằng Android Studio:
1. Right-click `res/mipmap-ic_launcher` → **New** → **Image Asset**
2. Chọn **Launcher Icons (Adaptive and Legacy)**
3. Upload icon của bạn (512x512 PNG)
4. Click **Finish**

#### 2.5 Cấu Hình ProGuard

Edit `android/app/proguard-rules.pro`:

```proguard
# Keep Retrofit models
-keep class com.pixelrec.app.data.api.models.** { *; }

# Keep Moshi adapters
-keep @com.squareup.moshi.JsonClass class * {
    <init>();
}

# Keep Room entities
-keep class com.pixelrec.app.data.local.** { *; }

# Keep Hilt generated classes
-keep class dagger.hilt.** { *; }
-keep class javax.inject.** { *; }
-keep class * extends dagger.hilt.android.internal.managers.ViewComponentManager$FragmentContextWrapper { *; }
```

### Giai Đoạn 3: Build Release APK/AAB

#### 3.1 Build Release Bundle (AAB)

Google Play yêu cầu định dạng **Android App Bundle (AAB)**:

```bash
cd android
./gradlew bundleRelease
```

Output: `app/build/outputs/bundle/release/app-release.aab`

#### 3.2 Build Release APK (để test)

```bash
./gradlew assembleRelease
```

Output: `app/build/outputs/apk/release/app-release.apk`

#### 3.3 Test Release Build

Cài trên thiết bị thực:
```bash
adb install app/build/outputs/apk/release/app-release.apk
```

Test tất cả các luồng quan trọng:
- Login
- Screen recording
- Upload
- AI enhancement
- Export

### Giai Đoạn 4: Thiết Lập Play Console

#### 4.1 Main Store Listing

**App name**: PixelRec

**Short description (tối đa 80 ký tự)**:
`AI-powered screen recording with auto captions and social export.`

**Full description (tối đa 4000 ký tự)**:
```
PixelRec is the AI-powered screen recording app that transforms raw captures into polished demos, sales videos, and bug reports in seconds.

KEY FEATURES:
• Screen Recording: Record your screen with system audio and microphone
• AI Enhancement: Auto-generate scripts, captions, and click highlights
• Webcam Background Blur: Blur or remove your webcam background instantly using ML Kit
• Social Export: Export to YouTube, TikTok, Instagram, LinkedIn, and X (Twitter)
• Cloud Sync: Access recordings across desktop, web, and mobile
• Brand Kits: Apply your brand colors, fonts, and logos automatically
• Offline Mode: Record without internet, sync when connected

PERFECT FOR:
• Product demos and walkthroughs
• Sales videos and personalized intros
• Bug reports and developer feedback
• Tutorial and educational content
• Social media content creation

TECHNICAL HIGHLIGHTS:
• MediaProjection API for high-quality screen capture
• ML Kit Selfie Segmentation for real-time background blur
• Jetpack Compose for modern, responsive UI
• Room database for offline-first experience
• EncryptedSharedPreferences for secure auth storage

PixelRec uses advanced AI (Groq, Gemini) to analyze your recordings and generate professional scripts, captions, and highlights. The local-first approach ensures privacy while cloud processing delivers powerful AI features.

Download PixelRec and start creating professional screen recordings in minutes.

Privacy Policy: https://pixelrec.app/privacy
Terms of Service: https://pixelrec.app/terms
Support: https://pixelrec.app/support
```

#### 4.2 Đồ Họa

**App icon (512x512 PNG)**: Upload app icon của bạn

**Feature graphic (1024x500 PNG)**: Banner quảng cáo cho Play Store

**Screenshots** (Bắt buộc cho phone và tablet):

**Phone (ít nhất 2)**:
- Màn hình chính với recordings
- Đang recording
- Panel AI enhancement
- Tùy chọn export
- Preview social export

**Tablet (ít nhất 1)**:
- Layout tối ưu cho tablet

#### 4.3 Content Rating

Hoàn tất bảng câu hỏi content rating:
- **Violence**: None
- **Sexual Content**: None
- **Profanity**: None
- **Drugs**: None
- **Gambling**: None
- **Unrestricted Web Access**: No

Kết quả: **Everyone**

#### 4.4 Target Audience

- **Primary**: Độ tuổi 18-65
- **Secondary**: Tất cả độ tuổi
- **Not targeting**: Trẻ em dưới 13 tuổi

#### 4.5 Data Safety

Hoàn tất phần data safety:

**Data collected**:
- **Email address**: Để xác thực tài khoản
- **App activity**: Metadata recordings (title, duration)
- **Device or other IDs**: Cho analytics (tùy chọn)

**Data shared**:
- **None** (tất cả dữ liệu xử lý server-side)

**Security practices**:
- Dữ liệu mã hóa khi truyền tải (HTTPS)
- Dữ liệu mã hóa khi lưu trữ (tùy chọn)
- Dữ liệu có thể xóa theo yêu cầu

#### 4.6 URL Privacy Policy

Nhập: `https://pixelrec.app/privacy`

Đảm bảo trang có thể truy cập và bao gồm:
- Dữ liệu nào được thu thập
- Dữ liệu được sử dụng như thế nào
- Chính sách lưu giữ dữ liệu
- Quyền của người dùng
- Thông tin liên hệ

### Giai Đoạn 5: Upload Release

#### 5.1 Tạo Release

1. Đi đến **Testing & Release** → **Releases** → **Production**
2. Click **Create new release**
3. Upload file AAB: `app/build/outputs/bundle/release/app-release.aab`
4. Chờ xử lý (1-5 phút)

#### 5.2 Release Notes

**Version**: 1.0.0

**Release notes**:
```
Initial release of PixelRec - AI Screen Recorder

Features:
• Screen recording with system audio and microphone
• AI-powered script generation and captions
• Webcam background blur using ML Kit
• Social export to YouTube, TikTok, Instagram, LinkedIn, and X
• Cloud sync across desktop, web, and mobile
• Brand kit customization
• Offline recording mode

Bug fixes and improvements:
• Stable screen recording on Android 8.0+
• Optimized video compression
• Improved upload reliability
```

#### 5.3 Tùy Chọn Rollout

Chọn chiến lược rollout:
- **Staged rollout**: 1% → 5% → 20% → 50% → 100% (khuyên dùng)
- **Open testing**: Release cho beta testers trước
- **Internal testing**: Release chỉ cho team nội bộ
- **Full rollout**: Release cho tất cả người dùng ngay lập tức

**Khuyến nghị**: Bắt đầu với **Staged rollout ở 1%** để theo dõi crash reports và phản hồi người dùng.

### Giai Đoạn 6: Quy Trình Review

#### 6.1 Google Review

Google sẽ review:
- Chức năng và độ ổn định của app
- Tuân thủ Play Store policies
- Data safety và privacy
- Độ chính xác của content rating
- Sự phù hợp của target audience

**Thời gian review**: Thường 1-3 ngày

#### 6.2 Lý Do Bị Reject Thường Gặp

- Thiếu hoặc sai permissions
- App crash hoặc ANRs
- Vi phạm Play Store policies (ví dụ: hành vi lừa dối)
- Disclosure data safety không đầy đủ
- Thiếu privacy policy
- Nội dung không phù hợp

#### 6.3 Xử Lý Rejection

Nếu bị reject:
1. Đọc kỹ email rejection
2. Sửa các vấn đề
3. Build AAB mới với version code tăng lên
4. Upload release mới
5. Submit lại để review

### Giai Đoạn 7: Release

#### 7.1 Được Duyệt

Sau khi được duyệt:
1. Nếu staged rollout, theo dõi metrics (crash rate, ANR rate, user ratings)
2. Tăng dần phần trăm rollout
3. Nếu metrics tốt, tiến tới 100%

#### 7.2 Monitoring

Sau release, theo dõi:
- **Crash reports**: Play Console → **Quality** → **Crashes**
- **ANR reports**: Play Console → **Quality** → **ANRs**
- **User feedback**: Play Console → **Feedback** → **User reviews**
- **Performance metrics**: Play Console → **Statistics**

---

## Checklist Sau Launch

### iOS Sau Launch

- [ ] Theo dõi reviews App Store và phản hồi feedback
- [ ] Theo dõi App Analytics (downloads, sessions, crashes)
- [ ] Thiết lập TestFlight beta testing cho các version sau
- [ ] Chuẩn bị assets quảng cáo App Store (nếu được featured)
- [ ] Cập nhật privacy policy nếu việc thu thập dữ liệu thay đổi
- [ ] Theo dõi App Store Connect để phát hiện vấn đề

### Android Sau Launch

- [ ] Theo dõi crash reports và ANRs trên Play Console
- [ ] Phản hồi reviews người dùng trên Play Store
- [ ] Theo dõi thống kê Play Console (installs, ratings, revenue)
- [ ] Thiết lập internal và open testing tracks
- [ ] Cập nhật disclosure data safety nếu cần
- [ ] Theo dõi cập nhật policy của Google Play

### Cả Hai Nền Tảng

- [ ] Thiết lập analytics (Firebase Analytics, Mixpanel, v.v.)
- [ ] Cấu hình error tracking (Sentry, Bugsnag, v.v.)
- [ ] Thiết lập push notifications (nếu áp dụng)
- [ ] Chuẩn bị materials marketing (website, social media, app store optimization)
- [ ] Tạo flow onboarding người dùng
- [ ] Thiết lập channels hỗ trợ khách hàng
- [ ] Lập kế hoạch cho các bản cập nhật và tính năng thường xuyên

---

## Xử Lý Vấn Đề

### iOS - Vấn Đề Thường Gặp

**Archive thất bại với signing errors**:
- Xác minh provisioning profiles đã được cài đặt
- Kiểm tra bundle ID khớp với App ID trong Developer Portal
- Đảm bảo team đã được chọn trong Xcode

**App bị reject vì thiếu permissions**:
- Thêm tất cả usage descriptions bắt buộc vào Info.plist
- Test tất cả các luồng permission trên thiết bị thực

**Broadcast Extension không hoạt động**:
- Xác minh App Group được cấu hình trên cả 2 targets
- Kiểm tra suffix bundle ID khớp (`.PixelRecBroadcast`)
- Test trên thiết bị thực (simulator không hỗ trợ extensions)

### Android - Vấn Đề Thường Gặp

**Build thất bại với signing errors**:
- Xác minh file keystore tồn tại và có thể truy cập
- Kiểm tra environment variables được đặt đúng
- Đảm bảo key alias khớp với keystore

**App bị reject vì vi phạm policy**:
- Xem lại Play Console policy center
- Kiểm tra disclosure data safety đầy đủ
- Xác minh URL privacy policy có thể truy cập

**Screen recording không hoạt động**:
- Xác minh permission FOREGROUND_SERVICE_MEDIA_PROJECTION
- Test trên thiết bị Android 8.0+
- Kiểm tra luồng đồng ý MediaProjection

---

## Tài Nguyên

### iOS Resources

- [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)
- [App Store Connect Help](https://help.apple.com/app-store-connect/)
- [Xcode Documentation](https://developer.apple.com/documentation/xcode)

### Android Resources

- [Play Console Policy Center](https://play.google.com/console/about/developer-content-policy)
- [Play Console Help](https://support.google.com/googleplay/android-developer)
- [Android Developers](https://developer.android.com/)
- [Material Design Guidelines](https://m3.material.io/)

---

## Liên Hệ

Để hỏi về việc launch PixelRec:
- Email: support@pixelrec.app
- GitHub: https://github.com/HectorTa1989/PixelRec
