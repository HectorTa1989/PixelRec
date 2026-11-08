# PixelRec

> AI-powered screen recording SaaS — built on [Recordly](https://github.com/webadderallorg/Recordly) (AGPL 3.0).

[![License: Proprietary SaaS](https://img.shields.io/badge/SaaS-Proprietary-red)](./LICENSE)
[![Desktop: AGPL 3.0](https://img.shields.io/badge/desktop-AGPL%203.0-blue)](./desktop/LICENSE)
[![Built by HectorTa1989](https://img.shields.io/badge/GitHub-HectorTa1989-black)](https://github.com/HectorTa1989)
[![Payments: Polar.sh](https://img.shields.io/badge/payments-Polar.sh-8b5cf6)](https://polar.sh)

PixelRec combines Recordly's battle-tested recording engine with a cloud AI layer to turn raw screen captures into polished product demos, sales walkthroughs, and developer bug reports — exported to any platform ratio in one click.

---

## Products & Pricing

| Tier | Target | Price | Unlock |
|---|---|---|---|
| **Free** | Indie devs, bug reports | $0 | Local recording + console log capture, 5 exports/mo |
| **Creator** | Founders, marketers | $12–$29/mo | AI zoom, captions, script gen, social exports, brand kit |
| **Teams** | Product teams | $99/mo | Brand kit, landing page embed, team library, analytics |
| **Sales** | AEs, SDRs | $49–$199/user/mo | Personalized intro AI, CRM sync, viewer tracking, CTAs |
| **Enterprise** | Security-conscious orgs | Annual contract | SSO, audit log, PII blur, watermark, self-host option |

---

## Architecture Overview

```mermaid
graph TB
    subgraph Desktop["Desktop App — Electron (AGPL 3.0)"]
        REC[Screen Recorder<br/>MediaRecorder + WebCodecs]
        ED[Video Editor<br/>Recordly Core]
        AI_LOCAL[Local AI Panel<br/>Whisper captions]
        EXPORT[Social Export<br/>FFmpeg presets]
        CLOUD_IPC[Cloud Sync IPC]
    end

    subgraph Backend["PixelRec Backend — FastAPI (Python)"]
        API[REST API<br/>:8000]
        AUTH[Auth Service<br/>JWT + OAuth2]
        AI_SVC[AI Service<br/>Groq + FFmpeg]
        STORE[Storage Service<br/>S3 / R2 / Local]
        POLAR[Polar.sh Service<br/>Billing]
        SHARE[Share Service<br/>Embed tokens]
        WORKER[Background Workers<br/>AI processing queue]
    end

    subgraph Web["Web Dashboard — Next.js 14"]
        DASH[Dashboard<br/>Recordings library]
        VIEWER[Recording Viewer<br/>Analytics]
        BILLING[Billing<br/>Polar.sh checkout]
        EMBED[Share / Embed<br/>Public page]
    end

    subgraph External["External Services"]
        GROQ[Groq API<br/>llama-3.1-70b — free]
        GEMINI[Gemini Flash<br/>AI analysis — free]
        ELEVENLABS[ElevenLabs<br/>Voiceover — free tier]
        POLAR_SH[Polar.sh<br/>Payments]
        S3[Cloudflare R2<br/>or AWS S3]
        DB[(PostgreSQL<br/>Supabase)]
        REDIS[(Redis<br/>Job queue)]
    end

    REC --> ED
    ED --> AI_LOCAL
    ED --> EXPORT
    ED --> CLOUD_IPC
    CLOUD_IPC -->|HTTPS| API

    API --> AUTH
    API --> AI_SVC
    API --> STORE
    API --> POLAR
    API --> SHARE
    API --> WORKER

    WORKER -->|script gen| GROQ
    WORKER -->|click analysis| GEMINI
    WORKER -->|voiceover| ELEVENLABS
    STORE --> S3
    POLAR --> POLAR_SH
    API --> DB
    WORKER --> REDIS

    DASH --> API
    VIEWER --> API
    BILLING --> API
    EMBED --> API
```

---

## Request Flow — AI Demo Enhancement

```mermaid
sequenceDiagram
    participant D as Desktop App
    participant API as FastAPI Backend
    participant Q as Redis Queue
    participant AI as AI Worker
    participant G as Groq API
    participant S as Storage (R2)
    participant W as Web Dashboard

    D->>API: POST /recordings/upload (video, metadata)
    API->>S: store raw video → presigned URL
    API->>Q: enqueue ai_enhance job {recording_id}
    API-->>D: 202 Accepted {job_id}

    Q->>AI: dequeue job
    AI->>S: fetch video
    AI->>AI: extract frames via FFmpeg<br/>(1 fps for click detection)
    AI->>AI: detect motion hotspots<br/>(pixel diff algorithm)
    AI->>G: generate script from transcript + metadata
    G-->>AI: script + suggested captions
    AI->>S: store enhanced metadata JSON
    AI->>Q: job complete

    D->>API: GET /recordings/{id}/status
    API-->>D: {status: "ready", enhanced_url, script}

    W->>API: GET /recordings/{id}
    API-->>W: recording + AI enhancements
    W->>W: render share page with embed
```

---

## Data Model

```mermaid
erDiagram
    USERS {
        uuid id PK
        string email
        string name
        string plan "free|creator|teams|sales|enterprise"
        timestamp created_at
        string polar_customer_id
    }
    RECORDINGS {
        uuid id PK
        uuid user_id FK
        string title
        string status "uploading|processing|ready|failed"
        string raw_url
        string processed_url
        integer duration_ms
        string aspect_ratio
        jsonb ai_metadata
        string share_token
        boolean is_public
        timestamp created_at
    }
    AI_JOBS {
        uuid id PK
        uuid recording_id FK
        string job_type "enhance|script|voiceover|pii_blur"
        string status "queued|processing|done|failed"
        jsonb result
        timestamp created_at
    }
    SHARE_LINKS {
        uuid id PK
        uuid recording_id FK
        string token
        string cta_url
        string cta_text
        boolean viewer_tracking
        jsonb view_events
        timestamp expires_at
    }
    BRAND_KITS {
        uuid id PK
        uuid user_id FK
        string name
        string primary_color
        string secondary_color
        string logo_url
        string font_family
        jsonb templates
    }
    SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        string polar_subscription_id
        string plan
        string status
        timestamp current_period_end
    }

    USERS ||--o{ RECORDINGS : owns
    USERS ||--o{ BRAND_KITS : owns
    USERS ||--o{ SUBSCRIPTIONS : has
    RECORDINGS ||--o{ AI_JOBS : triggers
    RECORDINGS ||--o{ SHARE_LINKS : has
```

---

## Social Export Presets

```mermaid
graph LR
    VIDEO[Source Video] --> FFMPEG[FFmpeg Processor]
    FFMPEG --> PH["Product Hunt<br/>16:9 · 1920×1080<br/>max 5min"]
    FFMPEG --> X["X / Twitter<br/>16:9 · 1280×720<br/>max 2min20s"]
    FFMPEG --> LI["LinkedIn<br/>16:9 · 1920×1080<br/>max 10min"]
    FFMPEG --> TT["TikTok<br/>9:16 · 1080×1920<br/>max 10min"]
    FFMPEG --> YT["YouTube<br/>16:9 · 1920×1080<br/>max unlimited"]
    FFMPEG --> IG["Instagram<br/>1:1 · 1080×1080<br/>max 60s"]
```

---

## License Notes

| Layer | License | Reason |
|---|---|---|
| `desktop/` | **AGPL 3.0** (inherited from Recordly) | Fork of Recordly — must remain open source |
| `backend/` | **Proprietary** | Original SaaS services — not derived from Recordly |
| `web/` | **Proprietary** | Original Next.js dashboard |

AGPL means: if you **distribute** or **host** the modified desktop app, you must publish the source. The backend and web are separately authored and remain proprietary.

---

## Project Structure

```
PixelRec/
│
├── README.md
├── docker-compose.yml                    ← orchestrates backend + web + redis + postgres
│
├── desktop/                              ← Electron app (AGPL 3.0, fork of Recordly)
│   ├── [all Recordly source files — unchanged]
│   │
│   ├── electron/ipc/register/
│   │   ├── cloudSync.ts                  ← NEW: upload recording → backend
│   │   ├── aiEnhance.ts                  ← NEW: trigger AI job, poll status
│   │   └── piiBlur.ts                    ← NEW: local FFmpeg PII blur before upload
│   │
│   ├── src/
│   │   ├── components/video-editor/
│   │   │   └── panels/
│   │   │       ├── AIPanel.tsx           ← NEW: script gen, voiceover, click detection UI
│   │   │       ├── BrandKitPanel.tsx     ← NEW: brand colors, fonts, logo picker
│   │   │       ├── CloudPanel.tsx        ← NEW: upload progress, share link copy
│   │   │       └── SocialExportPanel.tsx ← NEW: social platform presets with live preview
│   │   │
│   │   └── lib/
│   │       ├── exportPresets.ts          ← NEW: aspect ratios + FFmpeg params per platform
│   │       ├── brandKit.ts               ← NEW: read/write brand settings
│   │       └── cloudSync.ts              ← NEW: fetch/push recordings to backend API
│   │
│   └── .env.example                      ← NEW: PIXELREC_API_URL, PIXELREC_API_KEY
│
├── backend/                              ← FastAPI (Python 3.12, Proprietary)
│   ├── main.py                           ← app factory, CORS, lifespan
│   ├── requirements.txt
│   ├── .env.example
│   │
│   ├── api/
│   │   ├── auth.py                       ← POST /auth/register, /auth/login, /auth/refresh
│   │   ├── recordings.py                 ← CRUD + upload presigned URL + status polling
│   │   ├── ai.py                         ← POST /ai/enhance, /ai/script, /ai/voiceover
│   │   ├── billing.py                    ← Polar.sh checkout, portal, subscription status
│   │   ├── share.py                      ← create/get/track share links
│   │   └── analytics.py                  ← viewer events, play count, CTA clicks
│   │
│   ├── services/
│   │   ├── ai_service.py                 ← click detection (FFmpeg frames + diff), Groq script gen
│   │   ├── storage_service.py            ← R2/S3 presigned URLs, upload, delete
│   │   ├── polar_service.py              ← Polar.sh API wrapper
│   │   └── watermark_service.py          ← FFmpeg watermark/logo overlay
│   │
│   ├── db/
│   │   ├── models.py                     ← SQLAlchemy ORM models
│   │   └── database.py                   ← async engine, session factory
│   │
│   └── workers/
│       ├── ai_worker.py                  ← Redis queue consumer for AI jobs
│       └── storage_worker.py             ← async upload/cleanup worker
│
└── web/                                  ← Next.js 14 dashboard (Proprietary)
    ├── package.json
    ├── next.config.ts
    ├── tailwind.config.ts
    ├── .env.example
    │
    ├── app/
    │   ├── layout.tsx                    ← root layout, fonts
    │   ├── (auth)/
    │   │   └── login/page.tsx            ← email/password + Google OAuth
    │   ├── (dashboard)/
    │   │   ├── layout.tsx                ← sidebar, user menu
    │   │   ├── page.tsx                  ← recordings dashboard
    │   │   ├── recordings/
    │   │   │   ├── page.tsx              ← recordings list with search
    │   │   │   └── [id]/page.tsx         ← recording detail + AI results + share
    │   │   └── billing/page.tsx          ← plan management via Polar.sh
    │   ├── share/[token]/page.tsx        ← public share page with embed + CTA
    │   └── api/webhooks/
    │       └── polar/route.ts            ← Polar.sh webhook handler
    │
    ├── components/
    │   ├── RecordingCard.tsx
    │   ├── SharePlayer.tsx               ← embedded video player with CTA overlay
    │   ├── AIResultsPanel.tsx            ← script, captions, click map display
    │   └── ui/                           ← shadcn components
    │
    └── lib/
        ├── api.ts                        ← typed API client (fetch wrapper)
        └── polar.ts                      ← Polar.sh checkout helpers
```

---

## Quick Start

### Prerequisites
- Node.js 20+ (desktop + web)
- Python 3.12+ (backend)
- Docker + Docker Compose (optional, recommended for full stack)
- FFmpeg (bundled in desktop via Recordly, required in backend PATH)

### 1. Desktop (local dev)
```bash
cd desktop
cp .env.example .env            # set PIXELREC_API_URL=http://localhost:8000
npm install
npm run dev
```

### 2. Backend
```bash
cd backend
python -m venv .venv
# source .venv/bin/activate # Linux/Mac
.venv\Scripts\activate # Windows
pip install -r requirements.txt
cp .env.example .env            # fill DATABASE_URL, GROQ_API_KEY, POLAR_*, R2_*
alembic upgrade head
uvicorn main:app --reload --port 8000

# In a second terminal (AI worker):
python -m workers.ai_worker
```

### 3. Web Dashboard
```bash
cd web
cp .env.example .env.local      # set NEXT_PUBLIC_API_URL, POLAR_ACCESS_TOKEN, etc.
npm install
npm run dev                      # http://localhost:3000
```

### Full Stack (Docker)
```bash
docker-compose up -d
```

## Build Commands

The commands below are the canonical local build and verification commands. Run them from the repository root unless a `cd` command is shown.

### Android APK / AAB

```powershell
cd android
./gradlew.bat clean
./gradlew.bat :app:assembleDebug       # Debug APK
./gradlew.bat :app:installDebug        # Install on a connected device/emulator
./gradlew.bat :app:lintDebug           # Android lint
./gradlew.bat :app:testDebugUnitTest   # JVM unit tests
./gradlew.bat :app:assembleRelease     # Release APK (configure signing for distribution)
./gradlew.bat :app:bundleRelease       # Release AAB for Google Play
```

Generated files:

- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`
- Release APK: `android/app/build/outputs/apk/release/app-release.apk`
- Release AAB: `android/app/build/outputs/bundle/release/app-release.aab`

On macOS/Linux, use `./gradlew` instead of `./gradlew.bat`.

### iOS archive / IPA

The App Store upload workflow requires Xcode 26 or later and App Store Connect API-key secrets. For a local project generation and build:

```bash
cd ios
xcodegen generate --spec project.yml
xcodebuild -resolvePackageDependencies -project PixelRec.xcodeproj -scheme PixelRec
xcodebuild build \
  -project PixelRec.xcodeproj \
  -scheme PixelRec \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  CODE_SIGNING_ALLOWED=NO
```

To archive/export a signed IPA locally, use an authenticated Apple team and an export-options plist:

```bash
xcodebuild archive \
  -project PixelRec.xcodeproj \
  -scheme PixelRec \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$RUNNER_TEMP/PixelRec.xcarchive"

xcodebuild -exportArchive \
  -archivePath "$RUNNER_TEMP/PixelRec.xcarchive" \
  -exportPath "$RUNNER_TEMP/PixelRec-export" \
  -exportOptionsPlist ExportOptions.plist
```

The authenticated CI archive, export, artifact upload, and App Store Connect upload are run with:

```bash
gh workflow run ios-release.yml --ref codex/ios-release-scaffold
gh run list --workflow ios-release.yml --limit 5
gh run watch <RUN_ID>
```

### macOS / Windows / Linux desktop

```bash
cd desktop
npm install
npm run dev
npm run lint
npm test
npm run build        # Current platform
npm run build:mac
npm run build:win
npm run build:linux
```

### Web dashboard

```bash
cd web
npm install
npm run dev
npm run build
npm start
```

### Backend and full stack

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate         # Windows
pip install -r requirements.txt
alembic upgrade head
uvicorn main:app --reload --port 8000
```

In a second backend terminal, run the AI worker:

```bash
cd backend
python -m workers.ai_worker
```

Or start the complete local stack with Docker:

```bash
docker-compose up -d
docker-compose logs -f
docker-compose down
```

---

## Environment Variables

### Backend `.env`
```env
DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/pixelrec
REDIS_URL=redis://localhost:6379
SECRET_KEY=change-me-in-production
GROQ_API_KEY=gsk_...             # https://console.groq.com — free tier
GEMINI_API_KEY=AIza...           # https://aistudio.google.com — free tier
ELEVENLABS_API_KEY=...           # https://elevenlabs.io — free 10k chars/mo
POLAR_ACCESS_TOKEN=...           # https://polar.sh/dashboard/settings
POLAR_WEBHOOK_SECRET=...
POLAR_CREATOR_PRODUCT_ID=...
POLAR_TEAMS_PRODUCT_ID=...
POLAR_SALES_PRODUCT_ID=...
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=pixelrec-recordings
STORAGE_BACKEND=r2               # r2 | s3 | local
LOCAL_STORAGE_PATH=./uploads
```

### Web `.env.local`
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_APP_URL=http://localhost:3000
POLAR_ACCESS_TOKEN=...
POLAR_WEBHOOK_SECRET=...
NEXTAUTH_SECRET=change-me
NEXTAUTH_URL=http://localhost:3000
```

### Desktop `.env`
```env
PIXELREC_API_URL=http://localhost:8000
PIXELREC_API_KEY=desktop-api-key
```

---

## AI Services (Free Tier Reality)

| Feature | Service | Free Limit | Fallback |
|---|---|---|---|
| Script generation | Groq (llama-3.1-70b) | 14,400 req/day | Gemini Flash |
| Click detection | Local FFmpeg + pixel diff | Unlimited | — |
| Captions | Whisper.cpp (bundled in desktop) | Unlimited | — |
| Voiceover | ElevenLabs | 10k chars/mo free | Coqui TTS (local) |
| AI analysis | Gemini 2.0 Flash | 1,500 req/day | Groq |

---

## Roadmap

- [ ] Chrome Extension for browser-only recording (no Electron)
- [ ] CRM integrations (HubSpot, Salesforce) via webhooks
- [ ] SSO/SAML for enterprise
- [ ] Audit log export (CSV)
- [ ] Self-hosted Docker image
- [ ] VS Code extension for bug report recording
