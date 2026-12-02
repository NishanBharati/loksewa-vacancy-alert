"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Mail,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import type { EmailDeliveryRecord, NoticeAlertType } from "@/types/vacancy";
import { useLanguage } from "@/context/LanguageContext";

interface EmailNotificationsPanelProps {
  deliveries: EmailDeliveryRecord[];
  defaultTestEmail: string;
  hasLiveAdminAccess: boolean;
  busy: boolean;
  onQueueTestEmail: (targetEmail: string, templateKind: NoticeAlertType) => Promise<void>;
  onQueueRetry: (deliveryId: string) => Promise<void>;
}

const PREVIEW_SAMPLES: Record<
  "new_vacancy" | "exam_schedule" | "result" | "deadline_reminder",
  {
    badge: string;
    titleEn: string;
    titleNp: string;
    org: string;
    level: string;
    position: string;
    adNo: string;
    pubDate: string;
    deadline: string;
  }
> = {
  new_vacancy: {
    badge: "NEW VERIFIED VACANCY",
    titleEn: "Computer Operator — Open & Inclusive Vacancy",
    titleNp: "कम्प्युटर अपरेटर पदको खुला प्रतियोगितात्मक विज्ञापन",
    org: "Public Service Commission, Central Office",
    level: "Federal • Bagmati • Kathmandu",
    position: "Computer Operator (कम्प्युटर अपरेटर)",
    adNo: "12051/082-83",
    pubDate: "BS 2083-02-01 / AD 2026-05-15",
    deadline: "BS 2083-02-21 / AD 2026-06-04",
  },
  deadline_reminder: {
    badge: "DEADLINE REMINDER (3 DAYS LEFT)",
    titleEn: "Assistant Computer Operator — Application Closing Soon",
    titleNp: "सहायक कम्प्युटर अपरेटर विज्ञापन म्याद रिमाइन्डर",
    org: "Province Public Service Commission, Gandaki",
    level: "Provincial • Gandaki • Kaski",
    position: "Assistant Computer Operator (सहायक कम्प्युटर अपरेटर)",
    adNo: "45/082-83",
    pubDate: "BS 2083-01-20 / AD 2026-05-03",
    deadline: "BS 2083-02-10 / AD 2026-05-24",
  },
  exam_schedule: {
    badge: "EXAM SCHEDULE NOTICE",
    titleEn: "Written Examination Schedule — Computer Operator",
    titleNp: "कम्प्युटर अपरेटर पदको लिखित परीक्षा कार्यक्रम",
    org: "Public Service Commission, Koshi",
    level: "Provincial • Koshi",
    position: "Computer Operator (कम्प्युटर अपरेटर)",
    adNo: "18/082-83",
    pubDate: "BS 2083-02-04 / AD 2026-05-18",
    deadline: "",
  },
  result: {
    badge: "RESULT NOTICE",
    titleEn: "Written Exam Result Published — Assistant Computer Operator",
    titleNp: "सहायक कम्प्युटर अपरेटर लिखित परीक्षाको नतिजा प्रकाशन",
    org: "Public Service Commission, Bagmati",
    level: "Provincial • Bagmati",
    position: "Assistant Computer Operator (सहायक कम्प्युटर अपरेटर)",
    adNo: "33/082-83",
    pubDate: "BS 2083-02-05 / AD 2026-05-19",
    deadline: "",
  },
};

export function EmailNotificationsPanel({
  deliveries,
  defaultTestEmail,
  hasLiveAdminAccess,
  busy,
  onQueueTestEmail,
  onQueueRetry,
}: EmailNotificationsPanelProps) {
  const { t } = useLanguage();
  const [previewKind, setPreviewKind] = useState<
    "new_vacancy" | "exam_schedule" | "result" | "deadline_reminder"
  >("new_vacancy");
  const [testEmail, setTestEmail] = useState(defaultTestEmail);

  const sentCount = deliveries.filter((d) => d.status === "sent").length;
  const failedCount = deliveries.filter((d) => d.status === "failed").length;
  const processingCount = deliveries.filter(
    (d) => d.status === "processing" || d.status === "dry_run"
  ).length;
  const sample = PREVIEW_SAMPLES[previewKind];

  const handleTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    await onQueueTestEmail(testEmail.trim(), previewKind);
  };

  return (
    <div className="space-y-6">
      {/* Gmail Limitations Banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <p className="font-semibold">
              {t(
                "Gmail SMTP Free-Tier Notice & Safety Policy",
                "Gmail SMTP सीमा तथा सुरक्षा नीति"
              )}
            </p>
            <p className="text-amber-900">
              {t(
                "Emails are sent strictly by the trusted Node.js worker using Gmail SMTP (never from browser code). Gmail is suitable for initial small-scale alert volume (~500 emails/day standard limit using a dedicated Gmail account with App Password). SMTP acceptance means Gmail accepted the relay handoff — it does not guarantee final inbox placement. Dispatch automatically pauses on rate-limit or policy rejections.",
                "इमेलहरू ब्राउजरबाट होइन, विश्वसनीय Node.js वर्कर मार्फत Gmail SMTP बाट मात्र पठाइन्छन्।"
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Email Metrics */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            {t("Tracked Email Deliveries", "कुल इमेल प्रयास")}
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{deliveries.length}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-xs font-medium text-emerald-800">
            {t("Accepted by SMTP", "SMTP द्वारा स्वीकृत")}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">{sentCount}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <p className="text-xs font-medium text-rose-800">
            {t("Failed Deliveries", "असफल इमेल")}
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-900">{failedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">
            {t("Dry-Run / Processing", "ड्राई-रन / प्रक्रियामा")}
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-800">{processingCount}</p>
        </div>
      </div>

      {/* Template Preview + Admin Test Email */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Eye className="h-4 w-4 text-[#0f294a]" />
              {t("Email Template Preview", "इमेल टेम्प्लेट पूर्वावलोकन")}
            </h3>
            <select
              value={previewKind}
              onChange={(e) =>
                setPreviewKind(
                  e.target.value as
                    | "new_vacancy"
                    | "exam_schedule"
                    | "result"
                    | "deadline_reminder"
                )
              }
              aria-label="Template preview type"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="new_vacancy">New Vacancy</option>
              <option value="deadline_reminder">Deadline Reminder</option>
              <option value="exam_schedule">Exam Schedule</option>
              <option value="result">Exam Result</option>
            </select>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs">
            <div className="bg-[#0f294a] px-4 py-3 text-white">
              <div className="font-bold">Nepal Loksewa Vacancy Alert</div>
              <div className="text-[11px] text-slate-200">नेपाल लोकसेवा रिक्त पद सूचना</div>
            </div>
            <div className="space-y-2 bg-white p-4">
              <span className="inline-block rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                {sample.badge}
              </span>
              <h4 className="text-sm font-bold text-slate-900">{sample.titleEn}</h4>
              <p className="text-slate-600">{sample.titleNp}</p>
              <dl className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                <div className="flex justify-between py-1">
                  <dt className="font-semibold text-slate-500">Organization</dt>
                  <dd className="text-right text-slate-900">{sample.org}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="font-semibold text-slate-500">Level</dt>
                  <dd className="text-right text-slate-900">{sample.level}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="font-semibold text-slate-500">Position</dt>
                  <dd className="text-right text-slate-900">{sample.position}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="font-semibold text-slate-500">Ad No.</dt>
                  <dd className="text-right text-slate-900">{sample.adNo}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="font-semibold text-slate-500">Published</dt>
                  <dd className="text-right text-slate-900">{sample.pubDate}</dd>
                </div>
                {sample.deadline && (
                  <div className="flex justify-between py-1">
                    <dt className="font-semibold text-slate-500">Deadline</dt>
                    <dd className="text-right font-semibold text-amber-800">
                      {sample.deadline}
                    </dd>
                  </div>
                )}
              </dl>
              <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Includes View Verified Notice, Official PDF link, Preferences, and
                Unsubscribe link.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Mail className="h-4 w-4 text-[#0f294a]" />
            {t("Send Admin Test Email (Worker Queue)", "परीक्षण इमेल पठाउनुहोस्")}
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            {t(
              "Queues a secure test request in `email_admin_requests`. The trusted Node.js worker dispatches it on the next GitHub Actions / CLI run without exposing SMTP credentials to the browser.",
              "यो अनुरोध Firestore मा सुरक्षित गरिन्छ र विश्वसनीय Node.js वर्कर मार्फत Gmail SMTP बाट पठाइन्छ।"
            )}
          </p>

          <form onSubmit={handleTestSubmit} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {t("Authorized Test Recipient Email", "परीक्षण इमेल ठेगाना")}
              </label>
              <input
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !hasLiveAdminAccess}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0f294a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173b68] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {t("Queue Test Email", "परीक्षण इमेल क्यु गर्नुहोस्")}
            </button>
            {!hasLiveAdminAccess && (
              <p className="text-[11px] text-amber-800">
                {t(
                  "Sign in as a server-verified admin with Firebase configured to queue live SMTP tests.",
                  "लाइभ परीक्षण इमेल पठाउन प्रशासक लगइन आवश्यक छ।"
                )}
              </p>
            )}
          </form>
        </div>
      </div>

      {/* Delivery History & Retry Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">
            {t("Email Delivery History & Failures (`email_deliveries`)", "इमेल डेलिभरी इतिहास तथा त्रुटिहरू")}
          </h3>
        </div>
        {deliveries.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            {t(
              "No `email_deliveries` records recorded in Firestore yet.",
              "अहिलेसम्म कुनै इमेल डेलिभरी अभिलेख छैन।"
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Recipient & Type</th>
                  <th className="px-4 py-3">Notice / Subject</th>
                  <th className="px-4 py-3">SMTP Status</th>
                  <th className="px-4 py-3">Attempts & Error</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => {
                  const canRetry =
                    hasLiveAdminAccess &&
                    d.status === "failed" &&
                    d.attempts < d.max_retries;
                  return (
                    <tr key={d.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {d.recipient_email}
                        </div>
                        <div className="text-[11px] uppercase text-slate-500">
                          {d.alert_type}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {d.record_title}
                        </div>
                        <div className="text-[11px] text-slate-500">{d.subject}</div>
                      </td>
                      <td className="px-4 py-3">
                        {d.status === "sent" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Accepted by SMTP
                          </span>
                        ) : d.status === "failed" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-800">
                            <XCircle className="h-3 w-3" />
                            Failed
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold uppercase text-slate-700">
                            {d.status}
                          </span>
                        )}
                        {d.delivery_note && (
                          <p className="mt-1 text-[10px] text-slate-500">
                            {d.delivery_note}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>
                          Attempts: {d.attempts}/{d.max_retries}
                        </div>
                        {d.last_error && (
                          <div className="mt-0.5 text-[11px] text-rose-700">
                            {d.last_error}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canRetry ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onQueueRetry(d.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Retry
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
