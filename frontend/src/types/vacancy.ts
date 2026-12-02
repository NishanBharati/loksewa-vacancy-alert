export type GovernmentLevel = "federal" | "provincial" | "local";

export type TargetPosition =
  | "computer_operator"
  | "assistant_computer_operator";

export type VerificationStatus =
  | "pending_review"
  | "verified"
  | "rejected"
  | "archived";

export type NoticeCategory =
  | "exam_schedule"
  | "exam_center"
  | "routine"
  | "result"
  | "recommendation";

export interface DualDate {
  /** Bikram Sambat date in YYYY-MM-DD format, e.g., "2083-08-16" */
  bs: string;
  /** Gregorian ISO date in YYYY-MM-DD format, e.g., "2026-12-02" */
  ad: string;
}

export interface VacancyRecord {
  id: string;
  title_np: string;
  title_en: string;
  published_date: DualDate;
  government_level: GovernmentLevel;
  province: string | null;
  district: string | null;
  municipality: string | null;
  organization_np: string;
  organization_en: string;
  advertisement_number: string;
  position: string;
  target_position: TargetPosition;
  service_group: string;
  number_of_positions: number;
  application_deadline: DualDate;
  double_fee_deadline: DualDate | null;
  original_notice_url: string;
  original_pdf_url: string;
  verification_status: VerificationStatus;
  source_id: string;
  content_hash: string;
  created_at: string;
  updated_at: string;
  /** Optional extracted qualification notes (Module 3+ OCR/parser) */
  qualifications_en?: string[];
  qualifications_np?: string[];
  /** Explicit flag marking UI sample records vs live Firestore notices */
  is_sample?: boolean;
}

export interface NoticeRecord {
  id: string;
  title_np: string;
  title_en: string;
  category: NoticeCategory;
  government_level: GovernmentLevel;
  province: string | null;
  organization_np: string;
  organization_en: string;
  advertisement_number: string;
  published_date: DualDate;
  event_date?: DualDate | null;
  original_notice_url: string;
  original_pdf_url: string;
  verification_status: VerificationStatus;
  summary_en: string;
  summary_np: string;
  is_sample?: boolean;
}

export interface SourceRecord {
  id: string;
  name_en: string;
  name_np: string;
  government_level: GovernmentLevel;
  province: string | null;
  url: string;
  notice_page_url?: string;
  crawler_type?: string;
  monitoring_interval?: number;
  enabled?: boolean;
  status: "active" | "paused" | "error";
  last_checked_at: string;
  last_successful_at?: string | null;
  last_error?: string | null;
  check_requested_at?: string | null;
  notices_found_last_run: number;
  is_sample?: boolean;
}

export interface CrawlRunRecord {
  id: string;
  source_id: string;
  source_name: string;
  started_at: string;
  duration_seconds: number;
  status: "success" | "partial" | "failed";
  notices_scanned: number;
  new_matches: number;
  duplicates_skipped: number;
  message: string;
  is_sample?: boolean;
}

export interface NotificationHistoryRecord {
  id: string;
  vacancy_id: string;
  vacancy_title: string;
  channel: "telegram" | "email";
  recipient: string;
  sent_at: string;
  status: "delivered" | "failed" | "dry_run";
  is_sample?: boolean;
}

export interface EmailDeliveryRecord {
  id: string;
  recipient_email: string;
  alert_type: NoticeAlertType;
  record_title: string;
  subject: string;
  status: "processing" | "sent" | "failed" | "dry_run";
  accepted_by_smtp: boolean;
  attempts: number;
  max_retries: number;
  retryable: boolean;
  last_error: string | null;
  delivery_note: string | null;
  updated_at: string;
  sent_at: string | null;
}

export interface AdminUserRecord {
  uid: string;
  display_name: string;
  email: string;
  role: "admin" | "subscriber";
  telegram_linked: boolean;
  created_at: string;
  status: "active" | "disabled";
  is_sample?: boolean;
}

export type NoticeAlertType =
  | "new_vacancy"
  | "exam_schedule"
  | "exam_centre"
  | "result"
  | "recommendation"
  | "deadline_reminder";

export interface NotificationPreferences {
  telegram_enabled: boolean;
  telegram_username: string;
  email_digest_enabled: boolean;
  email_enabled?: boolean;
  email_consent?: boolean;
  email_verified?: boolean;
  notice_types?: NoticeAlertType[];
  positions: TargetPosition[];
  government_levels: GovernmentLevel[];
  provinces: string[];
  deadline_reminder_days: 3 | 7 | 14;
}

export interface VacancyFilterState {
  query: string;
  position: TargetPosition | "all";
  governmentLevel: GovernmentLevel | "all";
  province: string;
  district: string;
  municipality: string;
  organization: string;
  publishedFrom: string;
  deadlineBefore: string;
  status: VerificationStatus | "all";
}
