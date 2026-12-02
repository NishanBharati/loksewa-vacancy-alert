import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDoc, mockSetDoc, mockUpdateDoc } = vi.hoisted(() => ({
  mockDoc: vi.fn((_db: unknown, col: string, id: string) => ({
    path: `${col}/${id}`,
    col,
    id,
  })),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  doc: mockDoc,
  setDoc: mockSetDoc,
  updateDoc: mockUpdateDoc,
}));

import {
  approveNoticeAndPublishVacancy,
  createManualNotice,
  createManualVacancy,
  DEFAULT_PENDING_FILTERS,
  filterPendingNotices,
  markDetectedNoticeDuplicate,
  reclassifyDetectedNotice,
  rejectDetectedNotice,
  requestNoticeReprocessing,
  saveEditedNoticeFields,
  toggleSourceEnabled,
  triggerSecureManualSourceCheck,
  upsertOfficialSource,
  validateManualVacancyForm,
} from "../src/lib/admin/adminActions";
import { resolveIsAdmin } from "../src/lib/firebase/authService";
import type { Firestore } from "firebase/firestore";
import type { FirestoreNoticeDoc } from "../src/types/firestore";

const fakeDb = {} as Firestore;
const reviewer = { uid: "admin-uid-1", email: "admin@example.com" };

const sampleNotice: FirestoreNoticeDoc = {
  id: "notice-101",
  noticeId: "notice-101",
  sourceId: "koshi_ppsc",
  title: "स्थानीय सरकारी सेवा कम्प्युटर अपरेटर विज्ञापन",
  noticeType: "advertisement",
  classification: "NEW_VACANCY",
  governmentLevel: "local",
  employingGovernmentLevel: "local",
  province: "Koshi Province",
  organization: "Province PSC Koshi",
  advertisementNumber: "7501/082-83",
  publishedDateBS: "2083-06-26",
  publishedDateAD: "2026-10-12",
  sourceUrl: "https://psc.koshi.gov.np/content/1731/",
  pdfUrl: "https://giwmscdnone.gov.np/media/pdf_upload/7501.pdf",
  documentHash: "hash101",
  detectedKeywords: ["computer_operator"],
  extractedText: "Computer Operator Level 5",
  extractedFields: {
    position_name_en: "Computer Operator",
    target_positions: ["computer_operator"],
    employing_government_level: "local",
    province: "Koshi Province",
    advertisement_number: "7501/082-83",
    total_advertised_seats: 5,
    publication_date: { bs: "2083-06-26", ad: "2026-10-12" },
    application_deadline: { bs: "2083-07-17", ad: "2026-11-03" },
  },
  processingStatus: "PENDING_REVIEW",
  verificationStatus: "pending",
  createdAt: "2026-12-02T01:00:00Z",
};

describe("Module 6: Admin Moderation, Manual Entry, Source Management & Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
  });

  it("filters pending review notices by search query, level, province, and status", () => {
    const res = filterPendingNotices([sampleNotice], {
      ...DEFAULT_PENDING_FILTERS,
      query: "7501",
      governmentLevel: "local",
      province: "Koshi Province",
      processingStatus: "PENDING_REVIEW",
    });
    expect(res).toHaveLength(1);

    const empty = filterPendingNotices([sampleNotice], {
      ...DEFAULT_PENDING_FILTERS,
      governmentLevel: "federal",
    });
    expect(empty).toHaveLength(0);
  });

  it("approves notice -> publishes vacancy -> logs audit entry", async () => {
    const vacId = await approveNoticeAndPublishVacancy(fakeDb, {
      notice: sampleNotice,
      reviewer,
      notes: "Verified PDF",
    });

    expect(vacId).toBe("vac_notice-101");
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "vacancies/vac_notice-101" }),
      expect.objectContaining({
        verificationStatus: "approved",
        workflowStatus: "PUBLISHED",
        governmentLevel: "local",
      })
    );
    expect(mockUpdateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "notices/notice-101" }),
      expect.objectContaining({
        processingStatus: "PUBLISHED",
        verificationStatus: "approved",
      })
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ col: "admin_reviews" }),
      expect.objectContaining({ action: "approve", newStatus: "PUBLISHED" })
    );
  });

  it("supports rejection, editing, reclassification, duplicate marking, and reprocessing", async () => {
    await saveEditedNoticeFields(fakeDb, {
      notice: sampleNotice,
      updates: { advertisementNumber: "7502/082-83" },
      reviewer,
    });
    await reclassifyDetectedNotice(fakeDb, {
      notice: sampleNotice,
      nextClassification: "EXAM_SCHEDULE",
      reviewer,
    });
    await requestNoticeReprocessing(fakeDb, {
      notice: sampleNotice,
      reviewer,
    });
    await markDetectedNoticeDuplicate(fakeDb, {
      notice: sampleNotice,
      duplicateOf: "notice-100",
      reviewer,
    });
    await rejectDetectedNotice(fakeDb, {
      notice: sampleNotice,
      reviewer,
      notes: "Expired",
    });

    expect(mockUpdateDoc).toHaveBeenCalledTimes(5);
    expect(mockSetDoc).toHaveBeenCalledTimes(5); // 5 admin_reviews audit records
  });

  it("validates and creates manual vacancies and notices", async () => {
    const invalidErrors = validateManualVacancyForm({
      titleNepali: "",
      titleEnglish: "",
      positionType: "computer_operator",
      governmentLevel: "provincial",
      province: "",
      district: "",
      municipality: "",
      organization: "",
      advertisementNumber: "",
      service: "",
      group: "",
      totalVacancies: 0,
      publishedDateBS: "bad",
      publishedDateAD: "bad",
      applicationDeadlineBS: "bad",
      applicationDeadlineAD: "bad",
      doubleFeeDeadlineBS: "",
      doubleFeeDeadlineAD: "",
      originalSourceUrl: "not-a-url",
      pdfUrl: "not-a-url",
      qualifications: "",
    });
    expect(invalidErrors.length).toBeGreaterThanOrEqual(7);

    const vacId = await createManualVacancy(fakeDb, {
      input: {
        titleNepali: "कम्प्युटर अपरेटर",
        titleEnglish: "Computer Operator",
        positionType: "computer_operator",
        governmentLevel: "federal",
        province: "",
        district: "",
        municipality: "",
        organization: "Public Service Commission",
        advertisementNumber: "16701/083-84",
        service: "Miscellaneous",
        group: "Computer",
        totalVacancies: 4,
        publishedDateBS: "2083-08-16",
        publishedDateAD: "2026-12-02",
        applicationDeadlineBS: "2083-09-07",
        applicationDeadlineAD: "2026-12-23",
        doubleFeeDeadlineBS: "",
        doubleFeeDeadlineAD: "",
        originalSourceUrl: "https://psc.gov.np/file/1",
        pdfUrl: "https://psc.gov.np/site_uploads/files/1.pdf",
        qualifications: "+2 with computer training",
      },
      publishImmediately: true,
      reviewer,
    });
    expect(vacId).toMatch(/^manual_/);

    const noticeId = await createManualNotice(fakeDb, {
      input: {
        title: "Manual Official Notice",
        noticeType: "advertisement",
        governmentLevel: "local",
        province: "Bagmati Province",
        organization: "Kathmandu Metro",
        advertisementNumber: "01/083-84",
        publishedDateBS: "2083-08-16",
        publishedDateAD: "2026-12-02",
        sourceUrl: "https://kathmandu.gov.np/notice/1",
        pdfUrl: "https://kathmandu.gov.np/notice/1.pdf",
        extractedText: "Computer Operator contract vacancy",
      },
      reviewer,
    });
    expect(noticeId).toMatch(/^manual_notice_/);
  });

  it("manages sources, toggles enabled state, and queues manual checks", async () => {
    await upsertOfficialSource(fakeDb, {
      input: {
        sourceId: "federal_psc",
        sourceName: "Federal PSC",
        sourceUrl: "https://psc.gov.np/",
        noticePageUrl: "https://psc.gov.np/front/notices",
        governmentLevel: "federal",
        province: "",
        crawlerType: "federal_psc_api",
        monitoringInterval: 180,
        enabled: true,
      },
      reviewer,
    });
    await toggleSourceEnabled(fakeDb, {
      sourceId: "federal_psc",
      enabled: false,
      reviewer,
    });
    const reqId = await triggerSecureManualSourceCheck(fakeDb, {
      sourceId: "federal_psc",
      reviewer,
    });

    expect(reqId).toMatch(/^chk_federal_psc_/);
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ col: "source_check_requests" }),
      expect.objectContaining({ sourceId: "federal_psc", status: "queued" })
    );
  });

  it("rejects unauthorized admin access and enforces rules on source_check_requests", async () => {
    const isAdmin = await resolveIsAdmin(
      {
        uid: "normal-user",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "user" } }),
      },
      null
    );
    expect(isAdmin).toBe(false);

    const rules = readFileSync(
      resolve(__dirname, "../../firebase/firestore.rules"),
      "utf-8"
    );
    expect(rules).toContain("match /source_check_requests/{requestId}");
    expect(rules).toContain("allow read, write: if isAdmin();");
  });
});
