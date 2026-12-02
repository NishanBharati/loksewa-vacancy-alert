# Final QA, Security, and Free-Tier Audit Report

**Project:** Nepal Loksewa Vacancy Alert  
**Audit Date:** 2026-12-02  
**Auditor Role:** Senior QA Engineer, Security Auditor, and Deployment Specialist (Module 9)  
**Environment Audited:** Local Windows workspace (`c:\Users\ASUS\Desktop\vacancy alert`), Firebase Spark project `loksewa-vacancy-alert`, GitHub remote `https://github.com/NishanBharati/loksewa-vacancy-alert.git`

---

## 1. Executive Summary

The **Nepal Loksewa Vacancy Alert** application has all core modules implemented across its static Next.js frontend (`frontend/`), Python monitoring & intelligence engine (`crawler/` + `backend/`), Cloud Firestore rules/indexes (`firebase/`), and GitHub Actions automation (`.github/workflows/`).

During Module 9 QA, several gaps and bugs were discovered and fixed directly in the codebase (including Nepali notice classification misses, `isActive` preference deactivation logic, missing UI unsubscribe control, repeated uncached frontend Firestore reads, and a free-tier quota monitoring helper). Automated backend checks (`ruff` + `38/38 pytest`), frontend checks (`eslint` + `tsc --noEmit` + `26/26 vitest` + `17/17` static pages), and live `--dry-run` checks across all 8 official PSC portals passed.

However, **live production readiness still depends on specific untested/external items** detailed in Sections 2 and 4 (most notably live Chrome DevTools visual inspection, local Windows Tesseract OCR execution, GitHub repository secrets configuration, updated Firestore rules publishing, and pushing Module 9 updates to GitHub).

---

## 2. Completed Features vs. Incomplete / Pending Items

### Completed Features (Verified in Codebase & Automated Checks)
- **Public & User Frontend (`frontend/src/`)**: Bilingual (`EN` / `नेपाली`) responsive UI covering `/`, `/vacancies`, `/federal`, `/provincial`, `/local`, `/notices`, `/results`, `/vacancies/detail`, `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/profile`, and `/preferences`, with search, filters, pagination, and a **5-minute memory + `sessionStorage` cache** (`nlva_public_feed_cache_v1` in `frontend/src/lib/vacancies/useVacancyData.ts`) to cut Firestore read usage.
- **Preferences & Unsubscribe Flow**: `saveUserPreferences` and `unsubscribeUserAlerts` (`frontend/src/lib/firebase/firestore.ts`) plus UI **Pause / Unsubscribe from All Alerts** button (`frontend/src/app/preferences/page.tsx`) setting `isActive: false` and `telegramEnabled: false`.
- **Admin Dashboard (`frontend/src/app/admin/` & `backend/app/admin_service.py`)**: 10-metric overview, 10-column searchable/filterable Pending Review queue, Document Review modal, Approve/Reject/Reclassify/Duplicate/Reprocess actions, Manual Vacancy & Notice entry, Source Management, and `admin_reviews` audit trail.
- **Crawler & Intelligence Engine (`crawler/`, `backend/app/`)**: Modular crawlers for all 8 official PSC portals (`federal_psc`, `koshi_ppsc`, `madhesh_ppsc`, `bagmati_ppsc`, `gandaki_ppsc`, `lumbini_ppsc`, `karnali_ppsc`, `sudurpashchim_ppsc`), `robots.txt` & `Crawl-delay` handling, SHA-256 duplicate/modified detection (`backend/app/dedup/detector.py`), strict BS/AD calendar processing (`backend/app/classifier/date_processor.py`), 8-way notice classifier (`backend/app/classifier/notice_classifier.py`), and `VacancyIntelligenceReport`.
- **Notifications (`backend/app/notifier/telegram_notifier.py`)**: `TelegramNotifier` with HTTP 429 `Retry-After` backoff and zero token leakage, `run_deadline_reminders` (strictly skips expired vacancies with `days_left < 0`), `send_new_vacancy_notifications` (position/level/province preference-matched & duplicate-guarded), and `unsubscribe_subscriber`.
- **Free-Tier Quota Helper (`backend/app/db/quota_monitor.py`)**: `assess_free_tier_usage` projecting daily reads, writes, Hosting transfer, and GitHub Actions runtime with `>= 75%` warnings.

### Incomplete or External Pending Items
- **Module 7 (Dedicated Local Government Scrapers)**: Marked `Pending` in `DEVELOPMENT_STATUS.md`. Local-level jobs advertised through Federal/Provincial commissions are supported via metadata classification (`employing_government_level: "local"`), and manual admin entry supports local notices, but automated per-municipality scrapers are not built.
- **GitHub Actions Live Secrets & Rules Push**: `.github/workflows/` (`monitor-federal.yml`, `monitor-provincial.yml`, `process-notices.yml`, `deadline-reminders.yml`, `ci.yml`, `deploy-firebase.yml`) require `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PROJECT_ID`, `TELEGRAM_BOT_TOKEN`, and `NEXT_PUBLIC_FIREBASE_*` configured in GitHub Repository Settings, plus publishing the latest `firebase/firestore.rules` (which includes `source_check_requests`).
- **Module 9 Commits Not Yet Pushed**: All Module 9 edits were verified locally after the earlier initial GitHub push and still need to be committed and pushed to `main`.

---

## 3. Official Crawler Live Verification Matrix

Executed live in `--dry-run` mode on **2026-12-02** via `crawler/main.py`:
- **All 8 sources discovery check** (`--source all --dry-run --max-items 2 --no-download-pdfs`): completed in **14.42s**, returning `2` discovered/processed notices per portal (**16 notices total**).
- **Federal PDF extraction spot check** (`--source federal_psc --dry-run --max-items 3`): completed in **7.76s**, `found=3, processed=3`.
- **All 7 provincial PDF extraction spot checks** (`--source all --level provincial --dry-run --max-items 1`): completed in **16.85s**, `found=1, processed=1` per portal (**7/7 succeeded**).

| Source ID | Portal Level | Discovery (2 items) | PDF Download & PyMuPDF (Dry-Run) | Status |
| --- | --- | --- | --- | --- |
| `federal_psc` | Federal | `found=2, processed=2` | `found=3, processed=3` (`7.76s`) | **Operational (Dry-Run)** |
| `koshi_ppsc` | Provincial (Koshi) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `madhesh_ppsc` | Provincial (Madhesh) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `bagmati_ppsc` | Provincial (Bagmati) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `gandaki_ppsc` | Provincial (Gandaki) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `lumbini_ppsc` | Provincial (Lumbini) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `karnali_ppsc` | Provincial (Karnali) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |
| `sudurpashchim_ppsc` | Provincial (Sudurpashchim) | `found=2, processed=2` | `found=1, processed=1` | **Operational (Dry-Run)** |

*Notes:* GIWMS portals (`koshi_ppsc`, `madhesh_ppsc`, `bagmati_ppsc`, `karnali_ppsc`) enforce `Crawl-delay: 10` in `robots.txt`; `--live` Firestore ingestion and image-only scanned PDF OCR are noted below under untested live aspects.

---

## 4. Untested Aspects (Honest Scope Disclosure)

1. **Interactive Browser & Mobile Viewport Testing (Blocked Locally)**: Launching Chrome DevTools inspection on `http://127.0.0.1:4173` failed with `Could not find DevToolsActivePort for chrome at C:\Users\ASUS\AppData\Local\Google\Chrome\User Data\DevToolsActivePort (ENOENT)`. Consequently, **interactive DOM behavior (clicking filters, search input live filtering, modal keyboard accessibility, mobile drawer toggle, and `390px` horizontal overflow checks) has NOT been verified in a live browser**. Static export build (`17/17` pages) and HTTP `200` route delivery from `frontend/out` were verified programmatically.
2. **Local Windows Tesseract OCR Binary**: `tesseract` is not installed on this Windows host, so scanned-PDF OCR fallback was tested using a deterministic `ocr_runner` mock (`test_module5_intelligence.py` and `test_module9_qa.py`). Real `tesseract-ocr` + `tesseract-ocr-nep` execution is provisioned for Ubuntu runners inside `.github/workflows/process-notices.yml` and remains untested until GitHub Actions executes.
3. **Live End-to-End Telegram Delivery & Scheduled Workflows**: All Telegram dispatch, HTTP 429 retry, preference filtering, duplicate suppression, and unsubscribe logic passed using mocked HTTP transports and fake Firestore stores; live Telegram Bot API delivery with a production bot token and live scheduled `--live` Firestore crawler runs await GitHub Secrets configuration.

---

## 5. Known Bugs & Fixes Applied During Module 9 QA

1. **Nepali Recommendation & Vacancy Phrasing Miss (`backend/app/classifier/notice_classifier.py`)**:
   - *Bug discovered:* Module 9 matrix testing showed notices titled `"अन्तिम सिफारिस..."` or containing `"पद संख्या"` and `"दरखास्त दिने अन्तिम मिति"` (without `"सङ्ख्या"` or `"स्वीकृत"`) misclassified as `OTHER_NOTICE`.
   - *Fix applied:* Expanded `RECOMMENDATION` and `NEW_VACANCY` regex patterns to cover `अन्तिम/नियुक्तिका लागि सिफारिस`, `सिफारिस नामावली/सम्बन्धी`, `पद (सङ्ख्या|संख्या)`, and `(स्वीकृत )?दरखास्त दिने अन्तिम मिति`.
2. **`subscriptions.isActive` Flag Stale on Opt-Out (`frontend/src/lib/firebase/firestore.ts`, `frontend/src/app/preferences/page.tsx`)**:
   - *Bug discovered:* `saveUserPreferences` previously hardcoded `isActive: true` even when both `telegram_enabled` and `email_digest_enabled` were turned off, and `/preferences` lacked a one-click unsubscribe button.
   - *Fix applied:* Derived `isActive: prefs.telegram_enabled || prefs.email_digest_enabled`, added `unsubscribeUserAlerts`, and wired the **Pause / Unsubscribe from All Alerts** button on `/preferences`.
3. **Uncached Route-Level Firestore Reads (`frontend/src/lib/vacancies/useVacancyData.ts`)**:
   - *Issue discovered:* Navigating between `/`, `/vacancies`, `/federal`, `/provincial`, `/local`, `/notices`, and `/results` triggered fresh `fetchPublishedVacancies` + `fetchApprovedNotices` queries (`limit(100)` each) on every transition.
   - *Fix applied:* Added a 5-minute memory + `sessionStorage` cache (`CACHE_TTL_MS = 300000`) with `forceRefresh` override on `reload()`.
4. **Static Folder Collision Observation on Python Dev Server (`frontend/out/vacancies` vs `vacancies.html`)**:
   - When serving `frontend/out` locally with a basic `SimpleHTTPRequestHandler` clean-URL shim, requesting `/vacancies` hit the directory `vacancies/` (which holds `detail.html`) unless explicit `.html` preference over directories is checked. Firebase Hosting (`cleanUrls: true`, `trailingSlash: false`) serves `vacancies.html` (`24,948` bytes) properly, so keep `cleanUrls: true` in `firebase.json` when deploying.
5. **TypeScript Test Fixture Strictness (`frontend/tests/module9_qa.test.ts`)**:
   - *Issue caught by `tsc --noEmit`:* Mock user objects passed to `saveUserPreferences` and `unsubscribeUserAlerts` omitted `displayName` required by `AuthUserLike`. Fixed and verified `tsc --noEmit` exit code `0`.

---

## 6. Automated Verification Results (Observed After Final Code Edits)

- **Backend Linter (`ruff check`)**: `All checks passed!` (`crawler`, `backend/app`, `backend/tests`, `backend/scripts`).
- **Backend Test Suite (`pytest`)**: **38 passed, 0 failed** in `2.80s` across `crawler/tests` and `backend/tests` (`test_foundation.py`, `test_module3_firebase.py`, `test_module5_intelligence.py`, `test_module6_admin.py`, `test_module8_deployment.py`, `test_module9_qa.py`, `test_federal_psc.py`, `test_provincial_sources.py`, `test_extractors_and_pipeline.py`, `test_storage_and_failures.py`).
- **Frontend ESLint (`npm run lint`)**: `No ESLint warnings or errors`.
- **Frontend TypeScript (`npm run typecheck`)**: Passed with exit code `0`.
- **Frontend Unit Tests (`npm test` / Vitest)**: **6 files, 26 tests passed** (`config.test.ts`, `auth_flows.test.ts`, `filters.test.ts`, `firebase_module3.test.ts`, `admin_module6.test.ts`, `module9_qa.test.ts`).
- **Frontend Production Build (`npm run build`)**: Compiled cleanly (`17/17` static pages generated in `frontend/out/`). *(Static HTTP `200` check verified all 12 routes served from `frontend/out/`.)*

---

## 7. Security Audit Results

- **Firestore Security Rules (`firebase/firestore.rules`)**:
  - Covers all 9 collections (`users`, `vacancies`, `notices`, `sources`, `subscriptions`, `notifications`, `crawler_logs`, `admin_reviews`, `source_check_requests`).
  - Public read on `vacancies` requires `verificationStatus == 'approved' && publishedAt != null`; public read on `notices` requires `verificationStatus == 'approved'`.
  - Users cannot self-assign elevated roles (`role == 'user'` enforced on create; `role`, `uid`, `email`, `createdAt` immutable on user update).
  - `/admins/{uid}` is locked against client writes (`allow write: if false`).
  - Admin mutations require Firebase Auth custom claim (`admin == true` or `role == 'admin'`) or `/admins/{uid}` document.
- **Admin Role Provisioning**: UID `tw8KOZ0eW3cwQxbNLEN4UmqybwZ2` verified with `admin_claim: True` via server-side `backend/scripts/set_admin_role.py`.
- **Frontend Secret Scan**: Both `test_module9_qa.py` and `module9_qa.test.ts` scan every file in `frontend/src/` and confirm zero occurrences of `FIREBASE_SERVICE_ACCOUNT`, `TELEGRAM_BOT_TOKEN`, or `BEGIN PRIVATE KEY`.
- **Telegram Token & `.gitignore` Hygiene**: `TelegramNotifier` constructs API URLs in memory and omits the bot token from returned/logged error messages; `.gitignore` ignores `.env`, `.env.local`, `.env.*.local`, `.firebaserc`, `*firebase-adminsdk*.json`, `*serviceAccount*.json`, and `crawler/.cache/`.
- **Action Required**: Publish the updated `firebase/firestore.rules` (which includes `source_check_requests` rules) to Firebase Console or via `deploy-firebase.yml`.

---

## 8. Free-Tier Performance & Quota Audit

| Resource | Free-Tier Cap | Current Architecture Estimate & Safeguards |
| --- | --- | --- |
| **Cloud Firestore Reads** | 50,000 / day | `useVacancyData` caches public feed for 5 minutes (`sessionStorage` + memory), limiting normal browsing to ~2 queries per session (`fetchPublishedVacancies` + `fetchApprovedNotices`). Crawler skips unchanged PDFs via `documentHash`. |
| **Cloud Firestore Writes** | 20,000 / day | Crawlers only write on discovered/updated notices and run summaries; notifications write deterministic `notificationId` docs avoiding duplicates. |
| **Firebase Hosting Bandwidth** | 360 MB / day (~10 GB / mo) | Pure static export (`frontend/out`, ~240 KB average first-load payload). `assess_free_tier_usage` warns at `>= 270 MB/day` (~1,150+ unique cold-load visitors/day). |
| **GitHub Actions Minutes** | Unlimited (public repo) / 2,000 min/mo (private repo) | Scheduled federal (`*/30`) + provincial (`0 * * * *`) + processing + reminder workflows project **~4,020 minutes/month**. **CRITICAL:** Keep `NishanBharati/loksewa-vacancy-alert` **public** (or cut cron frequency by ~55% if ever switched to private). |
| **PDF Storage & Caching** | 1 GB Firestore + GH runner local disk | Original PDFs stay hosted on official `*.gov.np` portals; only metadata/extracted text/hashes live in Firestore (`< 1 MB` per document). |

---

## 9. Deployment Status & Recommended Next Steps

- **Current State**: Local Firebase Spark credentials (`.env.local`, `.firebaserc`, `backend/.env`, `backend/secrets/firebase-adminsdk.json`), admin account (`tw8KOZ0eW3cwQxbNLEN4UmqybwZ2`), and initial GitHub repo (`NishanBharati/loksewa-vacancy-alert`, public) are configured. Module 9 QA fixes are verified locally and ready to commit/push.
- **Immediate User Actions to Go Live**:
  1. **Commit & push** Module 9 fixes to `main` on GitHub.
  2. **Add GitHub Secrets** (`FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PROJECT_ID`, `TELEGRAM_BOT_TOKEN`) and **GitHub Variables** (`NEXT_PUBLIC_FIREBASE_*`) under Repository Settings -> Secrets and variables -> Actions.
  3. **Deploy updated `firebase/firestore.rules`** and run `Deploy Static Frontend to Firebase Hosting` (`.github/workflows/deploy-firebase.yml`) to publish `frontend/out`.
  4. **Run interactive browser QA**: Open Chrome with remote debugging enabled (`chrome://inspect/#remote-debugging`) or inspect the live Hosting URL on desktop and mobile (`390px`), verifying search, filters, preferences unsubscribe, and `/admin` review workflows.
  5. **Trigger manual workflow dispatches** (`monitor-federal`, `process-notices`, `deadline-reminders`) once secrets are saved and verify `tesseract-ocr-nep` + Telegram bot delivery in GitHub Actions logs.
- **Recommended Post-Launch Improvements**:
  - Implement Module 7 dedicated municipal/rural-municipality adapters and periodic broken-link checks.
  - Add an automated Playwright browser smoke suite inside `.github/workflows/ci.yml` so UI regressions on `/vacancies`, `/preferences`, and `/admin` are caught headless in CI without depending on local Chrome `DevToolsActivePort`.
