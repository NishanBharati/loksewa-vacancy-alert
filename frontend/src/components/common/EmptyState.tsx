"use client";

import { Inbox } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">
        {title ?? t("No matching records found", "मिल्ने विवरण फेला परेन")}
      </h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">
        {description ??
          t(
            "Try adjusting your search keywords or clearing active filters.",
            "खोजी शब्द वा फिल्टरहरू परिवर्तन गरेर पुनः प्रयास गर्नुहोस्।"
          )}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
