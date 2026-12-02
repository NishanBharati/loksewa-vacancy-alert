"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Clock,
  CheckCircle2,
  XCircle,
  Globe,
  Activity,
  Users,
  Bell,
  ShieldAlert,
  Lock,
  FlaskConical,
  Check,
  X,
  ClipboardList,
  AlertCircle,
  PlusCircle,
  Eye,
  Search,
  Building2,
  Landmark,
  MapPin,
  FileSearch,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import {
  SAMPLE_CRAWL_LOGS,
  SAMPLE_DETECTED_NOTICES,
  SAMPLE_NOTIFICATION_HISTORY,
  SAMPLE_SOURCES,
  SAMPLE_USERS,
  SAMPLE_VACANCIES,
} from "@/data/sampleData";
import { getFirebaseClient } from "@/lib/firebase/client";
import {
  fetchAdminDashboardSnapshot,
  moderateVacancyRecord,
  queueAdminTestEmail,
  queueEmailDeliveryRetry,
} from "@/lib/firebase/firestore";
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
  type AdminActor,
  type ManualNoticeFormInput,
  type ManualVacancyFormInput,
  type PendingNoticeFilterState,
  type SourceFormInput,
} from "@/lib/admin/adminActions";
import type {
  FirestoreAdminReviewDoc,
  FirestoreNoticeDoc,
  NoticeClassificationType,
} from "@/types/firestore";
import type {
  AdminUserRecord,
  CrawlRunRecord,
  EmailDeliveryRecord,
  GovernmentLevel,
  NoticeAlertType,
  NotificationHistoryRecord,
  SourceRecord,
  VacancyRecord,
  VerificationStatus,
} from "@/types/vacancy";
import { DashboardStatCard } from "@/components/common/DashboardStatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { SampleDataBanner } from "@/components/common/SampleDataBanner";
import { DocumentReviewModal } from "@/components/admin/DocumentReviewModal";
import { EmailNotificationsPanel } from "@/components/admin/EmailNotificationsPanel";
import { ManualEntryPanel } from "@/components/admin/ManualEntryPanel";
import { SourceManagementPanel } from "@/components/admin/SourceManagementPanel";

type AdminTab =
  | "overview"
  | "pending"
  | "approved"
  | "rejected"
  | "manual"
  | "sources"
  | "logs"
  | "users"
  | "notifications"
  | "reviews";

export default function AdminDashboardPage() {
  const { user, loading, isFirebaseReady, isAdmin } = useAuth();
  const { t } = useLanguage();
  const [devPreviewUnlocked, setDevPreviewUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [records, setRecords] = useState<VacancyRecord[]>(SAMPLE_VACANCIES);
  const [detectedNotices, setDetectedNotices] = useState<FirestoreNoticeDoc[]>(
    SAMPLE_DETECTED_NOTICES
  );
  const [sources, setSources] = useState<SourceRecord[]>(SAMPLE_SOURCES);
  const [logs, setLogs] = useState<CrawlRunRecord[]>(SAMPLE_CRAWL_LOGS);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>(SAMPLE_USERS);
  const [notifications, setNotifications] = useState<
    NotificationHistoryRecord[]
  >(SAMPLE_NOTIFICATION_HISTORY);
  const [emailDeliveries, setEmailDeliveries] = useState<EmailDeliveryRecord[]>(
    []
  );
  const [reviews, setReviews] = useState<FirestoreAdminReviewDoc[]>([]);
  const [usingLiveFirestore, setUsingLiveFirestore] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [pendingFilters, setPendingFilters] =
    useState<PendingNoticeFilterState>(DEFAULT_PENDING_FILTERS);
  const [reviewingNotice, setReviewingNotice] =
    useState<FirestoreNoticeDoc | null>(null);

  const hasLiveAdminAccess = isFirebaseReady && Boolean(user) && isAdmin;

  const actor: AdminActor = useMemo(
    () => ({
      uid: user?.uid ?? "preview-admin",
      email: user?.email ?? "preview-admin@example.org",
    }),
    [user]
  );

  const loadLiveAdminData = useCallback(async () => {
    const { db } = getFirebaseClient();
    if (!hasLiveAdminAccess || !db) return;

    setSyncing(true);
    setActionError(null);
    try {
      const snapshot = await fetchAdminDashboardSnapshot(db);
      const hasAnyLiveData =
        snapshot.vacancies.length > 0 ||
        snapshot.notices.length > 0 ||
        snapshot.sources.length > 0 ||
        snapshot.logs.length > 0 ||
        snapshot.users.length > 0 ||
        snapshot.notifications.length > 0 ||
        snapshot.emailDeliveries.length > 0 ||
        snapshot.reviews.length > 0;

      if (snapshot.vacancies.length > 0) setRecords(snapshot.vacancies);
      if (snapshot.notices.length > 0) setDetectedNotices(snapshot.notices);
      if (snapshot.sources.length > 0) setSources(snapshot.sources);
      if (snapshot.logs.length > 0) setLogs(snapshot.logs);
      if (snapshot.users.length > 0) setAdminUsers(snapshot.users);
      if (snapshot.notifications.length > 0)
        setNotifications(snapshot.notifications);
      setEmailDeliveries(snapshot.emailDeliveries);
      setReviews(snapshot.reviews);
      setUsingLiveFirestore(hasAnyLiveData);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to load live Firestore admin data."
      );
    } finally {
      setSyncing(false);
    }
  }, [hasLiveAdminAccess]);

  useEffect(() => {
    if (hasLiveAdminAccess) {
      void loadLiveAdminData();
    }
  }, [hasLiveAdminAccess, loadLiveAdminData]);

  // Dashboard Metrics (Section 1: all 10 required KPIs)
  const pendingNoticesList = useMemo(
    () =>
      detectedNotices.filter(
        (n) =>
          n.verificationStatus === "pending" ||
          String(n.processingStatus).replace(" ", "_") === "PENDING_REVIEW"
      ),
    [detectedNotices]
  );
  const filteredPendingNotices = useMemo(
    () => filterPendingNotices(detectedNotices, pendingFilters),
    [detectedNotices, pendingFilters]
  );
  const approvedList = useMemo(
    () => records.filter((r) => r.verification_status === "verified"),
    [records]
  );
  const rejectedNoticesCount = useMemo(
    () =>
      detectedNotices.filter((n) => n.verificationStatus === "rejected")
        .length +
      records.filter((r) => r.verification_status === "rejected").length,
    [detectedNotices, records]
  );
  const federalVacancyCount = useMemo(
    () =>
      approvedList.filter((r) => r.government_level === "federal").length,
    [approvedList]
  );
  const provincialVacancyCount = useMemo(
    () =>
      approvedList.filter((r) => r.government_level === "provincial").length,
    [approvedList]
  );
  const localVacancyCount = useMemo(
    () => approvedList.filter((r) => r.government_level === "local").length,
    [approvedList]
  );
  const activeSourcesCount = useMemo(
    () =>
      sources.filter((s) => (s.enabled ?? s.status !== "paused") && s.status !== "error")
        .length,
    [sources]
  );
  const failedSourcesCount = useMemo(
    () => sources.filter((s) => s.status === "error" || Boolean(s.last_error)).length,
    [sources]
  );
  const rejectedVacancyList = useMemo(
    () => records.filter((r) => r.verification_status === "rejected"),
    [records]
  );

  const runLiveOrPreview = async (
    liveFn: () => Promise<void>,
    previewFn: () => void,
    successMessage: string
  ) => {
    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const { db } = getFirebaseClient();
      if (hasLiveAdminAccess && db) {
        await liveFn();
        await loadLiveAdminData();
      } else {
        previewFn();
      }
      setActionSuccess(successMessage);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Administrative operation failed."
      );
    } finally {
      setActionBusy(false);
    }
  };

  // Document Review Actions (Section 4)
  const handleApproveNotice = async (
    notice: FirestoreNoticeDoc,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await approveNoticeAndPublishVacancy(db, {
          notice,
          reviewer: actor,
          notes,
        });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid
              ? {
                  ...n,
                  processingStatus: "PUBLISHED",
                  verificationStatus: "approved",
                }
              : n
          )
        );
      },
      t(
        "Notice approved and published to public vacancies.",
        "सूचना स्वीकृत गरी सार्वजनिक विज्ञापनमा प्रकाशित गरियो।"
      )
    );
    setReviewingNotice(null);
  };

  const handleRejectNotice = async (
    notice: FirestoreNoticeDoc,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await rejectDetectedNotice(db, { notice, reviewer: actor, notes });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid
              ? {
                  ...n,
                  processingStatus: "REJECTED",
                  verificationStatus: "rejected",
                }
              : n
          )
        );
      },
      t("Notice marked as REJECTED.", "सूचना अस्वीकृत गरियो।")
    );
    setReviewingNotice(null);
  };

  const handleSaveNoticeEdits = async (
    notice: FirestoreNoticeDoc,
    updates: Partial<FirestoreNoticeDoc>,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await saveEditedNoticeFields(db, {
          notice,
          updates,
          reviewer: actor,
          notes,
        });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid ? { ...n, ...updates } : n
          )
        );
      },
      t("Extracted fields updated.", "विवरण अद्यावधिक गरियो।")
    );
    setReviewingNotice((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const handleReclassifyNotice = async (
    notice: FirestoreNoticeDoc,
    nextClassification: NoticeClassificationType,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await reclassifyDetectedNotice(db, {
          notice,
          nextClassification,
          reviewer: actor,
          notes,
        });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid
              ? {
                  ...n,
                  classification: nextClassification,
                  processingStatus: "CLASSIFIED",
                }
              : n
          )
        );
      },
      t(
        `Notice reclassified to ${nextClassification}.`,
        `सूचना ${nextClassification} मा वर्गीकरण गरियो।`
      )
    );
    setReviewingNotice((prev) =>
      prev ? { ...prev, classification: nextClassification } : null
    );
  };

  const handleMarkDuplicate = async (
    notice: FirestoreNoticeDoc,
    duplicateOf: string,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await markDetectedNoticeDuplicate(db, {
          notice,
          duplicateOf,
          reviewer: actor,
          notes,
        });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid
              ? {
                  ...n,
                  duplicateStatus: "EXACT_DUPLICATE",
                  duplicateOf,
                  processingStatus: "REJECTED",
                  verificationStatus: "rejected",
                }
              : n
          )
        );
      },
      t("Notice marked as duplicate.", "दोहोरिएको सूचना चिन्ह लगाइयो।")
    );
    setReviewingNotice(null);
  };

  const handleRequestReprocess = async (
    notice: FirestoreNoticeDoc,
    notes: string
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await requestNoticeReprocessing(db, {
          notice,
          reviewer: actor,
          notes,
        });
      },
      () => {
        const nid = notice.id ?? notice.noticeId ?? "";
        setDetectedNotices((prev) =>
          prev.map((n) =>
            (n.id ?? n.noticeId) === nid
              ? {
                  ...n,
                  processingStatus: "DISCOVERED",
                  reprocessRequested: true,
                }
              : n
          )
        );
      },
      t("Reprocessing requested.", "पुनः प्रशोधन अनुरोध गरियो।")
    );
    setReviewingNotice(null);
  };

  const handleCreateManualVacancy = async (
    input: ManualVacancyFormInput,
    publishImmediately: boolean
  ) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await createManualVacancy(db, {
          input,
          publishImmediately,
          reviewer: actor,
        });
      },
      () => {
        const now = new Date().toISOString();
        setRecords((prev) => [
          {
            id: `sample-manual-${Date.now()}`,
            title_np: input.titleNepali || input.titleEnglish,
            title_en: input.titleEnglish || input.titleNepali,
            published_date: {
              bs: input.publishedDateBS,
              ad: input.publishedDateAD,
            },
            government_level: input.governmentLevel,
            province: input.province || null,
            district: input.district || null,
            municipality: input.municipality || null,
            organization_np: input.organization,
            organization_en: input.organization,
            advertisement_number: input.advertisementNumber,
            position:
              input.positionType === "assistant_computer_operator"
                ? "Assistant Computer Operator"
                : "Computer Operator",
            target_position: input.positionType,
            service_group: `${input.service} / ${input.group}`,
            number_of_positions: input.totalVacancies,
            application_deadline: {
              bs: input.applicationDeadlineBS,
              ad: input.applicationDeadlineAD,
            },
            double_fee_deadline: input.doubleFeeDeadlineBS
              ? { bs: input.doubleFeeDeadlineBS, ad: input.doubleFeeDeadlineAD }
              : null,
            original_notice_url: input.originalSourceUrl,
            original_pdf_url: input.pdfUrl,
            verification_status: publishImmediately
              ? "verified"
              : "pending_review",
            source_id: "manual_admin_entry",
            content_hash: "manual",
            created_at: now,
            updated_at: now,
            is_sample: true,
          },
          ...prev,
        ]);
      },
      t("Manual vacancy saved.", "म्यानुअल विज्ञापन सुरक्षित गरियो।")
    );
  };

  const handleCreateManualNotice = async (input: ManualNoticeFormInput) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await createManualNotice(db, { input, reviewer: actor });
      },
      () => {
        const now = new Date().toISOString();
        setDetectedNotices((prev) => [
          {
            id: `sample-manual-notice-${Date.now()}`,
            title: input.title,
            noticeType: input.noticeType,
            classification:
              input.noticeType === "advertisement"
                ? "NEW_VACANCY"
                : "OTHER_NOTICE",
            governmentLevel: input.governmentLevel,
            employingGovernmentLevel: input.governmentLevel,
            province: input.province || null,
            organization: input.organization,
            advertisementNumber: input.advertisementNumber || null,
            publishedDateBS: input.publishedDateBS || null,
            publishedDateAD: input.publishedDateAD || null,
            sourceUrl: input.sourceUrl,
            pdfUrl: input.pdfUrl,
            documentHash: `sample_${Date.now()}`,
            detectedKeywords: [],
            extractedText: input.extractedText,
            processingStatus: "PENDING_REVIEW",
            verificationStatus: "pending",
            createdAt: now,
          },
          ...prev,
        ]);
      },
      t("Official notice queued for review.", "आधिकारिक सूचना समीक्षामा राखियो।")
    );
  };

  const handleSaveSource = async (input: SourceFormInput) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await upsertOfficialSource(db, { input, reviewer: actor });
      },
      () => {
        setSources((prev) => {
          const idx = prev.findIndex((s) => s.id === input.sourceId);
          const nextRow: SourceRecord = {
            id: input.sourceId,
            name_en: input.sourceName,
            name_np: input.sourceName,
            government_level: input.governmentLevel,
            province: input.province || null,
            url: input.sourceUrl,
            notice_page_url: input.noticePageUrl,
            crawler_type: input.crawlerType,
            monitoring_interval: input.monitoringInterval,
            enabled: input.enabled,
            status: input.enabled ? "active" : "paused",
            last_checked_at: "Not checked yet",
            notices_found_last_run: 0,
            is_sample: true,
          };
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = nextRow;
            return copy;
          }
          return [nextRow, ...prev];
        });
      },
      t("Source configuration saved.", "स्रोत सेटिङ सुरक्षित गरियो।")
    );
  };

  const handleToggleSource = async (sourceId: string, enabled: boolean) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await toggleSourceEnabled(db, { sourceId, enabled, reviewer: actor });
      },
      () => {
        setSources((prev) =>
          prev.map((s) =>
            s.id === sourceId
              ? { ...s, enabled, status: enabled ? "active" : "paused" }
              : s
          )
        );
      },
      t(
        `Source ${enabled ? "enabled" : "disabled"}.`,
        `स्रोत ${enabled ? "सक्रिय" : "निष्क्रिय"} गरियो।`
      )
    );
  };

  const handleTriggerSourceCheck = async (sourceId: string) => {
    const { db } = getFirebaseClient();
    await runLiveOrPreview(
      async () => {
        if (!db) throw new Error("Firestore unavailable.");
        await triggerSecureManualSourceCheck(db, {
          sourceId,
          reviewer: actor,
        });
      },
      () => {
        const now = new Date().toISOString();
        setSources((prev) =>
          prev.map((s) =>
            s.id === sourceId ? { ...s, check_requested_at: now } : s
          )
        );
      },
      t(
        `Secure backend check queued for ${sourceId}.`,
        `${sourceId} का लागि सुरक्षित जाँच अनुरोध पठाइयो।`
      )
    );
  };

  const handleModerateVacancy = async (
    item: VacancyRecord,
    decision: "approve" | "reject"
  ) => {
    const nextStatus: VerificationStatus =
      decision === "approve" ? "verified" : "rejected";
    const { db } = getFirebaseClient();

    if (hasLiveAdminAccess && db && user && !item.is_sample) {
      setActionError(null);
      try {
        await moderateVacancyRecord(db, {
          vacancyId: item.id,
          decision,
          previousStatus: item.verification_status,
          reviewerUid: user.uid,
          reviewerEmail: user.email ?? "admin",
        });
        await loadLiveAdminData();
        return;
      } catch (err) {
        setActionError(
          err instanceof Error
            ? err.message
            : "Firestore moderation update failed."
        );
        return;
      }
    }

    setRecords((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, verification_status: nextStatus } : row
      )
    );
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <LoadingSkeleton count={4} variant="table" />
      </main>
    );
  }

  const canRenderDashboard =
    hasLiveAdminAccess || (!isFirebaseReady && devPreviewUnlocked);

  if (!canRenderDashboard) {
    return (
      <main className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {t("Admin Authorization Required", "प्रशासक अनुमति आवश्यक छ")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {isFirebaseReady && user && !isAdmin
              ? t(
                  "Your signed-in account does not have administrator privileges. Server-side Firebase custom claims and Firestore Security Rules block unauthorized access.",
                  "तपाईंको खातामा प्रशासक अधिकार छैन। सर्भर-स्तरीय Firebase प्रमाणीकरण र Firestore Security Rules ले पहुँच रोकेको छ।"
                )
              : t(
                  "This admin interface is protected. Live authorization is enforced server-side by Firebase Authentication custom claims / admin registry and Firestore Security Rules.",
                  "यो प्रशासन ड्यासबोर्ड सुरक्षित छ। वास्तविक प्रमाणीकरण Firebase Authentication र Firestore Security Rules मार्फत लागू हुन्छ।"
                )}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/auth/login"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0f294a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173b68]"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {t("Sign In as Admin", "प्रशासक लगइन")}
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {t("Return Home", "गृहपृष्ठमा फर्कनुहोस्")}
            </Link>
          </div>

          {!isFirebaseReady && (
            <div className="mt-6 border-t border-slate-200 pt-5">
              <p className="text-xs text-slate-500">
                {t(
                  "Local Development Note: Firebase Web SDK is not configured yet. You may inspect the responsive Admin UI layout in read-only sample preview mode.",
                  "विकास नोट: Firebase कन्फिगर नभएको अवस्थामा नमुना Admin UI पूर्वावलोकन खोल्न सकिन्छ।"
                )}
              </p>
              <button
                type="button"
                onClick={() => setDevPreviewUnlocked(true)}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                {t(
                  "Open Sample UI Preview (Dev Only — No Write Access)",
                  "नमुना UI पूर्वावलोकन खोल्नुहोस् (कुनै लेखन पहुँच छैन)"
                )}
              </button>
            </div>
          )}
        </div>
      </main>
    );
  }

  const tabs: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "overview",
      label: t("Overview", "सारांश"),
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "pending",
      label: t("Pending Review", "समीक्षाधीन सूचना"),
      icon: <Clock className="h-4 w-4" />,
      badge: pendingNoticesList.length,
    },
    {
      id: "approved",
      label: t("Approved Vacancies", "प्रमाणित विज्ञापन"),
      icon: <CheckCircle2 className="h-4 w-4" />,
      badge: approvedList.length,
    },
    {
      id: "rejected",
      label: t("Rejected", "अस्वीकृत"),
      icon: <XCircle className="h-4 w-4" />,
      badge: rejectedNoticesCount,
    },
    {
      id: "manual",
      label: t("Manual Entry", "म्यानुअल प्रविष्टि"),
      icon: <PlusCircle className="h-4 w-4" />,
    },
    {
      id: "sources",
      label: t("Source Management", "स्रोत व्यवस्थापन"),
      icon: <Globe className="h-4 w-4" />,
      badge: sources.length,
    },
    {
      id: "logs",
      label: t("Crawler Logs", "क्रलर लग"),
      icon: <Activity className="h-4 w-4" />,
    },
    {
      id: "users",
      label: t("User Management", "प्रयोगकर्ता"),
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: "notifications",
      label: t("Email & Alerts", "इमेल तथा अलर्ट"),
      icon: <Bell className="h-4 w-4" />,
      badge: notifications.length + emailDeliveries.length,
    },
    {
      id: "reviews",
      label: t("Admin Audit Log", "प्रशासनिक समीक्षा लग"),
      icon: <ClipboardList className="h-4 w-4" />,
      badge: reviews.length,
    },
  ];

  const renderPendingNoticesTable = () => (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={pendingFilters.query}
            onChange={(e) =>
              setPendingFilters({ ...pendingFilters, query: e.target.value })
            }
            placeholder={t(
              "Search title, organization, or ad no...",
              "शीर्षक, निकाय वा वि.नं. खोज्नुहोस्..."
            )}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-[#0f294a] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by government level"
          value={pendingFilters.governmentLevel}
          onChange={(e) =>
            setPendingFilters({
              ...pendingFilters,
              governmentLevel: e.target.value as GovernmentLevel | "all",
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="all">{t("All Gov Levels", "सबै तह")}</option>
          <option value="federal">Federal</option>
          <option value="provincial">Provincial</option>
          <option value="local">Local</option>
        </select>

        <select
          aria-label="Filter by province"
          value={pendingFilters.province}
          onChange={(e) =>
            setPendingFilters({ ...pendingFilters, province: e.target.value })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="">{t("All Provinces", "सबै प्रदेश")}</option>
          {NEPAL_PROVINCES.map((p) => (
            <option key={p.id} value={p.name_en}>
              {p.name_en}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by processing status"
          value={pendingFilters.processingStatus}
          onChange={(e) =>
            setPendingFilters({
              ...pendingFilters,
              processingStatus: e.target.value,
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="all">{t("All Processing", "सबै प्रक्रिया")}</option>
          <option value="DISCOVERED">DISCOVERED</option>
          <option value="DOWNLOADED">DOWNLOADED</option>
          <option value="EXTRACTED">EXTRACTED</option>
          <option value="CLASSIFIED">CLASSIFIED</option>
          <option value="PENDING_REVIEW">PENDING_REVIEW</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="PUBLISHED">PUBLISHED</option>
        </select>

        <select
          aria-label="Filter by verification status"
          value={pendingFilters.verificationStatus}
          onChange={(e) =>
            setPendingFilters({
              ...pendingFilters,
              verificationStatus: e.target.value,
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="all">{t("All Verification", "सबै अवस्था")}</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {filteredPendingNotices.length === 0 ? (
        <EmptyState
          title={t(
            "No detected notices match these filters",
            "कुनै सूचना फेला परेन"
          )}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-3">{t("Notice Title", "शीर्षक")}</th>
                  <th className="px-3 py-3">{t("Position", "पद")}</th>
                  <th className="px-3 py-3">{t("Organization", "निकाय")}</th>
                  <th className="px-3 py-3">{t("Level", "तह")}</th>
                  <th className="px-3 py-3">{t("Province", "प्रदेश")}</th>
                  <th className="px-3 py-3">{t("Ad No.", "वि.नं.")}</th>
                  <th className="px-3 py-3">{t("Published", "प्रकाशन मिति")}</th>
                  <th className="px-3 py-3">{t("Detected", "पत्ता लागेको")}</th>
                  <th className="px-3 py-3">{t("Processing", "प्रक्रिया")}</th>
                  <th className="px-3 py-3">{t("Verification", "प्रमाणीकरण")}</th>
                  <th className="px-3 py-3 text-right">{t("Review", "समीक्षा")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPendingNotices.map((n, idx) => {
                  const pos =
                    n.extractedFields?.position_name_en ||
                    (n.detectedKeywords.includes("assistant_computer_operator")
                      ? "Assistant Computer Operator"
                      : n.detectedKeywords.includes("computer_operator")
                        ? "Computer Operator"
                        : "Unmatched");
                  const govLevel =
                    n.employingGovernmentLevel ?? n.governmentLevel ?? "—";
                  return (
                    <tr
                      key={n.id ?? n.noticeId ?? idx}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="max-w-xs px-3 py-3 font-semibold text-slate-900">
                        <div className="line-clamp-2">{n.title}</div>
                        <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {n.classification ?? "UNCERTAIN"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{pos}</td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-slate-700">
                        {n.organization}
                      </td>
                      <td className="px-3 py-3 capitalize text-slate-700">
                        {govLevel}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {n.province ?? "—"}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {n.advertisementNumber ||
                          n.extractedFields?.advertisement_number ||
                          "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {n.publishedDateBS || n.publishedDateAD || "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {n.createdAt.slice(0, 10)}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-800">
                        {n.processingStatus}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            n.verificationStatus === "approved"
                              ? "bg-emerald-50 text-emerald-800"
                              : n.verificationStatus === "rejected"
                                ? "bg-rose-50 text-rose-800"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {n.verificationStatus}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReviewingNotice(n)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0f294a] px-2.5 py-1.5 font-semibold text-white hover:bg-[#173b68]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t("Review", "हेर्नुहोस्")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

  const renderVacancyModerationTable = (
    items: VacancyRecord[],
    mode: "approved" | "rejected"
  ) => {
    if (items.length === 0) {
      return (
        <EmptyState title={t("No vacancies in this queue", "यो सूची खाली छ")} />
      );
    }

    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">
                  {t("Title & Ad No.", "शीर्षक र वि.नं.")}
                </th>
                <th className="px-4 py-3">
                  {t("Organization & Level", "निकाय र तह")}
                </th>
                <th className="px-4 py-3">{t("Deadline (BS)", "म्याद (बि.सं.)")}</th>
                <th className="px-4 py-3">{t("Status", "अवस्था")}</th>
                <th className="px-4 py-3 text-right">{t("Actions", "कार्य")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900">
                      {item.title_en}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.advertisement_number} • {item.number_of_positions} seats
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700">
                    <div className="font-medium">{item.organization_en}</div>
                    <div className="capitalize text-slate-500">
                      {item.government_level}
                      {item.province ? ` • ${item.province}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700">
                    BS {item.application_deadline.bs}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge
                      status={item.verification_status}
                      isSample={item.is_sample}
                    />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {mode !== "approved" && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleModerateVacancy(item, "approve")
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t("Approve", "स्वीकृत")}
                        </button>
                      )}
                      {mode !== "rejected" && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleModerateVacancy(item, "reject")
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          {t("Reject", "अस्वीकृत")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f294a]/10 px-3 py-0.5 text-xs font-semibold text-[#0f294a]">
            <Lock className="h-3 w-3" />
            {hasLiveAdminAccess
              ? t("Authenticated Admin Session", "प्रमाणित प्रशासक सत्र")
              : t("Sample UI Preview Mode", "नमुना UI पूर्वावलोकन")}
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#0f294a]">
            {t(
              "Admin Moderation & Verification Dashboard",
              "प्रशासन तथा प्रमाणीकरण ड्यासबोर्ड"
            )}
          </h1>
          <p className="text-xs text-slate-600">
            {t(
              "Inspect PDFs, edit extracted fields, approve/publish vacancies, manage sources, and audit admin actions.",
              "PDF जाँच, विवरण सम्पादन, विज्ञापन स्वीकृति, स्रोत व्यवस्थापन र प्रशासनिक अभिलेख।"
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasLiveAdminAccess && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void loadLiveAdminData()}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {syncing
                ? t("Syncing...", "सिङ्क हुँदैछ...")
                : t("Refresh Firestore", "ताजा पार्नुहोस्")}
            </button>
          )}
          {!hasLiveAdminAccess && (
            <button
              type="button"
              onClick={() => setDevPreviewUnlocked(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t("Exit Sample Preview", "पूर्वावलोकन बन्द गर्नुहोस्")}
            </button>
          )}
        </div>
      </div>

      {!usingLiveFirestore && <SampleDataBanner />}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav
            aria-label={t("Admin sections", "प्रशासन खण्डहरू")}
            className="flex flex-row gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xs lg:flex-col"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                  activeTab === tab.id
                    ? "bg-[#0f294a] text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="flex items-center gap-2">
                  {tab.icon}
                  {tab.label}
                </span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      activeTab === tab.id
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        <section className="space-y-6 lg:col-span-9">
          {activeTab === "overview" && (
            <>
              {/* All 10 Required Overview Metrics */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <DashboardStatCard
                  label={t("Total Detected Notices", "कुल पत्ता लागेका सूचना")}
                  value={detectedNotices.length}
                  icon={<FileSearch className="h-5 w-5" />}
                  accent="navy"
                />
                <DashboardStatCard
                  label={t("Pending Review", "समीक्षाधीन सूचना")}
                  value={pendingNoticesList.length}
                  icon={<Clock className="h-5 w-5" />}
                  accent="amber"
                />
                <DashboardStatCard
                  label={t("Approved Vacancies", "प्रमाणित विज्ञापन")}
                  value={approvedList.length}
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  accent="emerald"
                />
                <DashboardStatCard
                  label={t("Rejected Notices", "अस्वीकृत सूचना")}
                  value={rejectedNoticesCount}
                  icon={<XCircle className="h-5 w-5" />}
                  accent="rose"
                />
                <DashboardStatCard
                  label={t("Recent Notifications", "पछिल्ला अलर्ट")}
                  value={notifications.length}
                  icon={<Bell className="h-5 w-5" />}
                  accent="navy"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <DashboardStatCard
                  label={t("Federal Vacancies", "संघीय विज्ञापन")}
                  value={federalVacancyCount}
                  icon={<Landmark className="h-5 w-5" />}
                  accent="navy"
                />
                <DashboardStatCard
                  label={t("Provincial Vacancies", "प्रदेश विज्ञापन")}
                  value={provincialVacancyCount}
                  icon={<Building2 className="h-5 w-5" />}
                  accent="navy"
                />
                <DashboardStatCard
                  label={t("Local Vacancies", "स्थानीय विज्ञापन")}
                  value={localVacancyCount}
                  icon={<MapPin className="h-5 w-5" />}
                  accent="emerald"
                />
                <DashboardStatCard
                  label={t("Active Sources", "सक्रिय स्रोत")}
                  value={activeSourcesCount}
                  icon={<Globe className="h-5 w-5" />}
                  accent="emerald"
                />
                <DashboardStatCard
                  label={t("Failed Sources", "असफल स्रोत")}
                  value={failedSourcesCount}
                  icon={<AlertTriangle className="h-5 w-5" />}
                  accent="rose"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">
                    {t(
                      "Pending Review Queue",
                      "प्रमाणीकरणको प्रतीक्षामा रहेका सूचना"
                    )}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("pending")}
                    className="text-xs font-semibold text-[#0f294a] hover:underline"
                  >
                    {t("Open Full Review Table →", "पूर्ण तालिका खोल्नुहोस् →")}
                  </button>
                </div>
                {renderPendingNoticesTable()}
              </div>
            </>
          )}

          {activeTab === "pending" && renderPendingNoticesTable()}
          {activeTab === "approved" &&
            renderVacancyModerationTable(approvedList, "approved")}
          {activeTab === "rejected" &&
            renderVacancyModerationTable(rejectedVacancyList, "rejected")}

          {activeTab === "manual" && (
            <ManualEntryPanel
              busy={actionBusy}
              onCreateVacancy={handleCreateManualVacancy}
              onCreateNotice={handleCreateManualNotice}
            />
          )}

          {activeTab === "sources" && (
            <SourceManagementPanel
              sources={sources}
              busy={actionBusy}
              onSaveSource={handleSaveSource}
              onToggleSource={handleToggleSource}
              onTriggerCheck={handleTriggerSourceCheck}
            />
          )}

          {activeTab === "logs" && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">{t("Source", "स्रोत")}</th>
                      <th className="px-4 py-3">{t("Status", "नतिजा")}</th>
                      <th className="px-4 py-3">
                        {t("Scanned / Processed", "स्क्यान / प्रशोधित")}
                      </th>
                      <th className="px-4 py-3">{t("Message", "सन्देश")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {log.source_name}
                          <div className="font-normal text-slate-500">
                            {log.started_at}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                              log.status === "success"
                                ? "bg-emerald-50 text-emerald-800"
                                : log.status === "failed"
                                  ? "bg-rose-50 text-rose-800"
                                  : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {log.notices_scanned} / {log.new_matches}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{log.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "users" && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">{t("User", "प्रयोगकर्ता")}</th>
                      <th className="px-4 py-3">{t("Role", "भूमिका")}</th>
                      <th className="px-4 py-3">{t("Telegram", "टेलिग्राम")}</th>
                      <th className="px-4 py-3">
                        {t("Account Status", "अवस्था")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {adminUsers.map((u) => (
                      <tr key={u.uid}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {u.display_name}
                          </div>
                          <div className="text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 font-medium capitalize text-slate-800">
                          {u.role}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {u.telegram_linked ? "Linked" : "Not linked"}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold capitalize text-emerald-800">
                            {u.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="space-y-6">
              <EmailNotificationsPanel
                deliveries={emailDeliveries}
                defaultTestEmail={user?.email ?? ""}
                hasLiveAdminAccess={hasLiveAdminAccess}
                busy={actionBusy}
                onQueueTestEmail={async (
                  targetEmail: string,
                  templateKind: NoticeAlertType
                ) => {
                  const { db } = getFirebaseClient();
                  if (!db || !hasLiveAdminAccess) return;
                  setActionBusy(true);
                  setActionError(null);
                  setActionSuccess(null);
                  try {
                    const reqId = await queueAdminTestEmail(db, {
                      targetEmail,
                      templateKind,
                      adminUid: actor.uid,
                      adminEmail: actor.email,
                    });
                    setActionSuccess(
                      t(
                        `Queued test email request (${reqId}) for ${targetEmail}. Run the Email Notifications workflow or CLI worker to send.`,
                        `परीक्षण इमेल अनुरोध (${reqId}) क्यु गरियो।`
                      )
                    );
                    await loadLiveAdminData();
                  } catch (err) {
                    setActionError(
                      err instanceof Error
                        ? err.message
                        : "Failed to queue test email."
                    );
                  } finally {
                    setActionBusy(false);
                  }
                }}
                onQueueRetry={async (deliveryId: string) => {
                  const { db } = getFirebaseClient();
                  if (!db || !hasLiveAdminAccess) return;
                  setActionBusy(true);
                  setActionError(null);
                  setActionSuccess(null);
                  try {
                    const reqId = await queueEmailDeliveryRetry(db, {
                      deliveryId,
                      adminUid: actor.uid,
                      adminEmail: actor.email,
                    });
                    setActionSuccess(
                      t(
                        `Queued retry request (${reqId}) for failed delivery ${deliveryId}.`,
                        `पुनः प्रयास अनुरोध (${reqId}) क्यु गरियो।`
                      )
                    );
                    await loadLiveAdminData();
                  } catch (err) {
                    setActionError(
                      err instanceof Error
                        ? err.message
                        : "Failed to queue email retry."
                    );
                  } finally {
                    setActionBusy(false);
                  }
                }}
              />

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {t("Combined Telegram & Email Notification Log", "संयुक्त सूचना इतिहास")}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                      <tr>
                        <th className="px-4 py-3">{t("Vacancy", "विज्ञापन")}</th>
                        <th className="px-4 py-3">
                          {t("Channel & Recipient", "माध्यम")}
                        </th>
                        <th className="px-4 py-3">
                          {t("Sent At", "पठाइएको समय")}
                        </th>
                        <th className="px-4 py-3">{t("Delivery", "अवस्था")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {notifications.map((n) => (
                        <tr key={n.id}>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {n.vacancy_title}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {n.channel.toUpperCase()} • {n.recipient}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{n.sent_at}</td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold uppercase text-indigo-800">
                              {n.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "reviews" &&
            (reviews.length === 0 ? (
              <EmptyState
                title={t(
                  "No admin review records yet",
                  "अहिलेसम्म कुनै समीक्षा अभिलेख छैन"
                )}
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                      <tr>
                        <th className="px-4 py-3">{t("Target", "लक्ष्य")}</th>
                        <th className="px-4 py-3">{t("Action", "कार्य")}</th>
                        <th className="px-4 py-3">
                          {t("Transition", "परिवर्तन")}
                        </th>
                        <th className="px-4 py-3">{t("Reviewer", "समीक्षक")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {reviews.map((rev) => (
                        <tr key={rev.reviewId}>
                          <td className="px-4 py-3 font-mono text-slate-800">
                            {rev.targetCollection}/{rev.targetId}
                          </td>
                          <td className="px-4 py-3 font-semibold capitalize text-slate-900">
                            {rev.action}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {rev.previousStatus} → {rev.newStatus}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {rev.reviewerEmail} ({rev.reviewedAt})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
        </section>
      </div>

      {reviewingNotice && (
        <DocumentReviewModal
          notice={reviewingNotice}
          busy={actionBusy}
          onClose={() => setReviewingNotice(null)}
          onApprove={handleApproveNotice}
          onReject={handleRejectNotice}
          onSaveEdits={handleSaveNoticeEdits}
          onReclassify={handleReclassifyNotice}
          onMarkDuplicate={handleMarkDuplicate}
          onRequestReprocess={handleRequestReprocess}
        />
      )}
    </main>
  );
}
