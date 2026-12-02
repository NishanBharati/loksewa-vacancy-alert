import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDoc, mockGetDoc, mockSetDoc, mockUpdateDoc } = vi.hoisted(() => ({
  mockDoc: vi.fn((_db: unknown, col: string, id: string) => ({
    path: `${col}/${id}`,
    col,
    id,
  })),
  mockGetDoc: vi.fn(),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: vi.fn(),
  setDoc: mockSetDoc,
  updateDoc: mockUpdateDoc,
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
}));

import {
  DEFAULT_USER_PREFERENCES,
  queueAdminTestEmail,
  queueEmailDeliveryRetry,
  saveUserPreferences,
  unsubscribeEmailAlerts,
} from "../src/lib/firebase/firestore";
import type { Firestore } from "firebase/firestore";

const fakeDb = {} as Firestore;

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

describe("Module 10: Email preferences, unsubscribe, admin queue & security hygiene", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoc.mockResolvedValue({ exists: () => true, data: () => ({ createdAt: "2026-01-01" }) });
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
  });

  it("saveUserPreferences persists independent emailConsent, emailVerified, notice_types, and emailEnabled", async () => {
    await saveUserPreferences(
      fakeDb,
      {
        uid: "u-email-1",
        email: "verified@example.com",
        displayName: "Applicant",
        emailVerified: true,
      },
      {
        ...DEFAULT_USER_PREFERENCES,
        telegram_enabled: false,
        email_enabled: true,
        email_digest_enabled: true,
        email_consent: true,
        notice_types: ["new_vacancy", "result"],
      }
    );

    const subPayload = mockSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(subPayload.emailEnabled).toBe(true);
    expect(subPayload.emailConsent).toBe(true);
    expect(subPayload.emailVerified).toBe(true);
    expect(subPayload.telegramEnabled).toBe(false);
    expect(subPayload.preferredNoticeTypes).toEqual(["new_vacancy", "result"]);
    expect(subPayload.isActive).toBe(true);
  });

  it("unsubscribeEmailAlerts disables email only while keeping Telegram subscription active", async () => {
    await unsubscribeEmailAlerts(
      fakeDb,
      { uid: "u-both", email: "both@example.com", displayName: "User" },
      true
    );

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/u-both" }),
      expect.objectContaining({ emailEnabled: false, emailConsent: false })
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "subscriptions/u-both" }),
      expect.objectContaining({
        emailEnabled: false,
        emailConsent: false,
        isActive: true,
      }),
      { merge: true }
    );
  });

  it("queues admin test emails and delivery retries into Firestore collections", async () => {
    const testReqId = await queueAdminTestEmail(fakeDb, {
      targetEmail: "qa@example.com",
      templateKind: "new_vacancy",
      adminUid: "admin-1",
      adminEmail: "admin@example.com",
    });
    expect(testReqId).toMatch(/^test_/);
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: `email_admin_requests/${testReqId}` }),
      expect.objectContaining({
        requestType: "send_test_email",
        targetEmail: "qa@example.com",
        status: "pending",
      })
    );

    const retryReqId = await queueEmailDeliveryRetry(fakeDb, {
      deliveryId: "del-1",
      adminUid: "admin-1",
      adminEmail: "admin@example.com",
    });
    expect(retryReqId).toContain("del-1");
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "email_deliveries/del-1" }),
      expect.objectContaining({ retryRequested: true })
    );
  });

  it("keeps Gmail SMTP secrets out of frontend/src and enforces rules on email collections", () => {
    const srcFiles = walkFiles(resolve(__dirname, "../src"));
    for (const file of srcFiles) {
      const content = readFileSync(file, "utf-8");
      expect(content).not.toContain("GMAIL_APP_PASSWORD");
      expect(content).not.toContain("GMAIL_USER");
      expect(content).not.toContain("nodemailer");
    }

    const rules = readFileSync(resolve(__dirname, "../../firebase/firestore.rules"), "utf-8");
    expect(rules).toContain("match /email_deliveries/{deliveryId}");
    expect(rules).toContain("match /email_admin_requests/{requestId}");
    expect(rules).toContain("'emailEnabled'");
    expect(rules).toContain("'emailConsent'");
    expect(rules).toContain("'emailVerified'");
  });
});
