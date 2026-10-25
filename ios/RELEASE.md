# iOS release runbook

This repository now declares the iOS application and its ReplayKit Broadcast Upload Extension in `project.yml`. The generated `PixelRec.xcodeproj` is intentionally not committed: XcodeGen recreates it from source on every supported Mac and in CI.

## Before a first App Store upload

1. In the Apple Developer portal, create `com.pixelrec.app` and `com.pixelrec.app.PixelRecBroadcast` and enable **App Groups** for both. Add `group.com.pixelrec.shared` to each identifier.
2. In Xcode, select the Apple Developer team for both targets. Confirm the automatically managed profiles include the App Group entitlement.
3. Configure the Qonversion project and App Store subscription products. The IDs in `Services/QonversionService.swift` must exist in both systems before review.
4. Verify production API, privacy policy, support URL, account deletion flow, and reviewer login. The product cannot be truthfully submitted until these are live.
5. Replace the placeholder App Store screenshots with captures of the shipping app. Do not use generated or mock screenshots on the store listing.
6. Review the privacy manifests after every SDK change. The app declares standard user-defaults access; its Broadcast Extension declares App Group user-defaults access. Any tracking or collection performed by Qonversion or another SDK must be reflected in App Store Connect.

## Automated build and upload

The `Upload iOS build to App Store Connect` GitHub Actions workflow archives with Xcode 26, uses Apple cloud signing, and uploads the exported archive directly to App Store Connect. Configure these repository secrets before running it:

- `APP_STORE_CONNECT_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`
- `APP_STORE_CONNECT_PRIVATE_KEY` (the complete contents of the downloaded `.p8` team key)
- `APPLE_TEAM_ID`

Use a **team** App Store Connect API key with access to Certificates, Identifiers & Profiles. Individual API keys cannot use provisioning endpoints. Keep the private key only in GitHub Actions Secrets; never commit it.

The main app identifier, extension identifier, and shared App Group must exist in the Apple Developer account before the first archive:

- `com.pixelrec.app`
- `com.pixelrec.app.PixelRecBroadcast`
- `group.com.pixelrec.shared`

## Manual build and upload on macOS

```sh
brew install xcodegen
cd ios
xcodegen generate --spec project.yml
open PixelRec.xcodeproj
```

In Xcode 26 or later, select **PixelRec**, set the production team for both targets, choose **Any iOS Device (arm64)**, then choose **Product → Archive**. Validate and upload the archive through Organizer. App Store Connect processes the uploaded build before it can be selected for review.

## App Store Connect data to complete

Use [`store-metadata/en-US/`](store-metadata/en-US/) for the store copy and [`store-metadata/PRIVACY_REVIEW.md`](store-metadata/PRIVACY_REVIEW.md) to complete the privacy questionnaire accurately. Supply App Review with a test account or a review mode that exposes the recording workflow without payment.

The final **Submit for Review** click is deliberately manual. It makes a formal external submission using the Account Holder's Apple agreement.
