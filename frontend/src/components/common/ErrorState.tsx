"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useLanguage();

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-rose-950">
        {title ?? t("Unable to load data", "डेटा लोड गर्न सकिएन")}
      </h3>
      <p className="mt-1 max-w-md text-sm text-rose-800">
        {message ??
          t(
            "An unexpected issue occurred while loading vacancy records.",
            "सूचना विवरण लोड गर्दा समस्या आयो।"
          )}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t("Try again", "पुनः प्रयास गर्नुहोस्")}
        </button>
      )}
    </div>
  );
}
