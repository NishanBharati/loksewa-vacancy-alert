"use client";

import { CalendarClock, AlertTriangle, CheckCircle } from "lucide-react";
import type { DualDate } from "@/types/vacancy";
import { getDaysRemaining } from "@/lib/vacancies/filters";
import { useLanguage } from "@/context/LanguageContext";

interface DeadlineIndicatorProps {
  deadline: DualDate;
  doubleFeeDeadline?: DualDate | null;
  compact?: boolean;
}

export function DeadlineIndicator({
  deadline,
  doubleFeeDeadline,
  compact = false,
}: DeadlineIndicatorProps) {
  const { t } = useLanguage();
  const daysLeft = getDaysRemaining(deadline.ad);

  let badgeClass = "bg-slate-100 text-slate-800 border-slate-200";
  let statusText = t(`${daysLeft} days left`, `${daysLeft} दिन बाँकी`);
  let icon = <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />;

  if (daysLeft < 0) {
    badgeClass = "bg-slate-100 text-slate-600 border-slate-200";
    statusText = t("Single-fee closed", "सामान्य म्याद समाप्त");
  } else if (daysLeft === 0) {
    badgeClass = "bg-rose-50 text-rose-800 border-rose-200";
    statusText = t("Closes today", "आज अन्तिम दिन");
    icon = <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
  } else if (daysLeft <= 7) {
    badgeClass = "bg-amber-50 text-amber-800 border-amber-200";
    statusText = t(`${daysLeft}d remaining`, `${daysLeft} दिन बाँकी`);
    icon = <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
  } else {
    badgeClass = "bg-sky-50 text-sky-900 border-sky-200";
    icon = <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />;
  }

  return (
    <div className="space-y-1">
      <div
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${badgeClass}`}
      >
        {icon}
        <span>{statusText}</span>
        <span className="opacity-75">• BS {deadline.bs}</span>
      </div>
      {!compact && (
        <div className="text-xs text-slate-500">
          {t("AD:", "ई.सं.:")} {deadline.ad}
          {doubleFeeDeadline && (
            <span className="ml-2">
              • {t("Double Fee:", "दोब्बर दस्तुर:")} BS {doubleFeeDeadline.bs}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
