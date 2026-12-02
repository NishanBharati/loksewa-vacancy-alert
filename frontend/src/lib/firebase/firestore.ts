import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import type {
  FirestoreAdminReviewDoc,
  FirestoreCrawlerLogDoc,
  FirestoreEmailAdminRequestDoc,
  FirestoreEmailDeliveryDoc,
  FirestoreNoticeDoc,
  FirestoreNotificationDoc,
  FirestoreSourceDoc,
  FirestoreSubscriptionDoc,
  FirestoreUserDoc,
  FirestoreVacancyDoc,
  FirestoreVerificationStatus,
} from "@/types/firestore";
import type {
  AdminUserRecord,
  CrawlRunRecord,
  EmailDeliveryRecord,
  GovernmentLevel,
  NoticeAlertType,
  NoticeCategory,
  NoticeRecord,
  NotificationHistoryRecord,
  NotificationPreferences,
  SourceRecord,
  TargetPosition,
  VacancyRecord,
  VerificationStatus,
} from "@/types/vacancy";

export const ALL_NOTICE_ALERT_TYPES: NoticeAlertType[] = [
  "new_vacancy",
  "exam_schedule",
  "exam_centre",
  "result",
  "recommendation",
  "deadline_reminder",
];

export const DEFAULT_USER_PREFERENCES: NotificationPreferences = {
  telegram_enabled: false,
  telegram_username: "",
  email_digest_enabled: false,
  email_enabled: false,
  email_consent: false,
  email_verified: false,
  notice_types: [...ALL_NOTICE_ALERT_TYPES],
  positions: ["computer_operator", "assistant_computer_operator"],
  government_levels: ["federal", "provincial", "local"],
  provinces: NEPAL_PROVINCES.map((p) => p.name_en),
  deadline_reminder_days: 7,
};

export function mapFirestoreStatusToUi(
  status: FirestoreVerificationStatus | VerificationStatus | string
): VerificationStatus {
  switch (status) {
    case "approved":
    case "verified":
      return "verified";
    case "rejected":
      return "rejected";
    case "archived":
      return "archived";
    default:
      return "pending_review";
  }
}

export function mapUiStatusToFirestore(
  status: VerificationStatus | FirestoreVerificationStatus
): FirestoreVerificationStatus {
  switch (status) {
    case "verified":
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "archived":
      return "archived";
    default:
      return "pending";
  }
}

export function mapFirestoreVacancyToUi(
  id: string,
  data: FirestoreVacancyDoc
): VacancyRecord {
  return {
    id,
    title_np: data.titleNepali,
    title_en: data.titleEnglish,
    published_date: {
      bs: data.publishedDateBS,
      ad: data.publishedDateAD,
    },
    government_level: data.governmentLevel,
    province: data.province ?? null,
    district: data.district ?? null,
    municipality: data.municipality ?? null,
    organization_np: data.organizationNepali ?? data.organization,
    organization_en: data.organization,
    advertisement_number: data.advertisementNumber,
    position:
      data.positionType === "assistant_computer_operator"
        ? "Assistant Computer Operator"
        : "Computer Operator",
    target_position: data.positionType,
    service_group: [data.service, data.group].filter(Boolean).join(" / "),
    number_of_positions: data.totalVacancies,
    application_deadline: {
      bs: data.applicationDeadlineBS,
      ad: data.applicationDeadlineAD,
    },
    double_fee_deadline:
      data.doubleFeeDeadlineBS && data.doubleFeeDeadlineAD
        ? {
            bs: data.doubleFeeDeadlineBS,
            ad: data.doubleFeeDeadlineAD,
          }
        : null,
    original_notice_url: data.originalSourceUrl,
    original_pdf_url: data.pdfUrl,
    verification_status: mapFirestoreStatusToUi(data.verificationStatus),
    source_id: data.sourceId ?? "firestore",
    content_hash: data.contentHash ?? id,
    created_at: data.createdAt,
    updated_at: data.updatedAt,
    qualifications_en: data.extractedDetails?.qualificationsEnglish,
    qualifications_np: data.extractedDetails?.qualificationsNepali,
    is_sample: false,
  };
}

export function mapFirestoreNoticeToUi(
  id: string,
  data: FirestoreNoticeDoc
): NoticeRecord {
  const validCategories: NoticeCategory[] = [
    "exam_schedule",
    "exam_center",
    "routine",
    "result",
    "recommendation",
  ];
  const category = validCategories.includes(data.noticeType as NoticeCategory)
    ? (data.noticeType as NoticeCategory)
    : "exam_schedule";

  return {
    id,
    title_np: data.titleNepali ?? data.title,
    title_en: data.title,
    category,
    government_level: data.governmentLevel ?? data.employingGovernmentLevel ?? "federal",
    province: data.province ?? null,
    organization_np: data.organizationNepali ?? data.organization,
    organization_en: data.organization,
    advertisement_number: data.advertisementNumber ?? "-",
    published_date: {
      bs: data.publishedDateBS ?? "",
      ad: data.publishedDateAD ?? data.createdAt.slice(0, 10),
    },
    original_notice_url: data.sourceUrl,
    original_pdf_url: data.pdfUrl,
    verification_status: mapFirestoreStatusToUi(data.verificationStatus),
    summary_en: data.extractedText || data.title,
    summary_np: data.extractedText || data.titleNepali || data.title,
    is_sample: false,
  };
}

export interface AuthUserLike {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified?: boolean;
}

/**
 * Ensures a `users/{uid}` document and matching `subscriptions/{uid}` document exist.
 * Self-created documents ALWAYS initialize `role: "user"`.
 */
export async function ensureUserDocument(
  db: Firestore,
  authUser: AuthUserLike,
  explicitName?: string
): Promise<FirestoreUserDoc> {
  const userRef = doc(db, "users", authUser.uid);
  const existing = await getDoc(userRef);
  if (existing.exists()) {
    return existing.data() as FirestoreUserDoc;
  }

  const now = new Date().toISOString();
  const safeEmail = (authUser.email ?? "").trim();
  const derivedName =
    explicitName?.trim() ||
    authUser.displayName?.trim() ||
    safeEmail.split("@")[0] ||
    "Subscriber";
  const emailVerified = Boolean(authUser.emailVerified);

  const newUserDoc: FirestoreUserDoc = {
    uid: authUser.uid,
    name: derivedName,
    email: safeEmail,
    role: "user",
    preferredPositions: [...DEFAULT_USER_PREFERENCES.positions],
    preferredGovernmentLevels: [...DEFAULT_USER_PREFERENCES.government_levels],
    preferredProvinces: [...DEFAULT_USER_PREFERENCES.provinces],
    preferredNoticeTypes: [...ALL_NOTICE_ALERT_TYPES],
    telegramChatId: "",
    telegramEnabled: false,
    emailEnabled: false,
    emailConsent: false,
    emailVerified,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(userRef, newUserDoc);

  const subscriptionRef = doc(db, "subscriptions", authUser.uid);
  const subDoc: FirestoreSubscriptionDoc = {
    subscriptionId: authUser.uid,
    userId: authUser.uid,
    email: safeEmail,
    preferredPositions: newUserDoc.preferredPositions,
    preferredGovernmentLevels: newUserDoc.preferredGovernmentLevels,
    preferredProvinces: newUserDoc.preferredProvinces,
    preferredNoticeTypes: [...ALL_NOTICE_ALERT_TYPES],
    telegramChatId: "",
    telegramEnabled: false,
    emailDigestEnabled: false,
    emailEnabled: false,
    emailConsent: false,
    emailVerified,
    deadlineReminderDays: DEFAULT_USER_PREFERENCES.deadline_reminder_days,
    isActive: false,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(subscriptionRef, subDoc);

  return newUserDoc;
}

export async function getUserProfile(
  db: Firestore,
  uid: string
): Promise<FirestoreUserDoc | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) {
    return null;
  }
  return snap.data() as FirestoreUserDoc;
}

export interface PermittedProfileUpdates {
  name?: string;
  telegramChatId?: string;
  telegramEnabled?: boolean;
}

/**
 * Updates ONLY permitted user profile fields on `users/{uid}`.
 * Rejects any attempt to modify protected fields such as `role`, `uid`, or `email`.
 */
export async function updateUserProfileFields(
  db: Firestore,
  uid: string,
  updates: PermittedProfileUpdates | (PermittedProfileUpdates & Record<string, unknown>)
): Promise<void> {
  const raw = updates as Record<string, unknown>;
  if ("role" in raw || "uid" in raw || "email" in raw) {
    throw new Error(
      "Unauthorized field modification: role, uid, and email cannot be changed by users."
    );
  }

  const payload: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof updates.name === "string") {
    const trimmed = updates.name.trim();
    if (!trimmed) {
      throw new Error("Name cannot be empty.");
    }
    payload.name = trimmed;
  }
  if (typeof updates.telegramChatId === "string") {
    payload.telegramChatId = updates.telegramChatId.trim();
  }
  if (typeof updates.telegramEnabled === "boolean") {
    payload.telegramEnabled = updates.telegramEnabled;
  }

  await updateDoc(doc(db, "users", uid), payload);
}

export async function getUserPreferences(
  db: Firestore,
  uid: string
): Promise<NotificationPreferences> {
  const [userSnap, subSnap] = await Promise.all([
    getDoc(doc(db, "users", uid)),
    getDoc(doc(db, "subscriptions", uid)),
  ]);

  const userData = userSnap.exists()
    ? (userSnap.data() as Partial<FirestoreUserDoc>)
    : {};
  const subData = subSnap.exists()
    ? (subSnap.data() as Partial<FirestoreSubscriptionDoc>)
    : {};

  const emailEnabled =
    subData.emailEnabled ??
    subData.emailDigestEnabled ??
    userData.emailEnabled ??
    DEFAULT_USER_PREFERENCES.email_digest_enabled;

  return {
    telegram_enabled:
      subData.telegramEnabled ??
      userData.telegramEnabled ??
      DEFAULT_USER_PREFERENCES.telegram_enabled,
    telegram_username:
      subData.telegramChatId ??
      userData.telegramChatId ??
      DEFAULT_USER_PREFERENCES.telegram_username,
    email_digest_enabled: emailEnabled,
    email_enabled: emailEnabled,
    email_consent:
      subData.emailConsent ??
      userData.emailConsent ??
      DEFAULT_USER_PREFERENCES.email_consent,
    email_verified:
      subData.emailVerified ??
      userData.emailVerified ??
      DEFAULT_USER_PREFERENCES.email_verified,
    notice_types:
      subData.preferredNoticeTypes ??
      userData.preferredNoticeTypes ??
      [...ALL_NOTICE_ALERT_TYPES],
    positions: (subData.preferredPositions ??
      userData.preferredPositions ??
      DEFAULT_USER_PREFERENCES.positions) as TargetPosition[],
    government_levels: (subData.preferredGovernmentLevels ??
      userData.preferredGovernmentLevels ??
      DEFAULT_USER_PREFERENCES.government_levels) as GovernmentLevel[],
    provinces:
      subData.preferredProvinces ??
      userData.preferredProvinces ??
      DEFAULT_USER_PREFERENCES.provinces,
    deadline_reminder_days:
      (subData.deadlineReminderDays as 3 | 7 | 14 | undefined) ??
      DEFAULT_USER_PREFERENCES.deadline_reminder_days,
  };
}

/**
 * Persists user notification preferences into both `users/{uid}` and `subscriptions/{uid}`.
 * Keeps Email and Telegram preferences independent and never alters `role`, `uid`, or `email`.
 */
export async function saveUserPreferences(
  db: Firestore,
  authUser: AuthUserLike,
  prefs: NotificationPreferences
): Promise<void> {
  const now = new Date().toISOString();
  const userRef = doc(db, "users", authUser.uid);
  const existingUser = await getDoc(userRef);

  if (!existingUser.exists()) {
    await ensureUserDocument(db, authUser);
  }

  const emailEnabled = Boolean(prefs.email_enabled ?? prefs.email_digest_enabled);
  const emailConsent = Boolean(prefs.email_consent);
  const emailVerified = Boolean(
    authUser.emailVerified ?? prefs.email_verified ?? false
  );
  const noticeTypes =
    prefs.notice_types && prefs.notice_types.length > 0
      ? prefs.notice_types
      : [...ALL_NOTICE_ALERT_TYPES];

  await updateDoc(userRef, {
    preferredPositions: prefs.positions,
    preferredGovernmentLevels: prefs.government_levels,
    preferredProvinces: prefs.provinces,
    preferredNoticeTypes: noticeTypes,
    telegramChatId: prefs.telegram_username.trim(),
    telegramEnabled: prefs.telegram_enabled,
    emailEnabled,
    emailConsent,
    emailVerified,
    updatedAt: now,
  });

  const subRef = doc(db, "subscriptions", authUser.uid);
  const existingSub = await getDoc(subRef);
  const createdAt = existingSub.exists()
    ? (existingSub.data() as FirestoreSubscriptionDoc).createdAt
    : now;

  const subPayload: FirestoreSubscriptionDoc = {
    subscriptionId: authUser.uid,
    userId: authUser.uid,
    email: authUser.email ?? "",
    preferredPositions: prefs.positions,
    preferredGovernmentLevels: prefs.government_levels,
    preferredProvinces: prefs.provinces,
    preferredNoticeTypes: noticeTypes,
    telegramChatId: prefs.telegram_username.trim(),
    telegramEnabled: prefs.telegram_enabled,
    emailDigestEnabled: emailEnabled,
    emailEnabled,
    emailConsent,
    emailVerified,
    deadlineReminderDays: prefs.deadline_reminder_days,
    isActive: prefs.telegram_enabled || emailEnabled,
    createdAt,
    updatedAt: now,
  };

  await setDoc(subRef, subPayload);
}

/**
 * Syncs verified email flag from Firebase Auth into `users/{uid}` and `subscriptions/{uid}`.
 */
export async function syncEmailVerificationStatus(
  db: Firestore,
  uid: string,
  verified: boolean
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    updateDoc(doc(db, "users", uid), {
      emailVerified: verified,
      updatedAt: now,
    }),
    setDoc(
      doc(db, "subscriptions", uid),
      { emailVerified: verified, updatedAt: now },
      { merge: true }
    ),
  ]);
}

/**
 * Disables ONLY email alerts while keeping Telegram preferences intact.
 */
export async function unsubscribeEmailAlerts(
  db: Firestore,
  authUser: AuthUserLike,
  telegramStillEnabled: boolean
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    updateDoc(doc(db, "users", authUser.uid), {
      emailEnabled: false,
      emailConsent: false,
      updatedAt: now,
    }),
    setDoc(
      doc(db, "subscriptions", authUser.uid),
      {
        subscriptionId: authUser.uid,
        userId: authUser.uid,
        emailEnabled: false,
        emailDigestEnabled: false,
        emailConsent: false,
        isActive: telegramStillEnabled,
        updatedAt: now,
      },
      { merge: true }
    ),
  ]);
}

/**
 * Explicitly unsubscribes/pauses all alerts (Telegram + Email) for the user in Firestore.
 */
export async function unsubscribeUserAlerts(
  db: Firestore,
  authUser: AuthUserLike
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    updateDoc(doc(db, "users", authUser.uid), {
      telegramEnabled: false,
      emailEnabled: false,
      emailConsent: false,
      updatedAt: now,
    }),
    setDoc(
      doc(db, "subscriptions", authUser.uid),
      {
        subscriptionId: authUser.uid,
        userId: authUser.uid,
        telegramEnabled: false,
        emailEnabled: false,
        emailDigestEnabled: false,
        emailConsent: false,
        isActive: false,
        updatedAt: now,
      },
      { merge: true }
    ),
  ]);
}

/**
 * Fetches approved and published vacancies from Cloud Firestore.
 */
export async function fetchPublishedVacancies(
  db: Firestore
): Promise<VacancyRecord[]> {
  const vacanciesQuery = query(
    collection(db, "vacancies"),
    where("verificationStatus", "==", "approved"),
    where("publishedAt", "!=", null),
    orderBy("publishedAt", "desc"),
    limit(100)
  );
  const snap = await getDocs(vacanciesQuery);
  return snap.docs.map((d) =>
    mapFirestoreVacancyToUi(d.id, d.data() as FirestoreVacancyDoc)
  );
}

/**
 * Fetches approved notices from Cloud Firestore.
 */
export async function fetchApprovedNotices(
  db: Firestore
): Promise<NoticeRecord[]> {
  const noticesQuery = query(
    collection(db, "notices"),
    where("verificationStatus", "==", "approved"),
    orderBy("createdAt", "desc"),
    limit(100)
  );
  const snap = await getDocs(noticesQuery);
  return snap.docs.map((d) =>
    mapFirestoreNoticeToUi(d.id, d.data() as FirestoreNoticeDoc)
  );
}

export interface AdminDashboardSnapshot {
  vacancies: VacancyRecord[];
  notices: FirestoreNoticeDoc[];
  sources: SourceRecord[];
  logs: CrawlRunRecord[];
  users: AdminUserRecord[];
  notifications: NotificationHistoryRecord[];
  emailDeliveries: EmailDeliveryRecord[];
  reviews: FirestoreAdminReviewDoc[];
}

export async function fetchAdminDashboardSnapshot(
  db: Firestore
): Promise<AdminDashboardSnapshot> {
  const [
    vacanciesSnap,
    noticesSnap,
    sourcesSnap,
    logsSnap,
    usersSnap,
    notificationsSnap,
    emailDeliveriesSnap,
    reviewsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, "vacancies"), limit(100))),
    getDocs(query(collection(db, "notices"), limit(150))),
    getDocs(query(collection(db, "sources"), limit(50))),
    getDocs(query(collection(db, "crawler_logs"), orderBy("executionTime", "desc"), limit(50))),
    getDocs(query(collection(db, "users"), limit(100))),
    getDocs(query(collection(db, "notifications"), orderBy("sentAt", "desc"), limit(50))),
    getDocs(query(collection(db, "email_deliveries"), orderBy("updatedAt", "desc"), limit(50))),
    getDocs(query(collection(db, "admin_reviews"), orderBy("reviewedAt", "desc"), limit(50))),
  ]);

  const vacancies = vacanciesSnap.docs.map((d) =>
    mapFirestoreVacancyToUi(d.id, d.data() as FirestoreVacancyDoc)
  );

  const notices: FirestoreNoticeDoc[] = noticesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as FirestoreNoticeDoc),
  }));

  const sources: SourceRecord[] = sourcesSnap.docs.map((d) => {
    const s = d.data() as FirestoreSourceDoc;
    return {
      id: d.id,
      name_en: s.sourceName,
      name_np: s.sourceNameNepali ?? s.sourceName,
      government_level: s.governmentLevel,
      province: s.province ?? null,
      url: s.sourceUrl,
      notice_page_url: s.noticePageUrl,
      crawler_type: s.crawlerType,
      monitoring_interval: s.monitoringInterval,
      enabled: s.enabled,
      status: s.lastError ? "error" : s.enabled ? "active" : "paused",
      last_checked_at: s.lastCheckedAt ?? "Never",
      last_successful_at: s.lastSuccessfulAt ?? null,
      last_error: s.lastError ?? null,
      check_requested_at: s.checkRequestedAt ?? null,
      notices_found_last_run: 0,
      is_sample: false,
    };
  });

  const logs: CrawlRunRecord[] = logsSnap.docs.map((d) => {
    const l = d.data() as FirestoreCrawlerLogDoc;
    return {
      id: d.id,
      source_id: l.sourceId,
      source_name: l.sourceName ?? l.sourceId,
      started_at: l.executionTime,
      duration_seconds: 0,
      status: l.status,
      notices_scanned: l.noticesFound,
      new_matches: l.noticesProcessed,
      duplicates_skipped: Math.max(0, l.noticesFound - l.noticesProcessed),
      message: l.errorMessage ?? "Completed",
      is_sample: false,
    };
  });

  const users: AdminUserRecord[] = usersSnap.docs.map((d) => {
    const u = d.data() as FirestoreUserDoc;
    return {
      uid: u.uid,
      display_name: u.name,
      email: u.email,
      role: u.role === "admin" ? "admin" : "subscriber",
      telegram_linked: Boolean(u.telegramEnabled && u.telegramChatId),
      created_at: u.createdAt,
      status: "active",
      is_sample: false,
    };
  });

  const notifications: NotificationHistoryRecord[] = notificationsSnap.docs.map((d) => {
    const n = d.data() as FirestoreNotificationDoc;
    return {
      id: n.notificationId || d.id,
      vacancy_id: n.vacancyId,
      vacancy_title: n.vacancyTitle ?? n.vacancyId,
      channel: n.channel === "email" ? "email" : "telegram",
      recipient: n.userId ?? n.subscriberId ?? "channel",
      sent_at: n.sentAt,
      status:
        n.deliveryStatus === "delivered"
          ? "delivered"
          : n.deliveryStatus === "dry_run"
            ? "dry_run"
            : "failed",
      is_sample: false,
    };
  });

  const emailDeliveries: EmailDeliveryRecord[] = emailDeliveriesSnap.docs.map((d) => {
    const ed = d.data() as FirestoreEmailDeliveryDoc;
    return {
      id: ed.deliveryId || d.id,
      recipient_email: ed.recipientEmail,
      alert_type: ed.alertType,
      record_title: ed.recordTitle ?? ed.recordId,
      subject: ed.subject,
      status: ed.status,
      accepted_by_smtp: Boolean(ed.acceptedBySmtp),
      attempts: Number(ed.attempts ?? 0),
      max_retries: Number(ed.maxRetries ?? 3),
      retryable: Boolean(ed.retryable),
      last_error: ed.lastError ?? null,
      delivery_note: ed.deliveryNote ?? null,
      updated_at: ed.updatedAt,
      sent_at: ed.sentAt ?? null,
    };
  });

  const reviews = reviewsSnap.docs.map(
    (d) => d.data() as FirestoreAdminReviewDoc
  );

  return {
    vacancies,
    notices,
    sources,
    logs,
    users,
    notifications,
    emailDeliveries,
    reviews,
  };
}

export async function queueAdminTestEmail(
  db: Firestore,
  params: {
    targetEmail: string;
    templateKind: NoticeAlertType;
    adminUid: string;
    adminEmail: string;
  }
): Promise<string> {
  const now = new Date().toISOString();
  const requestId = `test_${Date.now()}`;
  const docPayload: FirestoreEmailAdminRequestDoc = {
    requestId,
    requestType: "send_test_email",
    status: "pending",
    targetEmail: params.targetEmail.trim(),
    templateKind: params.templateKind,
    requestedByUid: params.adminUid,
    requestedByEmail: params.adminEmail,
    requestedAt: now,
  };
  await setDoc(doc(db, "email_admin_requests", requestId), docPayload);
  return requestId;
}

export async function queueEmailDeliveryRetry(
  db: Firestore,
  params: {
    deliveryId: string;
    adminUid: string;
    adminEmail: string;
  }
): Promise<string> {
  const now = new Date().toISOString();
  const requestId = `retry_${params.deliveryId}_${Date.now()}`;
  const docPayload: FirestoreEmailAdminRequestDoc = {
    requestId,
    requestType: "retry_delivery",
    status: "pending",
    deliveryId: params.deliveryId,
    requestedByUid: params.adminUid,
    requestedByEmail: params.adminEmail,
    requestedAt: now,
  };
  await Promise.all([
    updateDoc(doc(db, "email_deliveries", params.deliveryId), {
      retryRequested: true,
      updatedAt: now,
    }),
    setDoc(doc(db, "email_admin_requests", requestId), docPayload),
  ]);
  return requestId;
}

/**
 * Performs an admin moderation update on `vacancies/{vacancyId}` and logs to `admin_reviews`.
 */
export async function moderateVacancyRecord(
  db: Firestore,
  params: {
    vacancyId: string;
    decision: "approve" | "reject";
    previousStatus: VerificationStatus;
    reviewerUid: string;
    reviewerEmail: string;
    notes?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const nextFirestoreStatus: FirestoreVerificationStatus =
    params.decision === "approve" ? "approved" : "rejected";

  await updateDoc(doc(db, "vacancies", params.vacancyId), {
    verificationStatus: nextFirestoreStatus,
    publishedAt: params.decision === "approve" ? now : null,
    updatedAt: now,
  });

  const reviewId = `${params.vacancyId}_${Date.now()}`;
  const reviewDoc: FirestoreAdminReviewDoc = {
    reviewId,
    targetCollection: "vacancies",
    targetId: params.vacancyId,
    action: params.decision,
    previousStatus: mapUiStatusToFirestore(params.previousStatus),
    newStatus: nextFirestoreStatus,
    reviewerUid: params.reviewerUid,
    reviewerEmail: params.reviewerEmail,
    notes: params.notes ?? "",
    reviewedAt: now,
  };

  await setDoc(doc(db, "admin_reviews", reviewId), reviewDoc);
}
