# Nepal Loksewa Vacancy Alert (`नेपाल लोकसेवा रिक्त पद सूचना`)

Automated, 100% free-tier monitoring platform for Nepal government vacancy announcements targeting **Computer Operator (`कम्प्युटर अपरेटर`)** and **Assistant Computer Operator (`सहायक कम्प्युटर अपरेटर`)** across Federal (`संघीय`), Provincial (`प्रदेश`), and Local (`स्थानीय तह`) bodies.

> **Current Phase**: Module 4 (Official Loksewa Website Monitoring Engine) complete. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for module progress and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed architecture and free-tier verification.

---

## Tech Stack (Zero-Cost / No-Billing Architecture)

- **Frontend**: Next.js (Static Export `output: 'export'`), TypeScript, Tailwind CSS
- **Hosting & Database & Auth**: Firebase Hosting (Spark plan), Cloud Firestore, Firebase Authentication
- **Backend & Crawlers**: Python 3.11+, `firebase-admin`, `requests`, `beautifulsoup4`, `pydantic`
- **PDF & OCR**: PyMuPDF (`fitz`), Tesseract OCR (`nep` + `eng`), `nepali-datetime`
- **Automation & Alerts**: GitHub Actions + Telegram Bot API

---

## Project Structure

```text
.
├── .github/workflows/          # GitHub Actions workflows (Module 8)
├── backend/
│   ├── app/
│   │   ├── classifier/         # Vacancy role & metadata classification engine
│   │   ├── crawler/            # Federal, Provincial, Local portal adapters
│   │   ├── db/                 # Firebase Admin SDK -> Firestore client
│   │   ├── dedup/              # Deterministic & fuzzy duplicate detection
│   │   ├── models/             # Pydantic schemas (VacancyRecord, DualDate)
│   │   ├── notifier/           # Telegram Bot API dispatcher
│   │   ├── pdf_engine/         # PyMuPDF + Tesseract OCR (nep+eng)
│   │   ├── config.py           # Environment-driven settings
│   │   └── main.py             # Pipeline CLI entrypoint
│   ├── tests/                  # Pytest suite
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── docs/
│   └── ARCHITECTURE.md         # Full architecture, data flow & free-tier audit
├── firebase/
│   ├── firestore.rules         # Public verified read / Admin-only write rules
│   └── firestore.indexes.json  # Firestore composite indexes
├── frontend/
│   ├── src/
│   │   ├── app/                # Next.js App Router (static export)
│   │   ├── components/         # Reusable UI components
│   │   ├── lib/firebase/       # Public Firebase Web SDK config loader
│   │   └── types/              # TypeScript interfaces matching Firestore
│   ├── tests/                  # Vitest unit tests
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
├── .env.example                # Environment variable template (no real secrets)
├── .firebaserc.example         # Firebase project alias template
├── firebase.json               # Firebase Hosting (frontend/out) & Firestore config
├── DEVELOPMENT_STATUS.md       # Module-by-module progress tracker
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 20` and **npm**
- **Python** `>= 3.11`
- **Tesseract OCR** (for Module 3+ PDF scanning):
  - Windows: install Tesseract OCR with `nep` (Nepali) and `eng` language packs
  - Ubuntu/Debian: `sudo apt-get install -y tesseract-ocr tesseract-ocr-nep`
- **Firebase CLI** (optional for local emulators & manual deploys): `npm install -g firebase-tools`

---

## Local Installation & Verification

### 1. Environment Configuration
Copy the example templates and fill in your values (never commit real secrets):

```bash
cp .env.example backend/.env
cp .firebaserc.example .firebaserc
```

Create `frontend/.env.local` containing only the `NEXT_PUBLIC_FIREBASE_*` keys from `.env.example`.

### 2. Frontend Setup (Next.js Static Export)

```bash
cd frontend
npm install
npm run typecheck
npm test
npm run build
```

`npm run build` outputs static files to `frontend/out/`, ready for Firebase Hosting Spark plan.

### 3. Backend Setup (Python Engine)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements-dev.txt
pytest
python -m app.main
```

---

## External Account Setup Checklist

1. **Firebase Project (Spark Free Plan — Do NOT upgrade to Blaze)**:
   - Enable **Cloud Firestore** (choose `asia-south1` / Mumbai for lowest latency to Nepal).
   - Enable **Authentication** (Email/Password and/or Google Sign-In).
   - Enable **Firebase Hosting**.
   - Register a **Web App** in Project Settings to obtain `NEXT_PUBLIC_FIREBASE_*` values.
   - Generate a **Service Account JSON** (`Project Settings -> Service Accounts`) for the Python backend & GitHub Secrets (never commit this file).
2. **Telegram Bot**:
   - Message `@BotFather` on Telegram to create a bot and obtain `TELEGRAM_BOT_TOKEN`.
   - Create a public or private Telegram channel, add the bot as an administrator, and set `TELEGRAM_CHANNEL_ID`.
3. **GitHub Repository Secrets** (for Module 8 automation):
   - `FIREBASE_SERVICE_ACCOUNT_JSON`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHANNEL_ID`
   - `FIREBASE_TOKEN` or Workload/Service Account deploy secret for Firebase Hosting.

---

## Module 3: Firebase Database, Auth & Server-Side Admin Roles

- **Firestore Collections**: `users`, `vacancies`, `notices`, `sources`, `subscriptions`, `notifications`, `crawler_logs`, `admin_reviews` (plus server-managed `admins` registry).
- **Security Rules & Indexes**: Defined in [firebase/firestore.rules](firebase/firestore.rules) and [firebase/firestore.indexes.json](firebase/firestore.indexes.json). Normal users cannot self-assign `admin` roles or read other users' private profiles; public visitors can only read `approved` and published (`publishedAt != null`) vacancies.
- **Deploy Rules & Indexes** (with Firebase CLI):
  ```bash
  firebase deploy --only firestore:rules,firestore:indexes
  ```
- **Assign / Revoke Admin Role (Server-Side Only)**:
  ```bash
  cd backend
  python scripts/set_admin_role.py --uid <FIREBASE_AUTH_UID> --role admin
  ```
  Requires `FIREBASE_SERVICE_ACCOUNT_PATH` or `FIREBASE_SERVICE_ACCOUNT_JSON` in `backend/.env` (never exposed to the frontend).

---

## Module 4: Official Loksewa Website Monitoring Engine (`crawler/`)

Run dry-run monitoring tests against any single official portal or all 8 portals (pass `--live` instead of `--dry-run` to persist `notices`, `sources`, and `crawler_logs` to Firestore):

```powershell
# List all configured sources
.\backend\.venv\Scripts\python.exe crawler\main.py --list-sources

# Manual dry-run test per official source (with real PDF download & PyMuPDF extraction)
.\backend\.venv\Scripts\python.exe crawler\main.py --source federal_psc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source koshi_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source madhesh_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source bagmati_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source gandaki_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source lumbini_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source karnali_ppsc --dry-run --max-items 3
.\backend\.venv\Scripts\python.exe crawler\main.py --source sudurpashchim_ppsc --dry-run --max-items 3

# Run all 8 sources in live Firestore mode
.\backend\.venv\Scripts\python.exe crawler\main.py --source all --live

# Run automated crawler fixture & PDF tests
.\backend\.venv\Scripts\python.exe -m pytest crawler\tests -v
```
