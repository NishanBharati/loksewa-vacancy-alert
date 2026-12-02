"use client";

import { Search, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  className?: string;
  showSubmitButton?: boolean;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder,
  className = "",
  showSubmitButton = false,
}: SearchBarProps) {
  const { t } = useLanguage();
  const resolvedPlaceholder =
    placeholder ??
    t(
      "Search by position, advertisement no., province, or organization...",
      "पद, विज्ञापन नं., प्रदेश वा निकायको नामबाट खोज्नुहोस्..."
    );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit?.();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex w-full items-center gap-2 ${className}`}
      role="search"
      aria-label={t("Search vacancies", "विज्ञापन खोज्नुहोस्")}
    >
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={resolvedPlaceholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none focus:ring-2 focus:ring-[#0f294a]/15"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("Clear search", "खोजी मेटाउनुहोस्")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {showSubmitButton && (
        <button
          type="submit"
          className="shrink-0 rounded-lg bg-[#0f294a] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173b68] focus:outline-none focus:ring-2 focus:ring-[#0f294a]/40"
        >
          {t("Search", "खोज्नुहोस्")}
        </button>
      )}
    </form>
  );
}
