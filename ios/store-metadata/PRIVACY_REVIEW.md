# App Store Connect — App Privacy Questionnaire Guide

Use this exact reference when answering the **App Privacy** questionnaire in App Store Connect.

---

### Step 1: Data Collection Confirmation
- **Question**: "Do you or your third-party partners collect data from this app?"
- **Answer**: **Yes**

---

### Step 2: Tracking Declaration
- **Question**: "Do you or your third-party partners use data collected from this app to track users across apps or websites owned by other companies?"
- **Answer**: **No** (The app sets `NSPrivacyTracking: false` in its Privacy Manifest and does not use IDFA / ad attribution frameworks).

---

### Step 3: Data Types Collected

Configure each of the 4 data types as follows:

#### 1. Contact Info → Email Address
- **Collected?**: Yes (when user signs in or registers)
- **Purposes**:
  - [x] **App Functionality** (account authentication, session management, sending magic links)
- **Linked to the user's identity?**: **Yes**
- **Used for tracking?**: **No**

#### 2. Identifiers → User ID
- **Collected?**: Yes (internal backend ID / Qonversion anonymous user ID)
- **Purposes**:
  - [x] **App Functionality** (associating recordings and active subscriptions with the user)
- **Linked to the user's identity?**: **Yes**
- **Used for tracking?**: **No**

#### 3. User Content → Photos or Videos & Audio Data
- **Collected?**: Yes (when the user records or uploads videos for AI processing and cloud sync)
- **Purposes**:
  - [x] **App Functionality** (video capture, speech-to-text transcriptions, AI script generation, cloud backup)
- **Linked to the user's identity?**:
  - **Yes** (when signed in to save to account)
  - *Note: Guest recordings remain entirely local on-device.*
- **Used for tracking?**: **No**

#### 4. Purchases → Purchase History
- **Collected?**: Yes (in-app subscription status handled via StoreKit and Qonversion)
- **Purposes**:
  - [x] **App Functionality** (unlocking Creator/Teams/Sales tier features and AI usage limits)
- **Linked to the user's identity?**: **Yes**
- **Used for tracking?**: **No**

---

### Step 4: Privacy Manifest (`PrivacyInfo.xcprivacy`)

PixRec already bundles valid privacy manifests in both the main app target (`PixelRec/Resources/PrivacyInfo.xcprivacy`) and the Broadcast Extension target (`PixelRecBroadcast/PrivacyInfo.xcprivacy`):

- **Tracking**: `NSPrivacyTracking = false`
- **Collected Types**: Empty array (declared server-side and in App Store Connect)
- **Required Reason APIs**:
  - `NSPrivacyAccessedAPICategoryDiskSpace`: Reason code `CA92.1` (verifying sufficient storage space before writing video files to disk).
