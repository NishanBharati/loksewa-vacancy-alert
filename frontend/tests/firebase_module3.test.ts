import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockDoc,
  mockCollection,
  mockGetDoc,
  mockGetDocs,
  mockSetDoc,
  mockUpdateDoc,
  mockQuery,
  mockWhere,
  mockOrderBy,
  mockLimit,
} = vi.hoisted(() => ({
  mockDoc: vi.fn((_db: unknown, col: string, id: string) => ({
    path: `${col}/${id}`,
    col,
    id,
  })),
  mockCollection: vi.fn((_db: unknown, col: string) => ({ col })),
  mockGetDoc: vi.fn(),
  mockGetDocs: vi.fn(),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
  mockQuery: vi.fn((colRef: unknown, ...constraints: unknown[]) => ({
    colRef,
    constraints,
  })),
  mockWhere: vi.fn((field: string, op: string, value: unknown) => ({
    type: "where",
    field,
    op,
    value,
  })),
  mockOrderBy: vi.fn((field: string, dir: string) => ({
    type: "orderBy",
    field,
    dir,
  })),
  mockLimit: vi.fn((n: number) => ({ type: "limit", n })),
}));

vi.mock("firebase/firestore", () => ({
  collection: mockCollection,
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  setDoc: mockSetDoc,
  updateDoc: mockUpdateDoc,
  query: mockQuery,
  where: mockWhere,
  orderBy: mockOrderBy,
  limit: mockLimit,
}));

import {
  ensureUserDocument,
  fetchPublishedVacancies,
  getUserPreferences,
  mapFirestoreVacancyToUi,
  moderateVacancyRecord,
  saveUserPreferences,
  updateUserProfileFields,
} from "../src/lib/firebase/firestore";
import type { Firestore } from "firebase/firestore";
import type { FirestoreVacancyDoc } from "../src/types/firestore";

const fakeDb = {} as Firestore;

describe("Module 3: Firestore user lifecycle, preferences, moderation & security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registration creates users/{uid} with role='user' and subscriptions/{uid}", async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    mockSetDoc.mockResolvedValue(undefined);

    const created = await ensureUserDocument(
      fakeDb,
      {
        uid: "user-123",
        email: "applicant@example.com",
        displayName: "Sita Sharma",
      },
      "Sita Sharma"
    );

    expect(created.uid).toBe("user-123");
    expect(created.role).toBe("user");
    expect(created.email).toBe("applicant@example.com");
    expect(created.preferredPositions).toEqual([
      "computer_operator",
      "assistant_computer_operator",
    ]);
    expect(created.preferredGovernmentLevels).toEqual([
      "federal",
      "provincial",
      "local",
    ]);
    expect(mockSetDoc).toHaveBeenCalledTimes(2);
    expect(mockSetDoc.mock.calls[0][0].path).toBe("users/user-123");
    expect(mockSetDoc.mock.calls[0][1].role).toBe("user");
    expect(mockSetDoc.mock.calls[1][0].path).toBe("subscriptions/user-123");
    expect(mockSetDoc.mock.calls[1][1].userId).toBe("user-123");
  });

  it("blocks client-side user role modification attempts", async () => {
    await expect(
      updateUserProfileFields(fakeDb, "user-123", {
        name: "Sita Sharma",
        role: "admin",
      })
    ).rejects.toThrow(/role, uid, and email cannot be changed/i);

    await expect(
      updateUserProfileFields(fakeDb, "user-123", {
        uid: "another-uid",
      })
    ).rejects.toThrow(/Unauthorized field modification/i);

    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it("updates only permitted profile fields on users/{uid}", async () => {
    mockUpdateDoc.mockResolvedValueOnce(undefined);

    await updateUserProfileFields(fakeDb, "user-123", {
      name: "  Sita Sharma Updated ",
      telegramChatId: "@sita_loksewa",
      telegramEnabled: true,
    });

    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    const [ref, payload] = mockUpdateDoc.mock.calls[0];
    expect(ref.path).toBe("users/user-123");
    expect(payload.name).toBe("Sita Sharma Updated");
    expect(payload.telegramChatId).toBe("@sita_loksewa");
    expect(payload.telegramEnabled).toBe(true);
    expect("role" in payload).toBe(false);
  });

  it("saves and reads user alert preferences across users and subscriptions", async () => {
    mockGetDoc
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ role: "user" }) })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ createdAt: "2026-12-01T00:00:00.000Z" }),
      });
    mockUpdateDoc.mockResolvedValueOnce(undefined);
    mockSetDoc.mockResolvedValueOnce(undefined);

    await saveUserPreferences(
      fakeDb,
      { uid: "user-123", email: "applicant@example.com", displayName: "Sita" },
      {
        telegram_enabled: true,
        telegram_username: "123456789",
        email_digest_enabled: false,
        positions: ["computer_operator"],
        government_levels: ["federal", "provincial"],
        provinces: ["Bagmati Province", "Gandaki Province"],
        deadline_reminder_days: 3,
      }
    );

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/user-123" }),
      expect.objectContaining({
        preferredPositions: ["computer_operator"],
        preferredGovernmentLevels: ["federal", "provincial"],
        preferredProvinces: ["Bagmati Province", "Gandaki Province"],
        telegramChatId: "123456789",
        telegramEnabled: true,
      })
    );

    const userUpdatePayload = mockUpdateDoc.mock.calls[0][1];
    expect("role" in userUpdatePayload).toBe(false);

    mockGetDoc
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          preferredPositions: ["computer_operator"],
          preferredGovernmentLevels: ["federal", "provincial"],
          preferredProvinces: ["Bagmati Province", "Gandaki Province"],
          telegramChatId: "123456789",
          telegramEnabled: true,
        }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          preferredPositions: ["computer_operator"],
          preferredGovernmentLevels: ["federal", "provincial"],
          preferredProvinces: ["Bagmati Province", "Gandaki Province"],
          telegramChatId: "123456789",
          telegramEnabled: true,
          emailDigestEnabled: false,
          deadlineReminderDays: 3,
        }),
      });

    const loaded = await getUserPreferences(fakeDb, "user-123");
    expect(loaded.positions).toEqual(["computer_operator"]);
    expect(loaded.government_levels).toEqual(["federal", "provincial"]);
    expect(loaded.provinces).toEqual(["Bagmati Province", "Gandaki Province"]);
    expect(loaded.deadline_reminder_days).toBe(3);
  });

  it("queries only approved and published vacancies and maps schema cleanly", async () => {
    const sampleDoc: FirestoreVacancyDoc = {
      titleNepali: "कम्प्युटर अपरेटर विज्ञापन",
      titleEnglish: "Computer Operator Vacancy",
      positionType: "computer_operator",
      governmentLevel: "federal",
      province: null,
      district: null,
      municipality: null,
      organization: "Public Service Commission",
      organizationNepali: "लोक सेवा आयोग",
      advertisementNumber: "16701/083-84",
      service: "Miscellaneous",
      group: "Computer",
      totalVacancies: 12,
      publishedDateBS: "2083-08-16",
      publishedDateAD: "2026-12-02",
      applicationDeadlineBS: "2083-09-07",
      applicationDeadlineAD: "2026-12-23",
      doubleFeeDeadlineBS: "2083-09-14",
      doubleFeeDeadlineAD: "2026-12-30",
      originalSourceUrl: "https://psc.gov.np/notice/1",
      pdfUrl: "https://psc.gov.np/notice/1.pdf",
      extractedDetails: {
        qualificationsEnglish: ["+2 in Computer Science or 3-month training"],
      },
      verificationStatus: "approved",
      publishedAt: "2026-12-02T03:00:00.000Z",
      createdAt: "2026-12-02T02:00:00.000Z",
      updatedAt: "2026-12-02T03:00:00.000Z",
    };

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: "vac-1", data: () => sampleDoc }],
    });

    const list = await fetchPublishedVacancies(fakeDb);
    expect(mockWhere).toHaveBeenCalledWith("verificationStatus", "==", "approved");
    expect(mockWhere).toHaveBeenCalledWith("publishedAt", "!=", null);
    expect(list).toHaveLength(1);
    expect(list[0].verification_status).toBe("verified");
    expect(list[0].is_sample).toBe(false);
    expect(list[0].number_of_positions).toBe(12);

    const mapped = mapFirestoreVacancyToUi("vac-1", sampleDoc);
    expect(mapped.service_group).toBe("Miscellaneous / Computer");
  });

  it("writes vacancy moderation status and admin_reviews audit entry", async () => {
    mockUpdateDoc.mockResolvedValueOnce(undefined);
    mockSetDoc.mockResolvedValueOnce(undefined);

    await moderateVacancyRecord(fakeDb, {
      vacancyId: "vac-99",
      decision: "approve",
      previousStatus: "pending_review",
      reviewerUid: "admin-uid-1",
      reviewerEmail: "admin@example.com",
      notes: "Verified against official PDF",
    });

    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "vacancies/vac-99" }),
      expect.objectContaining({
        verificationStatus: "approved",
      })
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ col: "admin_reviews" }),
      expect.objectContaining({
        targetCollection: "vacancies",
        targetId: "vac-99",
        action: "approve",
        previousStatus: "pending",
        newStatus: "approved",
        reviewerUid: "admin-uid-1",
      })
    );
  });

  it("enforces strict security rules and composite indexes in firebase config files", () => {
    const rules = readFileSync(
      resolve(__dirname, "../../firebase/firestore.rules"),
      "utf-8"
    );
    expect(rules).toContain("request.resource.data.role == 'user'");
    expect(rules).toContain("request.resource.data.role == resource.data.role");
    expect(rules).toContain("resource.data.verificationStatus == 'approved'");
    expect(rules).toContain("resource.data.publishedAt != null");
    expect(rules).toContain("match /admin_reviews/{reviewId}");
    expect(rules).toContain("match /crawler_logs/{logId}");
    expect(rules).toContain("match /admins/{uid}");
    expect(rules).toContain("allow write: if false;");

    const indexesJson = JSON.parse(
      readFileSync(
        resolve(__dirname, "../../firebase/firestore.indexes.json"),
        "utf-8"
      )
    ) as { indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string }> }> };

    const indexedFields = new Set(
      indexesJson.indexes
        .filter((i) => i.collectionGroup === "vacancies")
        .flatMap((i) => i.fields.map((f) => f.fieldPath))
    );

    for (const requiredField of [
      "verificationStatus",
      "governmentLevel",
      "positionType",
      "province",
      "publishedDateAD",
      "applicationDeadlineAD",
    ]) {
      expect(indexedFields.has(requiredField)).toBe(true);
    }
  });
});
