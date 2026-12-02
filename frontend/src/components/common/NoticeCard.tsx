"use client";

import { Calendar, ExternalLink, FileText, Building2 } from "lucide-react";
import type { NoticeRecord } from "@/types/vacancy";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useLanguage } from "@/context/LanguageContext";

interface NoticeCardProps {
  notice: NoticeRecord;
}

export function NoticeCard({ notice }: NoticeCardProps) {
  const { lang, t } = useLanguage();

  const categoryMap: Record<NoticeRecord["category"], { label: string; cls: string }> = {
    exam_schedule: {
      label: t("Exam Schedule", "परीक्षा तालिका"),
      cls: "bg-sky-50 text-sky-900 border-sky-200",
    },
    exam_center: {
      label: t("Exam Center", "परीक्षा केन्द्र"),
      cls: "bg-indigo-50 text-indigo-900 border-indigo-200",
    },
    routine: {
      label: t("Routine Notice", "दैनिक/तालिका सूचना"),
      cls: "bg-slate-100 text-slate-800 border-slate-200",
    },
    result: {
      label: t("Written Result", "लिखित नतिजा"),
      cls: "bg-emerald-50 text-emerald-900 border-emerald-200",
    },
    recommendation: {
      label: t("Recommendation", "सिफारिस सूचना"),
      cls: "bg-teal-50 text-teal-900 border-teal-200",
    },
  };

  const cat = categoryMap[notice.category];

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#0f294a]/30 hover:shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${cat.cls}`}>
          {cat.label}
        </span>
        <StatusBadge status={notice.verification_status} isSample={notice.is_sample} />
      </div>

      <h3 className="mt-3 text-base font-bold text-slate-900">
        {lang === "np" ? notice.title_np : notice.title_en}
      </h3>
      <p className="mt-1 text-xs text-slate-600">
        {lang === "np" ? notice.title_en : notice.title_np}
      </p>

      <p className="mt-3 text-sm text-slate-700">
        {lang === "np" ? notice.summary_np : notice.summary_en}
      </p>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {lang === "np" ? notice.organization_np : notice.organization_en}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {t("Published:", "प्रकाशन मिति:")} BS {notice.published_date.bs} ({notice.published_date.ad})
        </span>
        {notice.event_date && (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0f294a]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Exam/Interview Date:", "परीक्षा/अन्तर्वार्ता मिति:")} BS {notice.event_date.bs}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        <a
          href={notice.original_pdf_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Official PDF", "आधिकारिक PDF")}
        </a>
        <a
          href={notice.original_notice_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Source Portal", "आधिकारिक वेबसाइट")}
        </a>
      </div>
    </article>
  );
}
