import nodemailer from "nodemailer";
import {
  isEmailSubscriberEligible,
  matchesEmailSubscription,
  resolveNoticeAlertType,
} from "./preferences.js";
import { buildTemplatePreview, renderAlertEmail } from "./templates.js";

const LOCK_TTL_MS = 5 * 60 * 1000;

export function createGmailTransporter(config, nodemailerMod = nodemailer) {
  if (!config.gmailUser || !config.gmailAppPassword) {
    return null;
  }
  return nodemailerMod.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure, // true for 465, false (+ STARTTLS) for 587
    requireTLS: !config.smtpSecure,
    auth: {
      user: config.gmailUser,
      pass: config.gmailAppPassword,
    },
  });
}

export function sanitizeSmtpError(err, config) {
  let msg = err instanceof Error ? err.message : String(err || "Unknown SMTP error");
  if (config?.gmailAppPassword) {
    msg = msg.split(config.gmailAppPassword).join("[REDACTED]");
  }
  return msg.slice(0, 400);
}

/**
 * Detect permanent Gmail policy / daily-quota / security blocks where retrying
 * or continuing a batch would risk account suspension.
 */
export function isGmailSafetyStopError(err) {
  const code = Number(err?.responseCode || 0);
  const msg = String(err?.message || err?.response || "").toLowerCase();
  if (code === 534 || code === 535) return true;
  if (
    code === 550 &&
    (msg.includes("5.4.5") || msg.includes("daily") || msg.includes("limit"))
  ) {
    return true;
  }
  if (
    msg.includes("unusual activity") ||
    msg.includes("account has been suspended") ||
    msg.includes("daily user sending limit") ||
    msg.includes("application-specific password required")
  ) {
    return true;
  }
  return false;
}

export function isTransientSmtpError(err) {
  if (isGmailSafetyStopError(err)) return false;
  const code = Number(err?.responseCode || 0);
  if (code >= 400 && code < 500) return true;
  const errCode = String(err?.code || "").toUpperCase();
  return ["ETIMEDOUT", "ECONNRESET", "ESOCKET", "ECONNECTION", "EAI_AGAIN"].includes(
    errCode
  );
}

function defaultSleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export class EmailNotificationWorker {
  constructor({ db, config, transporter, sleepFn = defaultSleep }) {
    this.db = db;
    this.config = config;
    this.transporter = transporter;
    this.sleep = sleepFn;
    this.safetyHalted = false;
    this.safetyReason = null;
  }

  /**
   * Atomically claim a delivery key so repeated or simultaneous workers
   * cannot dispatch duplicate emails.
   */
  async claimDeliveryLock(deliveryKey, metadata, { forceRetry = false } = {}) {
    const ref = this.db.collection("email_deliveries").doc(deliveryKey);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const lockExpiresAt = new Date(nowMs + LOCK_TTL_MS).toISOString();

    return await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? snap.data() || {} : null;

      if (existing) {
        if (existing.status === "sent") {
          return { claimed: false, reason: "duplicate_already_sent" };
        }
        if (
          existing.status === "processing" &&
          existing.lockExpiresAt &&
          Date.parse(existing.lockExpiresAt) > nowMs
        ) {
          return { claimed: false, reason: "concurrent_lock_active" };
        }
        const attempts = Number(existing.attempts || 0);
        if (
          existing.status === "failed" &&
          existing.retryable === false &&
          !forceRetry
        ) {
          return { claimed: false, reason: "non_retryable_failure" };
        }
        if (
          existing.status === "failed" &&
          attempts >= this.config.maxRetries &&
          !existing.retryRequested &&
          !forceRetry
        ) {
          return { claimed: false, reason: "max_retries_reached" };
        }
      }

      const nextAttempt = existing ? Number(existing.attempts || 0) + 1 : 1;
      tx.set(
        ref,
        {
          deliveryId: deliveryKey,
          ...metadata,
          status: "processing",
          acceptedBySmtp: false,
          attempts: nextAttempt,
          maxRetries: this.config.maxRetries,
          lockExpiresAt,
          retryRequested: false,
          updatedAt: nowIso,
          createdAt: existing?.createdAt || nowIso,
        },
        { merge: true }
      );
      return { claimed: true, attempt: nextAttempt };
    });
  }

  async sendWithLock({
    deliveryKey,
    recipientEmail,
    subject,
    html,
    text,
    metadata,
    forceRetry = false,
  }) {
    if (this.safetyHalted) {
      return { status: "halted", reason: this.safetyReason };
    }

    const claim = await this.claimDeliveryLock(deliveryKey, metadata, {
      forceRetry,
    });
    if (!claim.claimed) {
      return { status: "skipped", reason: claim.reason };
    }

    const ref = this.db.collection("email_deliveries").doc(deliveryKey);
    const notifRef = this.db.collection("notifications").doc(deliveryKey);

    if (this.config.dryRun || !this.transporter) {
      const nowIso = new Date().toISOString();
      const reason = this.config.dryRun
        ? "dry_run_mode"
        : "missing_smtp_credentials";
      await ref.set(
        {
          status: "dry_run",
          acceptedBySmtp: false,
          deliveryNote: `Not sent to SMTP (${reason}).`,
          lockExpiresAt: null,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await notifRef.set({
        notificationId: deliveryKey,
        userId: metadata.userId || null,
        subscriberId: metadata.subscriberId || null,
        vacancyId: metadata.recordId || deliveryKey,
        vacancyTitle: metadata.recordTitle || subject,
        channel: "email",
        notificationType: metadata.alertType || "new_vacancy",
        deliveryStatus: "dry_run",
        sentAt: nowIso,
      });
      return { status: "dry_run", reason };
    }

    let lastError = null;
    const maxAttempts = this.config.maxRetries;

    for (let tryIdx = 1; tryIdx <= maxAttempts; tryIdx += 1) {
      try {
        const info = await this.transporter.sendMail({
          from: this.config.emailFrom,
          to: recipientEmail,
          subject,
          html,
          text,
        });

        const accepted = Array.isArray(info?.accepted) ? info.accepted : [];
        if (accepted.length === 0) {
          throw new Error("SMTP relay returned zero accepted recipients.");
        }

        const nowIso = new Date().toISOString();
        await ref.set(
          {
            status: "sent",
            acceptedBySmtp: true,
            smtpMessageId: info.messageId || null,
            deliveryNote:
              "Accepted by Gmail SMTP relay; does not guarantee final inbox placement.",
            lastError: null,
            retryable: false,
            lockExpiresAt: null,
            sentAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await notifRef.set({
          notificationId: deliveryKey,
          userId: metadata.userId || null,
          subscriberId: metadata.subscriberId || null,
          vacancyId: metadata.recordId || deliveryKey,
          vacancyTitle: metadata.recordTitle || subject,
          channel: "email",
          notificationType: metadata.alertType || "new_vacancy",
          deliveryStatus: "delivered",
          sentAt: nowIso,
        });
        return { status: "sent", messageId: info.messageId || null };
      } catch (err) {
        lastError = err;
        if (isGmailSafetyStopError(err)) {
          this.safetyHalted = true;
          this.safetyReason = sanitizeSmtpError(err, this.config);
          break;
        }
        if (isTransientSmtpError(err) && tryIdx < maxAttempts) {
          await this.sleep(1000 * tryIdx);
          continue;
        }
        break;
      }
    }

    const sanitized = sanitizeSmtpError(lastError, this.config);
    const retryable = !this.safetyHalted && isTransientSmtpError(lastError);
    const nowIso = new Date().toISOString();

    await ref.set(
      {
        status: "failed",
        acceptedBySmtp: false,
        lastError: sanitized,
        retryable,
        lockExpiresAt: null,
        failedAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    await notifRef.set({
      notificationId: deliveryKey,
      userId: metadata.userId || null,
      subscriberId: metadata.subscriberId || null,
      vacancyId: metadata.recordId || deliveryKey,
      vacancyTitle: metadata.recordTitle || subject,
      channel: "email",
      notificationType: metadata.alertType || "new_vacancy",
      deliveryStatus: "failed",
      sentAt: nowIso,
    });
    return { status: "failed", error: sanitized, retryable };
  }

  async loadEligibleSubscribers() {
    const snap = await this.db
      .collection("subscriptions")
      .where("isActive", "==", true)
      .get();
    const out = [];
    for (const docSnap of snap.docs || []) {
      const data = docSnap.data ? docSnap.data() : {};
      if (isEmailSubscriberEligible(data)) {
        out.push({ id: docSnap.id, data });
      }
    }
    return out;
  }

  async dispatchAll({ mode = "all", referenceDate = new Date() } = {}) {
    const summary = {
      sent: 0,
      dry_run: 0,
      skipped: 0,
      failed: 0,
      halted: false,
      haltReason: null,
    };

    const subscribers = await this.loadEligibleSubscribers();
    let batchCount = 0;

    const recordResult = async (res) => {
      if (res.status === "sent") {
        summary.sent += 1;
        batchCount += 1;
        if (this.config.batchDelayMs > 0) {
          await this.sleep(this.config.batchDelayMs);
        }
      } else if (res.status === "dry_run") {
        summary.dry_run += 1;
      } else if (res.status === "skipped") {
        summary.skipped += 1;
      } else if (res.status === "failed") {
        summary.failed += 1;
      }
      if (this.safetyHalted) {
        summary.halted = true;
        summary.haltReason = this.safetyReason;
      }
    };

    // 1. Admin queue (test emails & failed message retries)
    if (mode === "all" || mode === "admin-requests") {
      await this.processAdminRequests(recordResult);
    }

    // 2. Approved & published NEW VACANCIES
    if ((mode === "all" || mode === "vacancies") && !this.safetyHalted) {
      const vacSnap = await this.db
        .collection("vacancies")
        .where("verificationStatus", "==", "approved")
        .get();

      for (const docSnap of vacSnap.docs || []) {
        if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
        const vac = docSnap.data ? docSnap.data() : {};
        if (!vac.publishedAt) continue;

        for (const sub of subscribers) {
          if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
          if (!matchesEmailSubscription(vac, sub.data, "new_vacancy")) continue;

          const deliveryKey = `email_vac_${docSnap.id}_${sub.id}`;
          const rendered = renderAlertEmail({
            alertType: "new_vacancy",
            record: vac,
            recordId: docSnap.id,
            publicSiteUrl: this.config.publicSiteUrl,
          });

          const res = await this.sendWithLock({
            deliveryKey,
            recipientEmail: sub.data.email,
            ...rendered,
            metadata: {
              userId: sub.data.userId || sub.id,
              subscriberId: sub.id,
              recipientEmail: sub.data.email,
              recordId: docSnap.id,
              recordCollection: "vacancies",
              recordTitle: vac.titleEnglish || vac.titleNepali || docSnap.id,
              alertType: "new_vacancy",
              subject: rendered.subject,
            },
          });
          await recordResult(res);
        }
      }
    }

    // 3. Approved non-vacancy official NOTICES (exam schedule, centre, result, recommendation)
    if ((mode === "all" || mode === "notices") && !this.safetyHalted) {
      const noticeSnap = await this.db
        .collection("notices")
        .where("verificationStatus", "==", "approved")
        .get();

      for (const docSnap of noticeSnap.docs || []) {
        if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
        const notice = docSnap.data ? docSnap.data() : {};
        const alertType = resolveNoticeAlertType(notice);
        // Never re-send NEW_VACANCY notices from notices collection if they belong in vacancies,
        // and never send OTHER_NOTICE/UNCERTAIN chatter.
        if (!alertType || alertType === "new_vacancy") continue;

        for (const sub of subscribers) {
          if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
          if (!matchesEmailSubscription(notice, sub.data, alertType)) continue;

          const deliveryKey = `email_notice_${docSnap.id}_${sub.id}`;
          const rendered = renderAlertEmail({
            alertType,
            record: notice,
            recordId: docSnap.id,
            publicSiteUrl: this.config.publicSiteUrl,
          });

          const res = await this.sendWithLock({
            deliveryKey,
            recipientEmail: sub.data.email,
            ...rendered,
            metadata: {
              userId: sub.data.userId || sub.id,
              subscriberId: sub.id,
              recipientEmail: sub.data.email,
              recordId: docSnap.id,
              recordCollection: "notices",
              recordTitle: notice.title || notice.titleNepali || docSnap.id,
              alertType,
              subject: rendered.subject,
            },
          });
          await recordResult(res);
        }
      }
    }

    // 4. Configurable DEADLINE REMINDERS
    if ((mode === "all" || mode === "reminders") && !this.safetyHalted) {
      const vacSnap = await this.db
        .collection("vacancies")
        .where("verificationStatus", "==", "approved")
        .get();
      const todayUtc = Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate()
      );

      for (const docSnap of vacSnap.docs || []) {
        if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
        const vac = docSnap.data ? docSnap.data() : {};
        if (!vac.publishedAt || !vac.applicationDeadlineAD) continue;

        const dlMs = Date.parse(`${vac.applicationDeadlineAD}T00:00:00Z`);
        if (Number.isNaN(dlMs)) continue;
        const daysLeft = Math.round((dlMs - todayUtc) / 86400000);
        if (daysLeft < 0 || daysLeft > 14) continue;

        for (const sub of subscribers) {
          if (this.safetyHalted || batchCount >= this.config.maxBatchSize) break;
          if (!matchesEmailSubscription(vac, sub.data, "deadline_reminder")) continue;

          const windowDays = Number(sub.data.deadlineReminderDays || 7);
          if (daysLeft > windowDays || ![0, 1, 3, 7, 14].includes(daysLeft)) {
            continue;
          }

          const deliveryKey = `email_rem_${docSnap.id}_${daysLeft}d_${sub.id}`;
          const rendered = renderAlertEmail({
            alertType: "deadline_reminder",
            record: vac,
            recordId: docSnap.id,
            publicSiteUrl: this.config.publicSiteUrl,
            daysRemaining: daysLeft,
          });

          const res = await this.sendWithLock({
            deliveryKey,
            recipientEmail: sub.data.email,
            ...rendered,
            metadata: {
              userId: sub.data.userId || sub.id,
              subscriberId: sub.id,
              recipientEmail: sub.data.email,
              recordId: docSnap.id,
              recordCollection: "vacancies",
              recordTitle: vac.titleEnglish || vac.titleNepali || docSnap.id,
              alertType: "deadline_reminder",
              daysRemaining: daysLeft,
              subject: rendered.subject,
            },
          });
          await recordResult(res);
        }
      }
    }

    return summary;
  }

  async processAdminRequests(recordResult) {
    const reqSnap = await this.db
      .collection("email_admin_requests")
      .where("status", "==", "pending")
      .get();

    for (const docSnap of reqSnap.docs || []) {
      if (this.safetyHalted) break;
      const req = docSnap.data ? docSnap.data() : {};
      const nowIso = new Date().toISOString();

      if (req.requestType === "send_test_email" && req.targetEmail) {
        const rendered = buildTemplatePreview(
          req.templateKind || "new_vacancy",
          this.config.publicSiteUrl
        );
        const deliveryKey = `email_admin_test_${docSnap.id}`;
        const res = await this.sendWithLock({
          deliveryKey,
          recipientEmail: String(req.targetEmail).trim(),
          subject: `[TEST] ${rendered.subject}`,
          html: rendered.html,
          text: rendered.text,
          metadata: {
            userId: req.requestedByUid || null,
            subscriberId: "admin_test",
            recipientEmail: String(req.targetEmail).trim(),
            recordId: docSnap.id,
            recordCollection: "email_admin_requests",
            recordTitle: `[Admin Test] ${req.templateKind || "new_vacancy"}`,
            alertType: req.templateKind || "new_vacancy",
            subject: `[TEST] ${rendered.subject}`,
          },
        });
        await recordResult(res);
        await this.db
          .collection("email_admin_requests")
          .doc(docSnap.id)
          .set(
            {
              status:
                res.status === "sent"
                  ? "completed"
                  : res.status === "dry_run"
                    ? "dry_run"
                    : "failed",
              deliveryId: deliveryKey,
              error: res.error || null,
              processedAt: nowIso,
            },
            { merge: true }
          );
      } else if (req.requestType === "retry_delivery" && req.deliveryId) {
        const dSnap = await this.db
          .collection("email_deliveries")
          .doc(req.deliveryId)
          .get();
        if (!dSnap.exists) {
          await this.db
            .collection("email_admin_requests")
            .doc(docSnap.id)
            .set(
              { status: "failed", error: "Delivery record not found.", processedAt: nowIso },
              { merge: true }
            );
          continue;
        }
        const dData = dSnap.data();
        const recordSnap = await this.db
          .collection(dData.recordCollection || "vacancies")
          .doc(dData.recordId)
          .get();
        const record = recordSnap.exists ? recordSnap.data() : { titleEnglish: dData.recordTitle };
        const rendered = renderAlertEmail({
          alertType: dData.alertType || "new_vacancy",
          record,
          recordId: dData.recordId || req.deliveryId,
          publicSiteUrl: this.config.publicSiteUrl,
          daysRemaining: dData.daysRemaining ?? null,
        });

        const res = await this.sendWithLock({
          deliveryKey: req.deliveryId,
          recipientEmail: dData.recipientEmail,
          ...rendered,
          metadata: dData,
          forceRetry: true,
        });
        await recordResult(res);
        await this.db
          .collection("email_admin_requests")
          .doc(docSnap.id)
          .set(
            {
              status:
                res.status === "sent"
                  ? "completed"
                  : res.status === "dry_run"
                    ? "dry_run"
                    : "failed",
              error: res.error || null,
              processedAt: nowIso,
            },
            { merge: true }
          );
      }
    }
  }
}
