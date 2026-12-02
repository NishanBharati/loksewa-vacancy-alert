"use client";

import { CheckCircle2, Clock, Archive, XCircle, FlaskConical } from "lucide-react";
import type { VerificationStatus } from "@/types/vacancy";
import { useLanguage } from "@/context/LanguageContext";

interface StatusBadgeProps {
  status: VerificationStatus;
  isSample?: boolean;
}

export function StatusBadge({ status, isSample }: StatusBadgeProps) {
  const { t } = useLanguage();

  const styles: Record<VerificationStatus, { bg: string; label: string; icon: React.ReactNode }> = {
    verified: {
      bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
      label: t("Verified", "प्रमाणित"),
      icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    pending_review: {
      bg: "bg-amber-50 text-amber-800 border-amber-200",
      label: t("Pending Review", "समीक्षाधीन"),
      icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    rejected: {
      bg: "bg-rose-50 text-rose-800 border-rose-200",
      label: t("Rejected", "अस्वीकृत"),
      icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    archived: {
      bg: "bg-slate-100 text-slate-700 border-slate-200",
      label: t("Archived", "सङ्ग्रहित"),
      icon: <Archive className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  };

  const current = styles[status];

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${current.bg}`}
      >
        {current.icon}
        {current.label}
      </span>
      {isSample && (
        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-800">
          <FlaskConical className="h-3 w-3" aria-hidden="true" />
          {t("Sample", "नमुना")}
        </span>
      )}
    </div>
  );
}
