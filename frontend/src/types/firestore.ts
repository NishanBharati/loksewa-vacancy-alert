import type { GovernmentLevel, NoticeAlertType, TargetPosition } from "@/types/vacancy";

export type UserRole = "user" | "admin";

export type FirestoreVerificationStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "archived";

export type WorkflowStatus =
  | "DISCOVERED"
  | "DOWNLOADED"
  | "EXTRACTED"
  | "CLASSIFIED"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED";

export type NoticeClassificationType =
  | "NEW_VACANCY"
  | "EXAM_SCHEDULE"
  | "EXAM_CENTRE"
  | "RESULT"
  | "RECOMMENDATION"
  | "SYLLABUS"
  | "OTHER_NOTICE"
  | "UNCERTAIN";

export interface FirestoreUserDoc {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  preferredPositions: TargetPosition[];
  preferredGovernmentLevels: GovernmentLevel[];
  preferredProvinces: string[];
  preferredNoticeTypes?: NoticeAlertType[];
  telegramChatId: string;
  telegramEnabled: boolean;
  emailEnabled?: boolean;
  emailConsent?: boolean;
  emailVerified?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreVacancyDoc {
  id?: string;
  titleNepali: string;
  titleEnglish: string;
  positionType: TargetPosition;
  governmentLevel: GovernmentLevel;
  province: string | null;
  district: string | null;
  municipality: string | null;
  organization: string;
  organizationNepali?: string;
  advertisementNumber: string;
  service: string;
  group: string;
  classOrLevel?: string | null;
  totalVacancies: number;
  openSeats?: number | null;
  inclusiveCategorySeats?: Record<string, number>;
  publishedDateBS: string;
  publishedDateAD: string;
  applicationDeadlineBS: string;
  applicationDeadlineAD: string;
  doubleFeeDeadlineBS: string | null;
  doubleFeeDeadlineAD: string | null;
  originalSourceUrl: string;
  pdfUrl: string;
  extractedDetails: {
    summaryEnglish?: string;
    summaryNepali?: string;
    qualificationsEnglish?: string[];
    qualificationsNepali?: string[];
    rawTextExcerpt?: string;
  };
  verificationStatus: FirestoreVerificationStatus;
  workflowStatus?: WorkflowStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sourceId?: string;
  noticeId?: string;
  contentHash?: string;
}

export interface ExtractedDateJson {
  raw_text?: string | null;
  bs?: string | null;
  ad?: string | null;
  is_ambiguous?: boolean;
  ambiguity_reason?: string | null;
}

export interface ExtractedVacancyFieldsJson {
  position_name_np?: string | null;
  position_name_en?: string | null;
  target_positions?: string[];
  advertisement_number?: string | null;
  publishing_commission?: string | null;
  employing_government_level?: GovernmentLevel | null;
  province?: string | null;
  district?: string | null;
  municipality?: string | null;
  recruiting_organization?: string | null;
  service?: string | null;
  group?: string | null;
  class_or_level?: string | null;
  total_advertised_seats?: number | null;
  open_seats?: number | null;
  inclusive_category_seats?: Record<string, number>;
  publication_date?: ExtractedDateJson;
  application_deadline?: ExtractedDateJson;
  double_fee_deadline?: ExtractedDateJson;
  qualification_details?: string[];
  original_pdf_url?: string;
  official_source_url?: string;
}

export interface FirestoreNoticeDoc {
  id?: string;
  noticeId?: string;
  sourceId?: string;
  title: string;
  titleNepali?: string;
  noticeType: string;
  classification?: NoticeClassificationType;
  governmentLevel: GovernmentLevel | null;
  employingGovernmentLevel?: GovernmentLevel | null;
  publishingCommission?: string;
  province: string | null;
  organization: string;
  organizationNepali?: string;
  advertisementNumber?: string | null;
  publishedDateBS?: string | null;
  publishedDateAD?: string | null;
  sourceUrl: string;
  pdfUrl: string;
  sourceReferences?: Array<{ source_url: string; pdf_url: string }>;
  duplicateStatus?: string;
  duplicateOf?: string | null;
  documentHash: string;
  detectedKeywords: string[];
  extractedText: string;
  extractionStatus?: string;
  extractionQualityScore?: number;
  confidenceScore?: number;
  confidenceLevel?: "high" | "medium" | "low";
  extractedFields?: ExtractedVacancyFieldsJson;
  missingFields?: string[];
  reviewRecommendation?: string;
  reviewReasons?: string[];
  processingStatus:
    | WorkflowStatus
    | "PENDING REVIEW"
    | "FAILED"
    | "discovered"
    | "extracted"
    | "classified"
    | "failed";
  verificationStatus: FirestoreVerificationStatus;
  reprocessRequested?: boolean;
  publishedVacancyId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface FirestoreSourceDoc {
  id?: string;
  sourceName: string;
  sourceNameNepali?: string;
  sourceUrl: string;
  governmentLevel: GovernmentLevel;
  province: string | null;
  enabled: boolean;
  monitoringInterval: number;
  lastCheckedAt: string | null;
  lastSuccessfulAt: string | null;
  lastError: string | null;
  crawlerType: string;
  noticePageUrl: string;
  checkRequestedAt?: string | null;
  checkRequestedBy?: string | null;
}

export interface FirestoreSubscriptionDoc {
  subscriptionId: string;
  userId: string;
  email: string;
  preferredPositions: TargetPosition[];
  preferredGovernmentLevels: GovernmentLevel[];
  preferredProvinces: string[];
  preferredNoticeTypes?: NoticeAlertType[];
  telegramChatId: string;
  telegramEnabled: boolean;
  emailDigestEnabled: boolean;
  emailEnabled?: boolean;
  emailConsent?: boolean;
  emailVerified?: boolean;
  deadlineReminderDays: 3 | 7 | 14;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreEmailDeliveryDoc {
  deliveryId: string;
  userId?: string | null;
  subscriberId?: string | null;
  recipientEmail: string;
  recordId: string;
  recordCollection?: string;
  recordTitle?: string;
  alertType: NoticeAlertType;
  subject: string;
  status: "processing" | "sent" | "failed" | "dry_run";
  acceptedBySmtp: boolean;
  smtpMessageId?: string | null;
  attempts: number;
  maxRetries: number;
  retryable?: boolean;
  lastError?: string | null;
  deliveryNote?: string | null;
  retryRequested?: boolean;
  sentAt?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface FirestoreEmailAdminRequestDoc {
  requestId: string;
  requestType: "send_test_email" | "retry_delivery";
  status: "pending" | "completed" | "failed" | "dry_run";
  targetEmail?: string;
  templateKind?: NoticeAlertType;
  deliveryId?: string;
  requestedByUid: string;
  requestedByEmail: string;
  requestedAt: string;
  processedAt?: string;
  error?: string | null;
}

export interface FirestoreNotificationDoc {
  notificationId: string;
  userId?: string;
  subscriberId?: string;
  vacancyId: string;
  vacancyTitle?: string;
  channel: "telegram" | "email";
  notificationType: "new_vacancy" | "deadline_reminder" | "notice_update";
  deliveryStatus: "pending" | "delivered" | "failed" | "dry_run";
  sentAt: string;
}

export interface FirestoreCrawlerLogDoc {
  id?: string;
  sourceId: string;
  sourceName?: string;
  executionTime: string;
  status: "success" | "partial" | "failed";
  noticesFound: number;
  noticesProcessed: number;
  errorMessage: string | null;
}

export interface FirestoreAdminReviewDoc {
  reviewId: string;
  targetCollection: "vacancies" | "notices" | "sources" | "users";
  targetId: string;
  action:
    | "approve"
    | "reject"
    | "archive"
    | "edit"
    | "reclassify"
    | "mark_duplicate"
    | "request_reprocess"
    | "manual_create"
    | "source_update"
    | "trigger_check";
  previousStatus: string;
  newStatus: string;
  reviewerUid: string;
  reviewerEmail: string;
  notes: string;
  changes?: Record<string, unknown>;
  reviewedAt: string;
}
