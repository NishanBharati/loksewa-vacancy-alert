# Deployment Guide — Nepal Loksewa Vacancy Alert

This step-by-step guide walks a beginner through deploying the **Nepal Loksewa Vacancy Alert** platform on **100% free-tier infrastructure** (**Firebase Spark Plan** + **GitHub Actions** + **Telegram Bot API**).

> **Zero-Billing Rule**: Do **NOT** upgrade Firebase to the Blaze plan, do **NOT** enable Cloud Functions/App Hosting/Cloud Storage, and do **NOT** purchase a custom domain. The site uses Next.js static export (`frontend/out/`) hosted on your free `*.web.app` subdomain.

---

## 1. Create and Configure Your Firebase Project (Spark Plan)

1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Name the project `loksewa-vacancy-alert` (or your chosen project ID).
3. Disable Google Analytics (or leave free Spark defaults) and confirm the bottom-left plan badge says **Spark (No-cost $0/month)**.
4. **Enable Cloud Firestore**:
   - Open **Firestore Database → Create database**.
   - Choose `asia-south1` (Mumbai) for lowest latency to Nepal, start in production mode.
5. **Enable Firebase Authentication**:
   - Open **Authentication → Get started → Sign-in method**.
   - Enable **Email/Password** (and optionally **Google**).
   - Under **Authentication → Settings → Authorized domains**, verify `localhost`, `<project-id>.firebaseapp.com`, and `<project-id>.web.app` are listed.
6. **Register a Web App**:
   - Open **Project Overview → `+ Add app` → Web (`</>`)**.
   - Copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`) into `frontend/.env.local` (never commit this file).
7. **Generate a Service Account JSON** (for backend & GitHub Actions):
   - Open **Settings → Project settings → Service accounts → Generate new private key**.
   - Save locally as `backend/secrets/firebase-adminsdk.json` (gitignored).
   - Copy `.env.example` to `backend/.env` and set `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_PATH=./secrets/firebase-adminsdk.json`.

---

## 2. Create Your First Admin Account (Server-Side)

Normal users cannot assign themselves `admin` roles in the browser or Firestore rules.
1. Register your admin email in **Authentication → Users → Add user** (or via `/auth/register`) and copy its **User UID**.
2. Grant server-side admin custom claims and `/admins/{uid}` membership:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe scripts\set_admin_role.py --uid <YOUR_USER_UID> --role admin
   ```
3. If already signed in on the web app, sign out and sign back in so the new `admin` claim refreshes.

---

## 3. Set Up Telegram Bot (Optional, Free)

1. Message `@BotFather` on Telegram and run `/newbot` to receive your `TELEGRAM_BOT_TOKEN`.
2. Create a Telegram Channel (optional), add your bot as an administrator, and note its `@channel_username` or numeric chat ID.

---

## 4. Create the GitHub Repository Safely

Before pushing any code, verify that no secrets or local environment files are staged:

```powershell
git status
git check-ignore -v backend/secrets/firebase-adminsdk.json backend/.env frontend/.env.local .firebaserc
```

Confirm `.gitignore` excludes `.env`, `.env.local`, `*firebase-adminsdk*.json`, `*serviceAccount*.json`, `.firebaserc`, and `crawler/.cache/`.

Then push to GitHub:
```powershell
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## 5. Configure GitHub Secrets and Variables

In your GitHub repository, open **Settings → Secrets and variables → Actions**:

### Repository Secrets (**Secrets** tab)
| Secret Name | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full raw JSON contents of `backend/secrets/firebase-adminsdk.json` |
| `FIREBASE_PROJECT_ID` | Your Firebase project ID (e.g., `loksewa-vacancy-alert`) |
| `TELEGRAM_BOT_TOKEN` | Bot token from `@BotFather` |

### Repository Variables (**Variables** tab)
| Variable Name | Value |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase Web `appId` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase Web `messagingSenderId` |
| `TELEGRAM_CHANNEL_ID` | Optional `@channel_username` or numeric chat ID |

*(Public Firebase Web SDK keys are safe to expose in client bundles; data security is enforced by `firebase/firestore.rules`.)*

---

## 6. Deploy Website, Firestore Rules & Indexes

Deployment runs via [.github/workflows/deploy-firebase.yml](.github/workflows/deploy-firebase.yml):
1. Open the **Actions** tab in GitHub → **Deploy Frontend and Firestore to Firebase (Spark Plan)** → **Run workflow** (or push a change under `frontend/` or `firebase/`).
2. GitHub Actions builds `frontend/out/` (static export) and runs:
   `firebase deploy --only hosting,firestore:rules,firestore:indexes`
3. Your live site is immediately available at:
   - `https://<project-id>.web.app`
   - `https://<project-id>.firebaseapp.com`

---

## 7. Run Crawler, Processing & Reminder Workflows

All scheduled workflows live in `.github/workflows/`:

| Workflow | Schedule | Purpose | Manual Trigger |
| --- | --- | --- | --- |
| `monitor-federal.yml` | Every 30 min (`*/30 * * * *`) | Monitors Federal PSC (`psc.gov.np`) | **Actions → Monitor Federal PSC → Run workflow** |
| `monitor-provincial.yml` | Every 60 min (`0 * * * *`) | Monitors all 7 Provincial PSCs | **Actions → Monitor Provincial PSCs → Run workflow** |
| `process-notices.yml` | Hourly (`15 * * * *`) | Runs Tesseract `nep+eng` OCR reprocessing & queued admin `source_check_requests` | **Actions → Process Notices → Run workflow** |
| `deadline-reminders.yml` | Daily (`0 2 * * *` UTC) | Sends Telegram deadline reminders & logs to `notifications` | **Actions → Daily Deadline Reminders → Run workflow** |
| `ci.yml` | On push / PR to `main` | Runs Ruff, Pytest, ESLint, TypeScript, Vitest, Next.js build | **Actions → Automated Tests (CI) → Run workflow** |

Concurrency groups prevent overlapping crawler executions (`cancel-in-progress: false`).

---

## 8. Post-Deployment Verification Checklist

After your first deployment, verify each area end-to-end:
1. **Public Homepage & Listings**: Open `https://<project-id>.web.app/` and `/vacancies`, verify search and Federal/Provincial/Local filters.
2. **Registration, Login & Preferences**: Register a normal user at `/auth/register`, verify `users/{uid}` is created with `role: "user"` in Firestore, update preferences at `/preferences`, and confirm `subscriptions/{uid}` updates.
3. **Admin Access & Moderation**: Sign in with your admin account, open `/admin`, review a detected notice, approve it, and confirm it appears publicly while non-admin accounts receive `PERMISSION_DENIED` if attempting admin actions.
4. **Crawler & Telegram Execution**: Trigger `Monitor Federal PSC` (`dry_run: false`) in GitHub Actions, check `sources` & `crawler_logs` in `/admin`, and trigger `Daily Deadline Reminders` to verify Telegram delivery.

---

## 9. Diagnosing Failures

- **GitHub Actions workflow fails on Firebase auth**:
  - Verify `FIREBASE_SERVICE_ACCOUNT_JSON` contains the complete single JSON object (including `\n` inside `private_key`) and `FIREBASE_PROJECT_ID` matches your project ID exactly.
- **`Missing or insufficient permissions` in browser or `/admin`**:
  - Ensure `firebase/firestore.rules` was deployed (`Deploy Frontend and Firestore` workflow or Firebase Console → Firestore → Rules → Publish).
  - Verify the admin account was provisioned with `backend/scripts/set_admin_role.py` and the user signed out/in to refresh their ID token.
- **A crawler source fails in `crawler_logs` or `/admin` → Source Management**:
  - Inspect `lastError` in `/admin` → **Source Management** or the failed step in GitHub Actions logs. The crawler preserves `lastSuccessfulAt` automatically and retries on the next scheduled run.
- **Telegram reminder fails**:
  - Verify `TELEGRAM_BOT_TOKEN` is valid, the user's `telegramChatId` is set (note: users must send `/start` to your bot first before the bot can DM them by numeric chat ID), and the bot is an admin of `TELEGRAM_CHANNEL_ID`.
- **Static page route returns 404**:
  - Verify `frontend/next.config.ts` keeps `output: "export"` and `firebase.json` keeps `"cleanUrls": true` with `"public": "frontend/out"`.

---

## 7. Email Notification System (Module 10: Nodemailer + Gmail SMTP)

### A. Create a Dedicated Gmail Account & Google App Password
1. Create a **dedicated Gmail account** solely for alerts (never use your personal primary Gmail account).
2. Sign in to Google Account Security (`https://myaccount.google.com/security`) for that dedicated account and turn **2-Step Verification** ON.
3. Open **App passwords** (`https://myaccount.google.com/apppasswords`), create a new app password named `Loksewa Vacancy Alert`, and copy the 16-character password.
4. Keep that password secret — never place it in `frontend/` code, `.env.local`, or Git commits.

### B. Required GitHub Secrets & Variables for Email
- **Secrets** (`Repository Settings → Secrets and variables → Actions → Secrets`):
  - `GMAIL_USER` — dedicated Gmail address (e.g., `loksewa.alerts.bot@gmail.com`)
  - `GMAIL_APP_PASSWORD` — 16-character Google App Password
  - `FIREBASE_PROJECT_ID` — Firebase project ID (`loksewa-vacancy-alert`)
  - `FIREBASE_SERVICE_ACCOUNT_JSON` — Firebase Admin SDK service account JSON
- **Variables** (`Repository Settings → Secrets and variables → Actions → Variables`):
  - `EMAIL_FROM` — e.g., `Nepal Loksewa Vacancy Alert <loksewa.alerts.bot@gmail.com>`
  - `PUBLIC_SITE_URL` — e.g., `https://loksewa-vacancy-alert.web.app`

### C. Gmail Sending Limitations & Safety Policy
- Standard free Gmail accounts enforce strict daily sending quotas (~500 recipients/day) and anti-abuse heuristics. **Gmail SMTP is suitable for initial small-scale project alerts, not guaranteed high-volume bulk delivery.**
- `worker/src/emailService.js` sends in paced batches (`EMAIL_BATCH_DELAY_MS=1200`, `EMAIL_MAX_BATCH_SIZE=50`), skips duplicates/concurrent workers via atomic Firestore transactions (`email_deliveries`), and immediately halts sending if Gmail returns quota (`550 5.4.5`) or security (`534`/`535`) errors.
- **SMTP acceptance != inbox placement:** recording `"status": "sent"` (`acceptedBySmtp: true`) only confirms Gmail SMTP accepted the message relay, not that every recipient's inbox placed it outside Spam.

### D. Real End-to-End Email Testing Checklist
1. Add `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `EMAIL_FROM` locally in `backend/.env` (or as GitHub Secrets) and publish updated `firebase/firestore.rules`.
2. Run a real CLI test email: `cd worker && node src/cli.js --mode=test-email --to=<your-authorized-email> --live` (or dispatch **Email Notifications** workflow in GitHub Actions with `mode=test-email`).
3. Confirm receipt in the target inbox (and inspect `email_deliveries`).
4. Verify a subscriber with `emailVerified: true`, `emailConsent: true`, `emailEnabled: true`, publish a matching notice/vacancy, and verify only matching users receive email while non-matching users do not.
5. Re-run `node src/cli.js --mode=all --live` and confirm zero duplicate emails (`skipped > 0`).
6. Test unsubscribe via `/preferences?action=unsubscribe` (`Unsubscribe Email Only`) and confirm Telegram stays independent.
