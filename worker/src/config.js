/**
 * Worker configuration loader for Gmail SMTP + Firebase Admin SDK.
 * Never exposes or logs credentials.
 */

export function loadWorkerConfig(env = process.env) {
  const gmailUser = (env.GMAIL_USER || "").trim();
  const gmailAppPassword = (env.GMAIL_APP_PASSWORD || "").trim();
  const smtpHost = (env.SMTP_HOST || "smtp.gmail.com").trim();
  const smtpPort = Number(env.SMTP_PORT || 465);
  const smtpSecureRaw = (env.SMTP_SECURE || "").trim().toLowerCase();
  const smtpSecure =
    smtpSecureRaw === "true"
      ? true
      : smtpSecureRaw === "false"
        ? false
        : smtpPort === 465;

  const emailFrom =
    (env.EMAIL_FROM || "").trim() ||
    (gmailUser
      ? `Nepal Loksewa Vacancy Alert <${gmailUser}>`
      : "Nepal Loksewa Vacancy Alert <no-reply@example.invalid>");

  const publicSiteUrl = (
    env.PUBLIC_SITE_URL || "https://loksewa-vacancy-alert.web.app"
  )
    .trim()
    .replace(/\/+$/, "");

  const batchDelayMs = Math.max(0, Number(env.EMAIL_BATCH_DELAY_MS || 1200));
  const maxBatchSize = Math.max(1, Number(env.EMAIL_MAX_BATCH_SIZE || 50));
  const maxRetries = Math.max(1, Number(env.EMAIL_MAX_RETRIES || 3));
  const dryRun = (env.DRY_RUN || "").trim().toLowerCase() === "true";

  return {
    gmailUser,
    gmailAppPassword,
    smtpHost,
    smtpPort,
    smtpSecure,
    emailFrom,
    publicSiteUrl,
    batchDelayMs,
    maxBatchSize,
    maxRetries,
    dryRun,
    firebaseProjectId: (env.FIREBASE_PROJECT_ID || "").trim(),
    firebaseServiceAccountJson: (env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim(),
    firebaseServiceAccountPath: (env.FIREBASE_SERVICE_ACCOUNT_PATH || "").trim(),
  };
}

export function hasSmtpCredentials(config) {
  return Boolean(config.gmailUser && config.gmailAppPassword);
}
