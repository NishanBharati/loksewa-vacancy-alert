# System Architecture — Nepal Loksewa Vacancy Alert

## 1. Requirements Analysis

### Target Positions (Initial Scope)
1. **Computer Operator** (`कम्प्युटर अपरेटर`)
2. **Assistant Computer Operator** (`सहायक कम्प्युटर अपरेटर`)

### Administrative Coverage
- **Federal Government (`संघीय`)**: Federal Public Service Commission (`psc.gov.np`) and federal bodies.
- **Provincial Government (`प्रदेश`)**: All 7 Provincial Public Service Commissions (Koshi, Madhesh, Bagmati, Gandaki, Lumbini, Karnali, Sudurpashchim).
- **Local Government (`स्थानीय तह`)**: Municipalities (`नगरपालिका`) and Rural Municipalities (`गाउँपालिका`) publishing contract/local notices.

### Bilingual & Dual-Calendar Support
- **Languages**: Nepali (`title_np`, `organization_np`) and English (`title_en`, `organization_en`).
- **Dates**: Bikram Sambat (`YYYY-MM-DD`, e.g., `2083-08-16`) paired with Gregorian AD (`YYYY-MM-DD`, e.g., `2026-12-02`) for reliable sorting, deadline countdowns, and display.

---

## 2. High-Level Architecture (Components A–J)

```mermaid
flowchart LR
    subgraph Sources["Official Gov Portals"]
        FED["Federal PSC"]
        PROV["7 Provincial PSCs"]
        LOCAL["Municipalities / Rural Mun."]
    end

    subgraph GHA["J. GitHub Actions (Cron / Manual)"]
        E["E. Python Monitoring Engine"]
        F["F. PDF Extraction Engine (PyMuPDF + Tesseract)"]
        G["G. Vacancy Classification Engine"]
        H["H. Duplicate Detection Engine"]
        I["I. Telegram Notification Engine"]
    end

    subgraph Firebase["Firebase Spark Plan (Free Tier)"]
        C["C. Cloud Firestore"]
        D["D. Firebase Auth & Rules"]
        HOST["Firebase Hosting (Static Export)"]
    end

    subgraph Web["Next.js Static App"]
        A["A. Public Frontend"]
        B["B. Admin Dashboard"]
    end

    TG["Telegram Channel / Subscribers"]

    Sources -->|HTTP/HTML/PDF| E
    E --> F --> G --> H
    H -->|Firebase Admin SDK| C
    H --> I -->|Bot API| TG
    C <-->|Client SDK + Rules| A
    C <-->|Client SDK + Admin Auth| B
    D <--> B
    HOST --> A
    HOST --> B
```

### Component Breakdown

| ID | Component | Technology | Responsibility |
| --- | --- | --- | --- |
| **A** | Public Frontend | Next.js (Static Export), TypeScript, Tailwind CSS | Displays `verified` vacancies, filters by level/province/position, shows BS & AD deadlines, links to official notice & PDF URLs. |
| **B** | Admin Dashboard | Next.js, Firebase Auth Client SDK | Authenticated moderation queue (`pending_review` -> `verified`/`rejected`), manual correction of OCR fields, source health monitoring. |
| **C** | Firebase Database | Cloud Firestore (Spark free tier) | Stores `vacancies`, `sources`, `crawl_runs`, and `admins` collections with composite indexes. |
| **D** | Auth & Authorization | Firebase Authentication + Firestore Rules | Email/Password or Google sign-in for admins; rules enforce public read only on `verified` notices and admin-only writes. |
| **E** | Python Monitoring Engine | Python 3.11+, `requests`, `beautifulsoup4` | Independent crawler adapters per portal (`federal`, `provincial`, `local`) with retries, timeouts, and polite headers. |
| **F** | PDF Extraction Engine | PyMuPDF (`fitz`), Tesseract OCR (`nep+eng`), Pillow | Extracts embedded Unicode/text from PDFs first; falls back to high-DPI page rasterization + Tesseract OCR for scanned Nepali notices. |
| **G** | Classification Engine | Python regex/keyword & rule engine | Detects target roles (`Computer Operator`, `Assistant Computer Operator`), extracts ad numbers, seats, service/group, and converts BS/AD dates. |
| **H** | Duplicate Detection Engine | SHA-256 content hash + fuzzy matcher | Prevents duplicate Firestore writes and repeat alerts across re-crawls, mirror portals, or revised notices. |
| **I** | Notification Engine | Telegram Bot API (`HTTPS`) | Sends formatted bilingual alerts (with deadlines & official PDF links) to the Telegram channel. |
| **J** | Automation | GitHub Actions | Runs the Python pipeline on a cron schedule and deploys the static Next.js build (`frontend/out/`) to Firebase Hosting. |

---

## 3. Frontend, Firebase & Python Crawler Interaction

1. **Decoupled Execution**: The Next.js frontend and Python crawler never call each other directly. **Cloud Firestore** is the shared contract.
2. **Backend -> Firestore (Write Path)**:
   - GitHub Actions runs `backend/app/main.py` using `FIREBASE_SERVICE_ACCOUNT_JSON` stored in GitHub Encrypted Secrets.
   - `firebase-admin` authenticates server-side and bypasses client Security Rules, writing parsed records to `vacancies` with `verification_status: "pending_review"` (or configurable auto-verified rules for trusted structured feeds) and logging execution metrics to `crawl_runs`.
3. **Frontend -> Firestore (Public Read Path)**:
   - The Next.js app is compiled with `output: 'export'` into static assets in `frontend/out/` and served by Firebase Hosting (Spark plan).
   - Browser visitors read `vacancies` directly via the Firebase Web SDK (`NEXT_PUBLIC_*`). Firestore Security Rules allow public `read` **only** where `verification_status == 'verified'`.
4. **Admin -> Auth & Firestore (Moderation Path)**:
   - Admins sign in via Firebase Authentication (`Component D`).
   - Firestore Security Rules check `request.auth.token.admin == true` or `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`, unlocking read access to `pending_review`/`rejected` records and write access for approval/editing.

> **Static Export Routing Note**: Because Firebase Hosting Spark plan does not run Node.js SSR servers, dynamic detail pages must use query parameters (e.g., `/vacancy?id=<docId>`) rather than un-enumerated `[id]` SSR routes.

---

## 4. External Services & Free-Tier Compatibility Audit

| Service | Plan / Tier | Free-Tier Limits | Billing Required? | Notes |
| --- | --- | --- | --- | --- |
| **Firebase Hosting** | Spark (Free) | 10 GB storage, 360 MB/day transfer (~10 GB/mo) | **No** | Must serve static files (`frontend/out/`). Do **not** use Firebase Web Frameworks SSR / App Hosting (requires Blaze). |
| **Cloud Firestore** | Spark (Free) | 1 GiB storage, 50K reads/day, 20K writes/day, 20K deletes/day | **No** | Sufficient for thousands of notices and high daily reads when using client-side pagination & caching. |
| **Firebase Authentication** | Spark (Free) | 50,000 Monthly Active Users (Email/Password, Google) | **No** | Avoid Phone/SMS auth (strict low limits / billing). Use Email/Password or Google Sign-In for Admin accounts. |
| **GitHub Actions** | Free Tier | Unlimited minutes (public repo) / 2,000 mins/month (private repo) | **No** | A 2-minute crawl every 3 hours = ~480 mins/month, safely inside the 2,000-minute private limit. |
| **Telegram Bot API** | Free | ~30 msgs/sec global, 20 msgs/min per group/channel | **No** | Zero cost; requires bot token from `@BotFather`. |
| **Tesseract OCR + PyMuPDF** | Open Source | Unlimited local / CI execution (`nep` + `eng` packs) | **No** | Installed via `apt-get install tesseract-ocr tesseract-ocr-nep` in GitHub Actions. |

### Explicitly Avoided Services (Require Billing / Blaze)
- **Cloud Functions / Cloud Run / Firebase App Hosting**: Require Blaze plan. Replaced by GitHub Actions (backend compute) + Next.js static export (frontend).
- **Firebase Cloud Storage**: Default buckets on new Firebase projects often require Blaze. Replaced by storing official government `original_notice_url` and `original_pdf_url` links directly in Firestore.
- **Paid AI / Gemini / OCR / Email APIs**: Avoided entirely; replaced by PyMuPDF + Tesseract OCR + deterministic Python rule/regex extraction + Telegram Bot API.

---

## 5. Development Roadmap

- **Module 1 (Completed)**: Project analysis, architecture, folder structure, free-tier verification, Firebase rules baseline, Next.js static shell, Python package skeleton, `.env.example`, `README.md`, `DEVELOPMENT_STATUS.md`.
- **Module 2**: Source registry & Federal PSC (`psc.gov.np`) crawler + HTML parser + Firestore Admin writer (`dry-run` and live modes) + automated unit/mock tests.
- **Module 3**: PDF Extraction Engine (`PyMuPDF` + `Tesseract OCR nep+eng`) + Bikram Sambat/Gregorian date parser + Vacancy Classification Engine (Computer Operator / Assistant Computer Operator).
- **Module 4**: Duplicate Detection Engine (URL + advertisement number + content hash + fuzzy title check) + Telegram Bot notification formatter and dispatcher.
- **Module 5**: Provincial PSCs (all 7 provinces) & Local Government adapter framework + fault-tolerant crawl run logging.
- **Module 6**: Public Frontend UI (searchable/filterable bilingual vacancy board, BS/AD deadline badges, notice detail view via query routing, responsive design).
- **Module 7**: Admin Dashboard (Firebase Auth login, verification queue, inline edit & approve/reject workflow, source health status).
- **Module 8**: GitHub Actions CI/CD workflows (`ci.yml`, `monitor.yml`, `deploy-frontend.yml`), end-to-end verification, and production launch checklist.
