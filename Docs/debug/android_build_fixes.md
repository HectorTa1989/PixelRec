# Android APK Build Fixes

This document outlines the debugging steps and fixes applied to get the Android app to compile successfully (`.\gradlew assembleDebug`).

## 1. Missing Gradle Wrapper
*   **Error:** Execution failed because `.\gradlew` was not found. The project lacked the `gradle/wrapper/` folder and the executable scripts.
*   **Fix:** Copied the standard `gradlew`, `gradlew.bat`, and `gradle/wrapper/` contents from the sibling `Doseki` project to initialize the Gradle build environment.

## 2. ML Kit Selfie Segmentation Dependency
*   **Error:** `Could not find com.google.mlkit:segmentation-selfie:16.0.0.`
*   **Fix:** Google's ML Kit Selfie Segmentation library has not released a stable `16.0.0`. The correct latest version coordinate is `16.0.0-beta6`. Updated `mlkit-segmentation` in `android/gradle/libs.versions.toml`.

## 3. AndroidManifest XML Namespace Error
*   **Error:** `Error parsing AndroidManifest.xml`. The manifest was failing to merge.
*   **Fix:** The `<uses-permission ... tools:ignore="ProtectedPermissions" />` tag was using the `tools` namespace, but `xmlns:tools` was not declared in the root `<manifest>` element (it was mistakenly nested deeper inside the `<application>` tag). Moved `xmlns:tools="http://schemas.android.com/tools"` to the root tag.

## 4. Kotlin Nested Comment Bug in KDoc
*   **Error:** `PixelRecApi.kt:111:1 Unclosed comment`. This resulted in `PixelRecApi` failing to compile, causing cascading `error.NonExistentClass` failures across all Hilt injection classes.
*   **Fix:** Kotlin supports nested block comments (`/* /* */ */`). A KDoc line read: `* All endpoints require Bearer JWT auth except /auth/* and /share/{token}.` The compiler saw `/auth/*` and parsed `/*` as the start of a nested comment block, which was never closed. Changed the text to `/auth/ endpoints` to prevent the compiler from entering a nested comment context.

## 5. Missing Android Resources
*   **Error:** AAPT resource linking failed because `mipmap/ic_launcher`, `string/app_name`, and `style/Theme.PixelRec` were missing from the scaffold.
*   **Fix:** Scaffolded standard Android mipmaps, copied the baseline XML resource structure from `Doseki`, and renamed the strings and theme to `PixelRec`.

## 6. Service Notification Icons
*   **Error:** Overload resolution ambiguity and unresolved references for `ic_record` and `ic_stop` in `ScreenRecorderService.kt`.
*   **Fix:** The notification builder referenced drawables that didn't exist. Created basic vector XML files (`ic_record.xml` and `ic_stop.xml`) in `res/drawable/`.

## 7. Compose API Mismatches
*   **Error:** `No parameter with name 'containerColor' found` inside `DropdownMenu` (in `HomeScreen.kt`), causing trailing lambda `@Composable` context resolution failures.
*   **Fix:** Material 3's `DropdownMenu` does not expose `containerColor` directly on the function signature. Changed to use `modifier = Modifier.background(...)`.
*   **Error:** `Unresolved reference 'rememberInfiniteTransition'` in `RecordScreen.kt`.
*   **Fix:** Added the missing `import androidx.compose.animation.core.rememberInfiniteTransition`.

## 8. Font Resource Fallbacks
*   **Error:** Unresolved references for `R.font.inter_regular`, etc., in `Type.kt`.
*   **Fix:** The `.ttf` files for the Inter font family were not bundled into the `res/font/` directory. Rather than failing the build, `Type.kt` was modified to fall back to the system's default sans-serif font (`FontFamily.Default`).
