import {
  doc,
  setDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import type {
  FirestoreAdminReviewDoc,
  FirestoreNoticeDoc,
  FirestoreSourceDoc,
  FirestoreVacancyDoc,
  NoticeClassificationType,
  WorkflowStatus,
} from "@/types/firestore";
import type { GovernmentLevel, TargetPosition } from "@/types/vacancy";

export interface AdminActor {
  uid: string;
  email: string;
}

export interface PendingNoticeFilterState {
  query: string;
  governmentLevel: GovernmentLevel | "all";
  province: string;
  processingStatus: string;
  verificationStatus: string;
  classification: string;
}

export const DEFAULT_PENDING_FILTERS: PendingNoticeFilterState = {
  query: "",
  governmentLevel: "all",
  province: "",
  processingStatus: "all",
  verificationStatus: "all",
  classification: "all",
};

export interface ManualVacancyFormInput {
  titleNepali: string;
  titleEnglish: string;
  positionType: TargetPosition;
  governmentLevel: GovernmentLevel;
  province: string;
  district: string;
  municipality: string;
  organization: string;
  advertisementNumber: string;
  service: string;
  group: string;
  totalVacancies: number;
  publishedDateBS: string;
  publishedDateAD: string;
  applicationDeadlineBS: string;
  applicationDeadlineAD: string;
  doubleFeeDeadlineBS: string;
  doubleFeeDeadlineAD: string;
  originalSourceUrl: string;
  pdfUrl: string;
  qualifications: string;
}

export interface ManualNoticeFormInput {
  title: string;
  noticeType: string;
  governmentLevel: GovernmentLevel;
  province: string;
  organization: string;
  advertisementNumber: string;
  publishedDateBS: string;
  publishedDateAD: string;
  sourceUrl: string;
  pdfUrl: string;
  extractedText: string;
}

export interface SourceFormInput {
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  noticePageUrl: string;
  governmentLevel: GovernmentLevel;
  province: string;
  crawlerType: string;
  monitoringInterval: number;
  enabled: boolean;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function validateManualVacancyForm(
  input: ManualVacancyFormInput
): string[] {
  const errors: string[] = [];
  if (!input.titleEnglish.trim() && !input.titleNepali.trim()) {
    errors.push("Enter at least a Nepali or English vacancy title.");
  }
  if (!input.organization.trim()) {
    errors.push("Recruiting organization is required.");
  }
  if (!input.advertisementNumber.trim()) {
    errors.push("Advertisement number is required.");
  }
  if (!Number.isFinite(input.totalVacancies) || input.totalVacancies < 1) {
    errors.push("Total vacancies must be at least 1.");
  }
  if (
    (input.governmentLevel === "provincial" ||
      input.governmentLevel === "local") &&
    !input.province.trim()
  ) {
    errors.push("Province is required for provincial or local vacancies.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.publishedDateBS.trim())) {
    errors.push("Publication BS date must be in YYYY-MM-DD format.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.publishedDateAD.trim())) {
    errors.push("Publication AD date must be in YYYY-MM-DD format.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.applicationDeadlineBS.trim())) {
    errors.push("Application deadline BS date must be in YYYY-MM-DD format.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.applicationDeadlineAD.trim())) {
    errors.push("Application deadline AD date must be in YYYY-MM-DD format.");
  }
  if (!isValidHttpUrl(input.originalSourceUrl)) {
    errors.push("Official source URL must be a valid http(s) URL.");
  }
  if (!isValidHttpUrl(input.pdfUrl)) {
    errors.push("Official PDF URL must be a valid http(s) URL.");
  }
  return errors;
}

export function validateManualNoticeForm(
  input: ManualNoticeFormInput
): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push("Notice title is required.");
  if (!input.organization.trim()) errors.push("Organization is required.");
  if (!isValidHttpUrl(input.sourceUrl)) {
    errors.push("Official source URL must be a valid http(s) URL.");
  }
  if (!isValidHttpUrl(input.pdfUrl)) {
    errors.push("PDF URL must be a valid http(s) URL.");
  }
  return errors;
}

export function validateSourceForm(input: SourceFormInput): string[] {
  const errors: string[] = [];
  if (!input.sourceId.trim()) errors.push("Source ID is required.");
  if (!input.sourceName.trim()) errors.push("Source name is required.");
  if (!isValidHttpUrl(input.sourceUrl)) {
    errors.push("Source base URL must be a valid http(s) URL.");
  }
  if (!isValidHttpUrl(input.noticePageUrl)) {
    errors.push("Notice page URL must be a valid http(s) URL.");
  }
  if (!Number.isFinite(input.monitoringInterval) || input.monitoringInterval < 15) {
    errors.push("Monitoring interval must be at least 15 minutes.");
  }
  return errors;
}

export function filterPendingNotices(
  notices: FirestoreNoticeDoc[],
  filters: PendingNoticeFilterState
): FirestoreNoticeDoc[] {
  const q = filters.query.trim().toLowerCase();
  return notices.filter((n) => {
    const govLevel = n.employingGovernmentLevel ?? n.governmentLevel ?? "federal";
    if (
      filters.governmentLevel !== "all" &&
      govLevel !== filters.governmentLevel
    ) {
      return false;
    }
    if (filters.province && (n.province ?? "") !== filters.province) {
      return false;
    }
    if (
      filters.processingStatus !== "all" &&
      String(n.processingStatus).replace(" ", "_") !== filters.processingStatus
    ) {
      return false;
    }
    if (
      filters.verificationStatus !== "all" &&
      n.verificationStatus !== filters.verificationStatus
    ) {
      return false;
    }
    if (
      filters.classification !== "all" &&
      (n.classification ?? "UNCERTAIN") !== filters.classification
    ) {
      return false;
    }
    if (q) {
      const hay = [
        n.title,
        n.organization,
        n.advertisementNumber ?? "",
        n.extractedFields?.position_name_en ?? "",
        n.extractedFields?.position_name_np ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

async function writeAdminReview(
  db: Firestore,
  entry: Omit<FirestoreAdminReviewDoc, "reviewId" | "reviewedAt">
): Promise<void> {
  const now = new Date().toISOString();
  const reviewId = `${entry.targetId}_${entry.action}_${Date.now()}`;
  const payload: FirestoreAdminReviewDoc = {
    ...entry,
    reviewId,
    reviewedAt: now,
  };
  await setDoc(doc(db, "admin_reviews", reviewId), payload);
}

export async function approveNoticeAndPublishVacancy(
  db: Firestore,
  params: {
    notice: FirestoreNoticeDoc;
    reviewer: AdminActor;
    notes?: string;
  }
): Promise<string> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();
  const fields = params.notice.extractedFields ?? {};
  const targetPositions = fields.target_positions ?? [];
  const positionType: TargetPosition =
    targetPositions[0] === "assistant_computer_operator"
      ? "assistant_computer_operator"
      : "computer_operator";

  const vacancyId = params.notice.publishedVacancyId || `vac_${noticeId}`;
  const vacancyPayload: FirestoreVacancyDoc = {
    titleNepali: params.notice.titleNepali || params.notice.title,
    titleEnglish: fields.position_name_en || params.notice.title,
    positionType,
    governmentLevel:
      fields.employing_government_level ||
      params.notice.governmentLevel ||
      "federal",
    province: fields.province ?? params.notice.province ?? null,
    district: fields.district ?? null,
    municipality: fields.municipality ?? null,
    organization:
      fields.recruiting_organization || params.notice.organization,
    advertisementNumber:
      fields.advertisement_number ||
      params.notice.advertisementNumber ||
      "N/A",
    service: fields.service || "Miscellaneous",
    group: fields.group || "Computer",
    classOrLevel: fields.class_or_level ?? null,
    totalVacancies: fields.total_advertised_seats ?? 1,
    openSeats: fields.open_seats ?? null,
    inclusiveCategorySeats: fields.inclusive_category_seats ?? {},
    publishedDateBS:
      fields.publication_date?.bs ||
      params.notice.publishedDateBS ||
      "2083-01-01",
    publishedDateAD:
      fields.publication_date?.ad ||
      params.notice.publishedDateAD ||
      now.slice(0, 10),
    applicationDeadlineBS:
      fields.application_deadline?.bs || "2083-01-21",
    applicationDeadlineAD:
      fields.application_deadline?.ad || now.slice(0, 10),
    doubleFeeDeadlineBS: fields.double_fee_deadline?.bs ?? null,
    doubleFeeDeadlineAD: fields.double_fee_deadline?.ad ?? null,
    originalSourceUrl: params.notice.sourceUrl,
    pdfUrl: params.notice.pdfUrl,
    extractedDetails: {
      qualificationsEnglish: fields.qualification_details ?? [],
      rawTextExcerpt: (params.notice.extractedText || "").slice(0, 1000),
    },
    verificationStatus: "approved",
    workflowStatus: "PUBLISHED",
    publishedAt: now,
    noticeId,
    sourceId: params.notice.sourceId,
    contentHash: params.notice.documentHash,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, "vacancies", vacancyId), vacancyPayload);
  await updateDoc(doc(db, "notices", noticeId), {
    processingStatus: "PUBLISHED" satisfies WorkflowStatus,
    verificationStatus: "approved",
    publishedVacancyId: vacancyId,
    updatedAt: now,
  });
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "approve",
    previousStatus: String(params.notice.processingStatus),
    newStatus: "PUBLISHED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || `Approved and published vacancy ${vacancyId}`,
    changes: { publishedVacancyId: vacancyId },
  });
  return vacancyId;
}

export async function rejectDetectedNotice(
  db: Firestore,
  params: { notice: FirestoreNoticeDoc; reviewer: AdminActor; notes?: string }
): Promise<void> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();

  await updateDoc(doc(db, "notices", noticeId), {
    processingStatus: "REJECTED" satisfies WorkflowStatus,
    verificationStatus: "rejected",
    updatedAt: now,
  });
  if (params.notice.publishedVacancyId) {
    await updateDoc(
      doc(db, "vacancies", params.notice.publishedVacancyId),
      {
        verificationStatus: "rejected",
        workflowStatus: "REJECTED",
        publishedAt: null,
        updatedAt: now,
      }
    );
  }
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "reject",
    previousStatus: String(params.notice.processingStatus),
    newStatus: "REJECTED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || "Rejected during admin review",
  });
}

export async function saveEditedNoticeFields(
  db: Firestore,
  params: {
    notice: FirestoreNoticeDoc;
    updates: Partial<FirestoreNoticeDoc>;
    reviewer: AdminActor;
    notes?: string;
  }
): Promise<void> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();
  const payload = { ...params.updates, updatedAt: now };

  await updateDoc(doc(db, "notices", noticeId), payload);
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "edit",
    previousStatus: String(params.notice.processingStatus),
    newStatus: String(params.notice.processingStatus),
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || "Edited extracted fields / added missing details",
    changes: payload,
  });
}

export async function reclassifyDetectedNotice(
  db: Firestore,
  params: {
    notice: FirestoreNoticeDoc;
    nextClassification: NoticeClassificationType;
    reviewer: AdminActor;
    notes?: string;
  }
): Promise<void> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();

  await updateDoc(doc(db, "notices", noticeId), {
    classification: params.nextClassification,
    processingStatus: "CLASSIFIED" satisfies WorkflowStatus,
    updatedAt: now,
  });
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "reclassify",
    previousStatus: params.notice.classification ?? "UNCERTAIN",
    newStatus: params.nextClassification,
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || `Reclassified to ${params.nextClassification}`,
  });
}

export async function markDetectedNoticeDuplicate(
  db: Firestore,
  params: {
    notice: FirestoreNoticeDoc;
    duplicateOf: string;
    reviewer: AdminActor;
    notes?: string;
  }
): Promise<void> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();

  await updateDoc(doc(db, "notices", noticeId), {
    duplicateStatus: "EXACT_DUPLICATE",
    duplicateOf: params.duplicateOf.trim(),
    processingStatus: "REJECTED" satisfies WorkflowStatus,
    verificationStatus: "rejected",
    updatedAt: now,
  });
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "mark_duplicate",
    previousStatus: String(params.notice.processingStatus),
    newStatus: "REJECTED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || `Marked as duplicate of ${params.duplicateOf}`,
    changes: { duplicateOf: params.duplicateOf },
  });
}

export async function requestNoticeReprocessing(
  db: Firestore,
  params: { notice: FirestoreNoticeDoc; reviewer: AdminActor; notes?: string }
): Promise<void> {
  const noticeId = params.notice.id ?? params.notice.noticeId ?? "";
  if (!noticeId) throw new Error("Missing notice ID.");
  const now = new Date().toISOString();

  await updateDoc(doc(db, "notices", noticeId), {
    processingStatus: "DISCOVERED" satisfies WorkflowStatus,
    reprocessRequested: true,
    updatedAt: now,
  });
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "request_reprocess",
    previousStatus: String(params.notice.processingStatus),
    newStatus: "DISCOVERED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: params.notes || "Requested backend reprocessing",
  });
}

export async function createManualVacancy(
  db: Firestore,
  params: {
    input: ManualVacancyFormInput;
    publishImmediately: boolean;
    reviewer: AdminActor;
  }
): Promise<string> {
  const errors = validateManualVacancyForm(params.input);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const now = new Date().toISOString();
  const vacancyId = `manual_${Date.now()}`;
  const workflow: WorkflowStatus = params.publishImmediately
    ? "PUBLISHED"
    : "PENDING_REVIEW";

  const payload: FirestoreVacancyDoc = {
    titleNepali:
      params.input.titleNepali.trim() || params.input.titleEnglish.trim(),
    titleEnglish:
      params.input.titleEnglish.trim() || params.input.titleNepali.trim(),
    positionType: params.input.positionType,
    governmentLevel: params.input.governmentLevel,
    province: params.input.province.trim() || null,
    district: params.input.district.trim() || null,
    municipality: params.input.municipality.trim() || null,
    organization: params.input.organization.trim(),
    advertisementNumber: params.input.advertisementNumber.trim(),
    service: params.input.service.trim() || "Miscellaneous",
    group: params.input.group.trim() || "Computer",
    totalVacancies: Number(params.input.totalVacancies),
    publishedDateBS: params.input.publishedDateBS.trim(),
    publishedDateAD: params.input.publishedDateAD.trim(),
    applicationDeadlineBS: params.input.applicationDeadlineBS.trim(),
    applicationDeadlineAD: params.input.applicationDeadlineAD.trim(),
    doubleFeeDeadlineBS: params.input.doubleFeeDeadlineBS.trim() || null,
    doubleFeeDeadlineAD: params.input.doubleFeeDeadlineAD.trim() || null,
    originalSourceUrl: params.input.originalSourceUrl.trim(),
    pdfUrl: params.input.pdfUrl.trim(),
    extractedDetails: {
      qualificationsEnglish: params.input.qualifications
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    },
    verificationStatus: params.publishImmediately ? "approved" : "pending",
    workflowStatus: workflow,
    publishedAt: params.publishImmediately ? now : null,
    sourceId: "manual_admin_entry",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, "vacancies", vacancyId), payload);
  await writeAdminReview(db, {
    targetCollection: "vacancies",
    targetId: vacancyId,
    action: "manual_create",
    previousStatus: "NONE",
    newStatus: workflow,
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: "Manual vacancy entry created by admin",
  });
  return vacancyId;
}

export async function createManualNotice(
  db: Firestore,
  params: { input: ManualNoticeFormInput; reviewer: AdminActor }
): Promise<string> {
  const errors = validateManualNoticeForm(params.input);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const now = new Date().toISOString();
  const noticeId = `manual_notice_${Date.now()}`;
  const payload: FirestoreNoticeDoc = {
    noticeId,
    sourceId: "manual_admin_upload",
    title: params.input.title.trim(),
    noticeType: params.input.noticeType,
    classification:
      params.input.noticeType === "advertisement"
        ? "NEW_VACANCY"
        : "OTHER_NOTICE",
    governmentLevel: params.input.governmentLevel,
    employingGovernmentLevel: params.input.governmentLevel,
    province: params.input.province.trim() || null,
    organization: params.input.organization.trim(),
    advertisementNumber: params.input.advertisementNumber.trim() || null,
    publishedDateBS: params.input.publishedDateBS.trim() || null,
    publishedDateAD: params.input.publishedDateAD.trim() || null,
    sourceUrl: params.input.sourceUrl.trim(),
    pdfUrl: params.input.pdfUrl.trim(),
    documentHash: `manual_${Date.now()}`,
    detectedKeywords: [],
    extractedText: params.input.extractedText.trim(),
    processingStatus: "PENDING_REVIEW",
    verificationStatus: "pending",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, "notices", noticeId), payload);
  await writeAdminReview(db, {
    targetCollection: "notices",
    targetId: noticeId,
    action: "manual_create",
    previousStatus: "NONE",
    newStatus: "PENDING_REVIEW",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: "Manual official notice linked/uploaded by admin",
  });
  return noticeId;
}

export async function upsertOfficialSource(
  db: Firestore,
  params: { input: SourceFormInput; reviewer: AdminActor }
): Promise<void> {
  const errors = validateSourceForm(params.input);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const id = params.input.sourceId.trim();
  const payload: Partial<FirestoreSourceDoc> = {
    sourceName: params.input.sourceName.trim(),
    sourceUrl: params.input.sourceUrl.trim(),
    noticePageUrl: params.input.noticePageUrl.trim(),
    governmentLevel: params.input.governmentLevel,
    province: params.input.province.trim() || null,
    crawlerType: params.input.crawlerType.trim() || "custom_portal",
    monitoringInterval: Number(params.input.monitoringInterval),
    enabled: params.input.enabled,
  };

  await setDoc(doc(db, "sources", id), payload, { merge: true });
  await writeAdminReview(db, {
    targetCollection: "sources",
    targetId: id,
    action: "source_update",
    previousStatus: "CONFIGURED",
    newStatus: params.input.enabled ? "ENABLED" : "DISABLED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: `Saved source ${params.input.sourceName}`,
    changes: payload,
  });
}

export async function toggleSourceEnabled(
  db: Firestore,
  params: { sourceId: string; enabled: boolean; reviewer: AdminActor }
): Promise<void> {
  await updateDoc(doc(db, "sources", params.sourceId), {
    enabled: params.enabled,
  });
  await writeAdminReview(db, {
    targetCollection: "sources",
    targetId: params.sourceId,
    action: "source_update",
    previousStatus: params.enabled ? "DISABLED" : "ENABLED",
    newStatus: params.enabled ? "ENABLED" : "DISABLED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: `Source ${params.enabled ? "enabled" : "disabled"}`,
  });
}

export async function triggerSecureManualSourceCheck(
  db: Firestore,
  params: { sourceId: string; reviewer: AdminActor }
): Promise<string> {
  const now = new Date().toISOString();
  const reqId = `chk_${params.sourceId}_${Date.now()}`;
  await setDoc(doc(db, "source_check_requests", reqId), {
    requestId: reqId,
    sourceId: params.sourceId,
    requestedByUid: params.reviewer.uid,
    requestedByEmail: params.reviewer.email,
    status: "queued",
    requestedAt: now,
  });
  await updateDoc(doc(db, "sources", params.sourceId), {
    checkRequestedAt: now,
    checkRequestedBy: params.reviewer.email,
  });
  await writeAdminReview(db, {
    targetCollection: "sources",
    targetId: params.sourceId,
    action: "trigger_check",
    previousStatus: "IDLE",
    newStatus: "CHECK_QUEUED",
    reviewerUid: params.reviewer.uid,
    reviewerEmail: params.reviewer.email,
    notes: `Queued secure backend check (${reqId})`,
  });
  return reqId;
}
