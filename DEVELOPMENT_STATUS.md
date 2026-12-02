# Development Status — Nepal Loksewa Vacancy Alert

Last Updated: 2026-12-02

## Module Tracker

| Module | Scope | Status | Notes |
| --- | --- | --- | --- |
| **Module 1** | Project Foundation & Architecture | **Completed** | Requirements, architecture, free-tier audit, folder structure, Firebase rules baseline, Next.js static shell, Python package skeleton, `.env.example`, `README.md`, smoke tests. |
| **Module 2** | Complete Frontend Development | **Completed** | Public pages (`/`, `/vacancies`, `/federal`, `/provincial`, `/local`, `/notices`, `/results`, `/vacancies/detail`), auth/account pages (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/profile`, `/preferences`), protected Admin Dashboard (`/admin`), bilingual EN/नेपाली UI, reusable components, explicitly labeled sample data, static export (`17/17` pages), ESLint, TypeScript, and Vitest checks passing. |
| **Module 3** | Firebase Database and Authentication | **Completed** | Spark-plan Firebase Auth + Cloud Firestore schemas for all 8 collections (`users`, `vacancies`, `notices`, `sources`, `subscriptions`, `notifications`, `crawler_logs`, `admin_reviews`), strict `firestore.rules` & composite `firestore.indexes.json`, auth registration/login/logout/password reset, protected `/profile` and `/preferences` Firestore sync, live `/admin` moderation + `admin_reviews` audit trail, server-side Admin SDK role provisioning (`backend/scripts/set_admin_role.py`), and passing Vitest (`17/17`) + Pytest (`7/7`) + Ruff + Next.js static export (`17/17`). |
| **Module 4** | Official Loksewa Website Monitoring Engine | **Completed** | Modular `crawler/` package (`config/`, `sources/`, `extractors/`, `processors/`, `storage/`, `notifications/`, `tests/`, `main.py`, `requirements.txt`), verified notice/category endpoints for all 8 official portals (`federal_psc`, `koshi_ppsc`, `madhesh_ppsc`, `bagmati_ppsc`, `gandaki_ppsc`, `lumbini_ppsc`, `karnali_ppsc`, `sudurpashchim_ppsc`), `robots.txt` + `Crawl-delay` enforcement, BS/AD date & ad-number extraction, PyMuPDF + SHA-256 unchanged/modified PDF detection, 5-stage pipeline (`DISCOVERED -> DOWNLOADED -> EXTRACTED -> CLASSIFIED -> PENDING REVIEW`), Firestore `notices`/`sources`/`crawler_logs` integration, failure preservation of `lastSuccessfulAt`, and passing `crawler/tests` (`13/13`) + `ruff` + live dry-run checks. |
| **Module 5** | PDF Extraction & Vacancy Intelligence Engine | **Completed** | Hybrid PyMuPDF + Tesseract OCR (`nep+eng` with graceful fallback when OCR unavailable & quality scoring), Unicode-normalized position matcher (`Computer Operator`, `Assistant Computer Operator` + Nepali variants), 8-way notice classifier (`NEW_VACANCY`, `EXAM_SCHEDULE`, `EXAM_CENTRE`, `RESULT`, `RECOMMENDATION`, `SYLLABUS`, `OTHER_NOTICE`, `UNCERTAIN`), vacancy metadata extractor separating `publishing_commission` from `employing_government_level`, strict `nepali-datetime` BS/AD date processor flagging ambiguous/invalid dates, multi-signal duplicate/modified detector (`backend/app/dedup/detector.py`), confidence & review recommendations integrated into `crawler/`, `28/28` pytest tests + `ruff` + `docs/module5_review_outputs.json`. |
| **Module 6** | Admin Dashboard and Vacancy Verification | **Completed** | Complete `/admin` verification system: 10-metric Overview (notices, pending, approved, rejected, Federal/Provincial/Local counts, active/failed sources, notifications), 10-column searchable/filterable Pending Review table, Document Review modal (PDF viewer, extracted text, editable fields, warnings, duplicate info, keywords, confidence, approve/reject/reclassify/mark duplicate/reprocess), Manual Vacancy & Notice entry forms, Source Management (add/edit/toggle/check-now), server-side `AdminVerificationService` (`backend/app/admin_service.py`) + Firestore Rules `source_check_requests`, `admin_reviews` audit trail, and passing backend + frontend Module 6 tests. |
| **Module 7** | Provincial (7 Provinces) & Local Government Adapters | Pending | Multi-portal resilience, `crawl_runs` / `crawler_logs` telemetry, per-source error isolation. |
| **Module 8** | GitHub Actions Automation & Deployment | **Completed** | Separate scheduled workflows (`monitor-federal.yml` every 30m, `monitor-provincial.yml` every 60m, `process-notices.yml` hourly with Tesseract `nep+eng` OCR, `deadline-reminders.yml` daily, `ci.yml`, `deploy-firebase.yml` Spark static deploy), concurrency locks, minimum permissions, `TelegramNotifier` & `run_deadline_reminders` (`backend/app/notifier/telegram_notifier.py`), `process_notices.py`, `send_deadline_reminders.py`, `DEPLOYMENT_GUIDE.md`, and passing Module 8 tests. |
| **Module 9** | Final QA, Security & Free-Tier Audit | **Completed (Local QA)** | Fixed Nepali classification gaps (`notice_classifier.py`), added `send_new_vacancy_notifications` + `unsubscribe_subscriber` + `/preferences` unsubscribe control, added 5-min `useVacancyData` cache (`sessionStorage` + memory) and `assess_free_tier_usage` quota warnings (`backend/app/db/quota_monitor.py`), verified `ruff` + `38/38 pytest` + `eslint` + `tsc` + `26/26 vitest` + `17/17` static pages + all 8 live `--dry-run` portals, and published `FINAL_AUDIT_REPORT.md` (interactive Chrome DevTools smoke blocked on host `DevToolsActivePort`, CI secrets & rules push pending user). |
| **Module 10** | Email Notifications (Nodemailer & Gmail SMTP) | **Implemented (Awaiting Live Gmail Test)** | Added trusted Node.js `worker/` (`nodemailer` Gmail SMTP `465`/`587`, `email_deliveries` transaction locks & retry/safety circuit breaker, bilingual HTML+text templates, independent notice-type/position/level/province/verified+consent matching), updated `firestore.rules` + `/preferences` (Firebase email verification, consent, independent Email/Telegram toggles & unsubscribe) + `/admin` (`EmailNotificationsPanel` preview, test email queue, history & retry), updated GitHub Actions (`email-notifications.yml`, independent `deadline-reminders.yml`, `ci.yml`), and verified `worker` + `frontend` + `backend` suites. Live Gmail SMTP receipt awaits user App Password & Secrets configuration. |

## Module 1 Checklist

- [x] Analyze requirements (positions, Federal/Provincial/Local scope, bilingual & dual-calendar support)
- [x] Design complete component architecture (Components A–J)
- [x] Verify 100% free-tier compatibility (Spark plan static export, no Cloud Functions/Run/Blaze)
- [x] Define detailed monorepo folder structure
- [x] Document frontend <-> Firestore <-> Python crawler interaction
- [x] Identify external services and free-tier quotas
- [x] Create `README.md`, `docs/ARCHITECTURE.md`, and `DEVELOPMENT_STATUS.md`
- [x] Create `.env.example` and `.firebaserc.example` without real secrets
- [x] Initialize Git, Next.js static frontend baseline, Python backend skeleton, and smoke tests

## Module 2 Checklist

- [x] Preserve Module 1 `output: "export"` static architecture & bilingual `Inter` + `Noto Sans Devanagari` typography
- [x] Build reusable UI components (`Navbar`, `Footer`, `VacancyCard`, `VacancyFilters`, `SearchBar`, `Pagination`, `NoticeCard`, `StatusBadge`, `DeadlineIndicator`, `DashboardStatCard`, `LoadingSkeleton`, `EmptyState`, `ErrorState`, `SampleDataBanner`)
- [x] Implement all public pages (`/`, `/vacancies`, `/federal`, `/provincial`, `/local`, `/notices`, `/results`, `/vacancies/detail`)
- [x] Implement authentication & user pages (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/profile`, `/preferences`)
- [x] Implement protected Admin Dashboard (`/admin`) with overview stats, pending/approved/rejected queues, sources, crawler logs, user management, and notification history
- [x] Mark all demo fixtures explicitly as `SAMPLE / नमुना` (`is_sample: true`)
- [x] Verify `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` (`17/17` static pages)

## Module 3 Checklist

- [x] Configure Firebase Web SDK (`frontend/.env.local`) and `.firebaserc` for Spark-plan project `loksewa-vacancy-alert`
- [x] Define schemas (TypeScript + Pydantic) for all 8 collections: `users`, `vacancies`, `notices`, `sources`, `subscriptions`, `notifications`, `crawler_logs`, `admin_reviews`
- [x] Implement Auth flows: email registration (auto-creates `users/{uid}` with `role: "user"` & `subscriptions/{uid}`), login, Google sign-in, password reset, logout
- [x] Protect user pages (`/profile`, `/preferences`) and sync permitted profile updates & position/level/province preferences to Firestore
- [x] Enforce server-side admin role management (`backend/app/db/admin_roles.py` & `backend/scripts/set_admin_role.py` setting Firebase Auth custom claims + `/admins/{uid}`)
- [x] Write strict `firebase/firestore.rules` (public reads only for `approved` & published vacancies, private user isolation, no client role modification, admin-only moderation & crawler logs)
- [x] Configure composite indexes in `firebase/firestore.indexes.json` (`governmentLevel`, `positionType`, `province`, `publishedDateAD`, `publishedAt`, `applicationDeadlineAD`, `verificationStatus`)
- [x] Connect `/admin` dashboard to live Firestore collections and `admin_reviews` audit writes
- [x] Verify all tests and checks: frontend `lint`, `typecheck`, `vitest` (`17/17`), `next build` (`17/17` static pages), backend `pytest` (`7/7`), and `ruff check`

## Module 4 Checklist

- [x] Verify live accessibility, `robots.txt` policies, and actual notice/advertisement URLs for all 8 official PSC portals
- [x] Create modular `crawler/` package (`config/`, `sources/`, `extractors/`, `processors/`, `storage/`, `notifications/`, `tests/`, `main.py`, `requirements.txt`)
- [x] Implement dedicated source modules: `federal_psc.py`, `koshi_ppsc.py`, `madhesh_ppsc.py`, `bagmati_ppsc.py`, `karnali_ppsc.py` (with shared `giwms_base.py`), `gandaki_ppsc.py`, `lumbini_ppsc.py`, `sudurpashchim_ppsc.py`
- [x] Implement polite crawling (`User-Agent`, timeouts, `robots.txt` `Disallow` + `Crawl-delay`, exponential backoff retries, no CAPTCHA/anti-bot bypass)
- [x] Extract titles, BS/AD dates (`nepali-datetime`), advertisement numbers, PDF URLs, SHA-256 document hashes, and PyMuPDF text; skip unchanged PDFs and detect modified notices
- [x] Implement 5-stage pipeline (`DISCOVERED -> DOWNLOADED -> EXTRACTED -> CLASSIFIED -> PENDING REVIEW`) writing to Firestore `notices`, `sources`, and `crawler_logs` (never auto-approving vacancies)
- [x] Preserve `lastSuccessfulAt` on source failure and surface `lastError` in Admin Dashboard
- [x] Add saved HTML/JSON fixtures & generated PDF tests (`13/13` passing) plus manual CLI test commands per source

## Module 5 Checklist

- [x] Recognize `Computer Operator` and `Assistant Computer Operator` Nepali/English spelling variants with Unicode NFC normalization
- [x] Implement hybrid PyMuPDF + Tesseract OCR (`nep+eng`) extraction with per-page quality indicators and `ocr_unavailable` diagnostics
- [x] Implement 8-category notice classifier ensuring exam/result mentions never misclassify as `NEW_VACANCY`
- [x] Extract structured vacancy fields, seats, qualifications, and separate `publishing_commission` from `employing_government_level` (Federal/Provincial/Local)
- [x] Process BS & AD dates strictly via `nepali-datetime`, preserving raw text separately and flagging ambiguous/malformed dates without guessing
- [x] Implement multi-signal duplicate & modified advertisement detector preserving cross-portal source references
- [x] Integrate confidence scoring, missing-field tracking, and review recommendations (`auto_publish_allowed = False`) into `crawler/` pipeline
- [x] Add comprehensive Module 5 tests (`test_module5_intelligence.py`) and reviewable extraction outputs (`docs/module5_review_outputs.json`)

## Module 6 Checklist

- [x] Display all 10 Admin Dashboard metrics (total notices, pending, approved, rejected, Federal/Provincial/Local vacancies, active/failed sources, notifications)
- [x] Implement 10-column Pending Review table with search and multi-field filters
- [x] Build Document Review modal displaying original PDF, extracted text, extracted fields, source/PDF URLs, keywords, duplicate info, confidence, and extraction warnings
- [x] Support all admin actions: Approve (`PUBLISHED`), Reject, Edit extracted info / Add missing fields, Reclassify, Mark as duplicate, Request reprocessing, Manual vacancy entry, Manual notice link/upload
- [x] Enforce approval workflow statuses (`DISCOVERED`, `DOWNLOADED`, `EXTRACTED`, `CLASSIFIED`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `PUBLISHED`) with only `APPROVED`/`PUBLISHED` public
- [x] Build Source Management panel (add/edit URLs, enable/disable, last successful check, latest error, secure check trigger)
- [x] Implement server-side token-verified `AdminVerificationService` (`backend/app/admin_service.py`) and audit logging (`admin_reviews`)
- [x] Add Module 6 backend (`test_module6_admin.py`) and frontend (`admin_module6.test.ts`) tests

## Module 8 Checklist

- [x] Verify `.gitignore` excludes all local `.env*`, service account JSON keys, `.firebaserc`, and `crawler/.cache/`
- [x] Implement Telegram Bot API notifier (`backend/app/notifier/telegram_notifier.py`) with 429 rate-limit handling, preference matching, and duplicate-reminder protection
- [x] Implement workflow runner scripts: `backend/scripts/process_notices.py`, `backend/scripts/send_deadline_reminders.py`, and `--level` support in `crawler/main.py`
- [x] Create separate GitHub Actions workflows (`monitor-federal.yml`, `monitor-provincial.yml`, `process-notices.yml`, `deadline-reminders.yml`, `ci.yml`, `deploy-firebase.yml`) with concurrency controls, minimum permissions, and `workflow_dispatch`
- [x] Confirm Next.js static export (`output: "export"` -> `frontend/out/`) & Firebase Hosting Spark plan compatibility
- [x] Write beginner-friendly `DEPLOYMENT_GUIDE.md` covering Firebase, GitHub Secrets, Hosting deployment, crawler workflows, testing, and troubleshooting
- [x] Add Module 8 verification tests (`backend/tests/test_module8_deployment.py`) and run full-repo checks

## Module 9 Checklist

- [x] Audit & test crawler live across all 8 official sources (`federal_psc`, `koshi_ppsc`, `madhesh_ppsc`, `bagmati_ppsc`, `gandaki_ppsc`, `lumbini_ppsc`, `karnali_ppsc`, `sudurpashchim_ppsc`) in `--dry-run` mode (`14.42s` discovery; `7.76s` federal PDFs; `16.85s` provincial PDFs)
- [x] Expand & test Nepali classification rules (`RECOMMENDATION`, `पद संख्या`/`सङ्ख्या`, `दरखास्त दिने अन्तिम मिति`) and duplicate/scanned-PDF handling (`backend/tests/test_module9_qa.py`)
- [x] Verify date processing (BS/AD, double-fee, ambiguity guard, expired vacancy exclusion from `run_deadline_reminders`)
- [x] Add preference-matched `send_new_vacancy_notifications`, `unsubscribe_subscriber`, `unsubscribeUserAlerts`, and `/preferences` UI unsubscribe button
- [x] Audit Firestore Security Rules (9 collections), secret hygiene in `frontend/src`, and `TelegramNotifier` token non-leakage
- [x] Add 5-minute frontend feed cache (`useVacancyData.ts`) and `assess_free_tier_usage` free-tier monitor (`backend/app/db/quota_monitor.py`)
- [x] Verify `ruff`, `pytest` (`38/38`), `eslint`, `tsc --noEmit`, `vitest` (`26/26`), and `next build` (`17/17` pages) after final code edits
- [ ] Interactive live Chrome DevTools mobile/desktop smoke check (blocked on host by missing `DevToolsActivePort`; static HTTP `200` route delivery verified)
- [x] Write honest production readiness audit report (`FINAL_AUDIT_REPORT.md`)
