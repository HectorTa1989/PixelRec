# Android Record Crash Fix

## Issue
When tapping the "Record" button on Android (specifically Android 14+), the app crashed with a `SecurityException`.

## Root Cause
There were two interrelated permission issues:

1.  **Missing Manifest Permissions:** Starting with Android 14 (API 34), foreground services with types like `mediaProjection`, `microphone`, or `camera` explicitly require corresponding foreground service permissions to be declared in `AndroidManifest.xml`.
2.  **Missing Runtime Permission Checks:** Even if permissions are declared in the manifest, Android considers microphone (`RECORD_AUDIO`) and camera (`CAMERA`) to be dangerous permissions. The app was attempting to set up the `MediaRecorder` and configure the microphone as the audio source *without* requesting the runtime `RECORD_AUDIO` permission from the user. This immediately resulted in a `RuntimeException: setAudioSource failed`, bringing down the application.

## Resolution
1.  **Manifest Update:** Added `<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />` and related permissions to `AndroidManifest.xml`.
2.  **Foreground Service Fix:** Delayed the call to `startForeground` until the user has actively granted the `MediaProjection` token (i.e., inside `startRecording` instead of `onStartCommand`).
3.  **Runtime Permissions Handler:** Implemented an `ActivityResultLauncher` in `RecordScreen.kt` using `ActivityResultContracts.RequestMultiplePermissions()`. When the user taps Record, the app now dynamically checks if they have enabled microphone/camera settings and whether the OS-level permissions are granted. If not, it requests them before launching the screen capture intent.

*Note: Since install-time permissions (like FOREGROUND_SERVICE_MEDIA_PROJECTION) don't apply retroactively via ADB debug updates, resolving the initial `SecurityException` required completely uninstalling the app (`adb uninstall com.pixelrec`) and reinstalling (`./gradlew installDebug`).*
