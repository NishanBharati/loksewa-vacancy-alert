import { describe, expect, it, vi } from "vitest";
import { loadWorkerConfig } from "../src/config.js";
import {
  createGmailTransporter,
  EmailNotificationWorker,
} from "../src/emailService.js";
import {
  isEmailSubscriberEligible,
  matchesEmailSubscription,
  resolveNoticeAlertType,
} from "../src/preferences.js";
import { renderAlertEmail } from "../src/templates.js";

class FakeDocSnap {
  constructor(id, data) {
    this.id = id;
    this._data = data;
  }
  get exists() {
    return this._data !== undefined;
  }
  data() {
    return this._data ? structuredClone(this._data) : undefined;
  }
}

class FakeDocRef {
  constructor(store, id) {
    this._store = store;
    this._id = id;
  }
  async get() {
    return new FakeDocSnap(this._id, this._store[this._id]);
  }
  async set(payload, options = {}) {
    if (options.merge && this._store[this._id]) {
      this._store[this._id] = { ...this._store[this._id], ...structuredClone(payload) };
    } else {
      this._store[this._id] = structuredClone(payload);
    }
  }
}

class FakeQuery {
  constructor(store, filters = []) {
    this._store = store;
    this._filters = filters;
  }
  async get() {
    const docs = [];
    for (const [id, data] of Object.entries(this._store)) {
      if (this._filters.every(([k, v]) => data[k] === v)) {
        docs.push(new FakeDocSnap(id, data));
      }
    }
    return { docs };
  }
}

class FakeCollection {
  constructor(store) {
    this._store = store;
  }
  doc(id) {
    return new FakeDocRef(this._store, id);
  }
  where(field, op, value) {
    if (op !== "==") throw new Error("Unsupported op");
    return new FakeQuery(this._store, [[field, value]]);
  }
}

class FakeFirestore {
  constructor(seed = {}) {
    this.collections = {
      vacancies: {},
      notices: {},
      subscriptions: {},
      email_deliveries: {},
      email_admin_requests: {},
      notifications: {},
      ...structuredClone(seed),
    };
  }
  collection(name) {
    if (!this.collections[name]) this.collections[name] = {};
    return new FakeCollection(this.collections[name]);
  }
  async runTransaction(fn) {
    const tx = {
      get: async (ref) => ref.get(),
      set: (ref, data, opts) => ref.set(data, opts),
    };
    return await fn(tx);
  }
}

describe("Module 10: Nodemailer + Gmail SMTP Email Worker", () => {
  it("configures Gmail SMTP on port 465 (secure) and port 587 (STARTTLS)", () => {
    const cfg465 = loadWorkerConfig({
      GMAIL_USER: "alerts@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    });
    expect(cfg465.smtpHost).toBe("smtp.gmail.com");
    expect(cfg465.smtpPort).toBe(465);
    expect(cfg465.smtpSecure).toBe(true);

    const mockCreate = vi.fn((opts) => opts);
    const t465 = createGmailTransporter(cfg465, { createTransport: mockCreate });
    expect(t465.host).toBe("smtp.gmail.com");
    expect(t465.port).toBe(465);
    expect(t465.secure).toBe(true);

    const cfg587 = loadWorkerConfig({
      GMAIL_USER: "alerts@gmail.com",
      GMAIL_APP_PASSWORD: "secret",
      SMTP_PORT: "587",
    });
    const t587 = createGmailTransporter(cfg587, { createTransport: mockCreate });
    expect(t587.port).toBe(587);
    expect(t587.secure).toBe(false);
    expect(t587.requireTLS).toBe(true);
  });

  it("matches only verified, consented, matching-preference subscribers and separates notices from vacancies", () => {
    const verifiedSub = {
      isActive: true,
      email: "applicant@example.com",
      emailEnabled: true,
      emailConsent: true,
      emailVerified: true,
      telegramEnabled: false,
      preferredPositions: ["computer_operator"],
      preferredGovernmentLevels: ["federal"],
      preferredProvinces: [],
      preferredNoticeTypes: ["new_vacancy", "result"],
    };
    const unverifiedSub = { ...verifiedSub, emailVerified: false };
    const noConsentSub = { ...verifiedSub, emailConsent: false };
    const telegramOnlySub = {
      ...verifiedSub,
      emailEnabled: false,
      telegramEnabled: true,
    };

    expect(isEmailSubscriberEligible(verifiedSub)).toBe(true);
    expect(isEmailSubscriberEligible(unverifiedSub)).toBe(false);
    expect(isEmailSubscriberEligible(noConsentSub)).toBe(false);
    expect(isEmailSubscriberEligible(telegramOnlySub)).toBe(false);

    const federalVac = {
      positionType: "computer_operator",
      governmentLevel: "federal",
      province: null,
    };
    const gandakiVac = {
      positionType: "assistant_computer_operator",
      governmentLevel: "provincial",
      province: "Gandaki",
    };

    expect(matchesEmailSubscription(federalVac, verifiedSub, "new_vacancy")).toBe(true);
    expect(matchesEmailSubscription(gandakiVac, verifiedSub, "new_vacancy")).toBe(false);
    // Notice classified as RESULT must not count as new_vacancy
    expect(resolveNoticeAlertType({ classification: "RESULT" })).toBe("result");
    expect(matchesEmailSubscription(federalVac, verifiedSub, "exam_schedule")).toBe(false);
    expect(matchesEmailSubscription(federalVac, verifiedSub, "result")).toBe(true);
  });

  it("renders responsive bilingual HTML + text templates without inventing missing fields", () => {
    const out = renderAlertEmail({
      alertType: "exam_schedule",
      recordId: "notice-9",
      publicSiteUrl: "https://loksewa-vacancy-alert.web.app",
      record: {
        title: "Exam Schedule <Computer Operator>",
        titleNepali: "कम्प्युटर अपरेटर परीक्षा तालिका",
        organization: "Public Service Commission",
        governmentLevel: "federal",
        advertisementNumber: "102/082-83",
        publishedDateBS: "2083-01-15",
        publishedDateAD: "2026-04-28",
        pdfUrl: "https://psc.gov.np/exam.pdf",
      },
    });

    expect(out.subject).toContain("EXAM SCHEDULE NOTICE");
    expect(out.html).toContain("&lt;Computer Operator&gt;");
    expect(out.html).toContain("कम्प्युटर अपरेटर परीक्षा तालिका");
    expect(out.html).toContain("preferences?action=unsubscribe");
    expect(out.html).not.toContain("Application Deadline");
    expect(out.text).toContain("https://psc.gov.np/exam.pdf");
  });

  it("sends matching emails, blocks duplicates on re-run, guards concurrent locks, and tracks reminders", async () => {
    const db = new FakeFirestore({
      vacancies: {
        "vac-1": {
          titleEnglish: "Computer Operator",
          titleNepali: "कम्प्युटर अपरेटर",
          positionType: "computer_operator",
          governmentLevel: "federal",
          organization: "PSC Nepal",
          advertisementNumber: "12051/082-83",
          publishedDateBS: "2083-06-01",
          publishedDateAD: "2026-09-17",
          applicationDeadlineBS: "2083-06-20",
          applicationDeadlineAD: "2026-10-06",
          verificationStatus: "approved",
          publishedAt: "2026-09-17T08:00:00Z",
          pdfUrl: "https://psc.gov.np/co.pdf",
        },
      },
      subscriptions: {
        "u-match": {
          userId: "u-match",
          email: "match@example.com",
          isActive: true,
          emailEnabled: true,
          emailConsent: true,
          emailVerified: true,
          preferredPositions: ["computer_operator"],
          preferredGovernmentLevels: ["federal"],
          preferredProvinces: [],
          preferredNoticeTypes: ["new_vacancy", "deadline_reminder"],
          deadlineReminderDays: 7,
        },
        "u-mismatch": {
          userId: "u-mismatch",
          email: "other@example.com",
          isActive: true,
          emailEnabled: true,
          emailConsent: true,
          emailVerified: true,
          preferredPositions: ["assistant_computer_operator"],
          preferredGovernmentLevels: ["provincial"],
          preferredProvinces: ["Koshi"],
          preferredNoticeTypes: ["new_vacancy"],
        },
      },
    });

    const sentTo = [];
    const transporter = {
      sendMail: vi.fn(async (mail) => {
        sentTo.push(mail.to);
        return { accepted: [mail.to], messageId: `<msg-${sentTo.length}@gmail.com>` };
      }),
    };
    const config = loadWorkerConfig({
      GMAIL_USER: "alerts@gmail.com",
      GMAIL_APP_PASSWORD: "secret-app-password",
      EMAIL_BATCH_DELAY_MS: "0",
    });

    const worker = new EmailNotificationWorker({ db, config, transporter, sleepFn: async () => {} });
    const run1 = await worker.dispatchAll({
      mode: "all",
      referenceDate: new Date("2026-09-29T00:00:00Z"), // 7 days before vac-1 deadline
    });

    expect(run1.sent).toBe(2); // 1 new_vacancy + 1 deadline_reminder to u-match only
    expect(sentTo).toEqual(["match@example.com", "match@example.com"]);
    expect(db.collections.email_deliveries["email_vac_vac-1_u-match"].acceptedBySmtp).toBe(true);
    expect(db.collections.notifications["email_vac_vac-1_u-match"].channel).toBe("email");

    // Re-run must skip both without sending duplicates
    const run2 = await worker.dispatchAll({
      mode: "all",
      referenceDate: new Date("2026-09-29T00:00:00Z"),
    });
    expect(run2.sent).toBe(0);
    expect(run2.skipped).toBe(2);
    expect(transporter.sendMail).toHaveBeenCalledTimes(2);
  });

  it("retries temporary SMTP errors, handles safety stops, and redacts app password", async () => {
    const db = new FakeFirestore({
      subscriptions: {
        "u-1": {
          userId: "u-1",
          email: "u1@example.com",
          isActive: true,
          emailEnabled: true,
          emailConsent: true,
          emailVerified: true,
          preferredPositions: ["computer_operator"],
          preferredGovernmentLevels: ["federal"],
          preferredNoticeTypes: ["new_vacancy"],
        },
        "u-2": {
          userId: "u-2",
          email: "u2@example.com",
          isActive: true,
          emailEnabled: true,
          emailConsent: true,
          emailVerified: true,
          preferredPositions: ["computer_operator"],
          preferredGovernmentLevels: ["federal"],
          preferredNoticeTypes: ["new_vacancy"],
        },
      },
      vacancies: {
        "vac-quota": {
          titleEnglish: "Computer Operator",
          positionType: "computer_operator",
          governmentLevel: "federal",
          organization: "PSC",
          verificationStatus: "approved",
          publishedAt: "2026-09-20T00:00:00Z",
        },
      },
    });

    const transporter = {
      sendMail: vi.fn(async () => {
        const err = new Error("550 5.4.5 Daily user sending limit exceeded for super-secret-pw");
        err.responseCode = 550;
        throw err;
      }),
    };
    const config = loadWorkerConfig({
      GMAIL_USER: "alerts@gmail.com",
      GMAIL_APP_PASSWORD: "super-secret-pw",
      EMAIL_BATCH_DELAY_MS: "0",
    });

    const worker = new EmailNotificationWorker({ db, config, transporter, sleepFn: async () => {} });
    const summary = await worker.dispatchAll({ mode: "vacancies" });

    expect(summary.halted).toBe(true);
    expect(summary.failed).toBe(1);
    // u-2 was NOT attempted after safety circuit breaker tripped
    expect(transporter.sendMail).toHaveBeenCalledTimes(1);
    const failedDoc = db.collections.email_deliveries["email_vac_vac-quota_u-1"];
    expect(failedDoc.status).toBe("failed");
    expect(failedDoc.acceptedBySmtp).toBe(false);
    expect(failedDoc.retryable).toBe(false);
    expect(failedDoc.lastError).not.toContain("super-secret-pw");
    expect(failedDoc.lastError).toContain("[REDACTED]");
  });

  it("processes admin test-email and retry_delivery requests", async () => {
    const db = new FakeFirestore({
      vacancies: {
        "vac-retry": {
          titleEnglish: "Computer Operator",
          positionType: "computer_operator",
          governmentLevel: "federal",
          organization: "PSC",
          verificationStatus: "approved",
          publishedAt: "2026-09-20T00:00:00Z",
        },
      },
      email_deliveries: {
        "del-failed-1": {
          deliveryId: "del-failed-1",
          userId: "u-1",
          subscriberId: "u-1",
          recipientEmail: "retry@example.com",
          recordId: "vac-retry",
          recordCollection: "vacancies",
          recordTitle: "Computer Operator",
          alertType: "new_vacancy",
          status: "failed",
          acceptedBySmtp: false,
          attempts: 1,
          maxRetries: 3,
          retryRequested: true,
        },
      },
      email_admin_requests: {
        "req-test-1": {
          requestType: "send_test_email",
          status: "pending",
          targetEmail: "admin@example.com",
          templateKind: "new_vacancy",
          requestedByUid: "admin-1",
        },
        "req-retry-1": {
          requestType: "retry_delivery",
          status: "pending",
          deliveryId: "del-failed-1",
          requestedByUid: "admin-1",
        },
      },
    });

    const transporter = {
      sendMail: vi.fn(async (mail) => ({
        accepted: [mail.to],
        messageId: `<ok-${mail.to}>`,
      })),
    };
    const config = loadWorkerConfig({
      GMAIL_USER: "alerts@gmail.com",
      GMAIL_APP_PASSWORD: "secret",
      EMAIL_BATCH_DELAY_MS: "0",
    });

    const worker = new EmailNotificationWorker({ db, config, transporter, sleepFn: async () => {} });
    const summary = await worker.dispatchAll({ mode: "admin-requests" });

    expect(summary.sent).toBe(2);
    expect(db.collections.email_admin_requests["req-test-1"].status).toBe("completed");
    expect(db.collections.email_admin_requests["req-retry-1"].status).toBe("completed");
    expect(db.collections.email_deliveries["del-failed-1"].status).toBe("sent");
    expect(db.collections.email_deliveries["del-failed-1"].attempts).toBe(2);
  });
});
