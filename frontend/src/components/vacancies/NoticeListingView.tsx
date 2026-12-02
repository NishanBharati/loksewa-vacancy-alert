"use client";

import { useMemo, useState } from "react";
import type { GovernmentLevel, NoticeCategory } from "@/types/vacancy";
import { useVacancyData } from "@/lib/vacancies/useVacancyData";
import { useLanguage } from "@/context/LanguageContext";
import { SearchBar } from "@/components/common/SearchBar";
import { NoticeCard } from "@/components/common/NoticeCard";
import { SampleDataBanner } from "@/components/common/SampleDataBanner";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { Pagination } from "@/components/common/Pagination";
import { paginateItems } from "@/lib/vacancies/filters";

interface NoticeListingViewProps {
  titleEn: string;
  titleNp: string;
  subtitleEn: string;
  subtitleNp: string;
  allowedCategories: NoticeCategory[];
}

export function NoticeListingView({
  titleEn,
  titleNp,
  subtitleEn,
  subtitleNp,
  allowedCategories,
}: NoticeListingViewProps) {
  const { t } = useLanguage();
  const { notices, loading, usingSampleData } = useVacancyData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<NoticeCategory | "all">("all");
  const [level, setLevel] = useState<GovernmentLevel | "all">("all");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((item) => {
      if (!allowedCategories.includes(item.category)) return false;
      if (category !== "all" && item.category !== category) return false;
      if (level !== "all" && item.government_level !== level) return false;
      if (q) {
        const hay = [
          item.title_en,
          item.title_np,
          item.advertisement_number,
          item.organization_en,
          item.organization_np,
          item.summary_en,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notices, allowedCategories, category, level, query]);

  const paged = useMemo(() => paginateItems(filtered, page, 6), [filtered, page]);

  const reset = () => {
    setQuery("");
    setCategory("all");
    setLevel("all");
    setPage(1);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold text-[#0f294a] sm:text-3xl">
          {t(titleEn, titleNp)}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">{t(subtitleEn, subtitleNp)}</p>

        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <SearchBar
              value={query}
              onChange={(val) => {
                setQuery(val);
                setPage(1);
              }}
            />
          </div>
          <div>
            <select
              aria-label={t("Filter by category", "वर्ग अनुसार छान्नुहोस्")}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as NoticeCategory | "all");
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
            >
              <option value="all">{t("All Categories", "सबै प्रकार")}</option>
              {allowedCategories.includes("exam_schedule") && (
                <option value="exam_schedule">{t("Exam Schedule", "परीक्षा तालिका")}</option>
              )}
              {allowedCategories.includes("exam_center") && (
                <option value="exam_center">{t("Exam Center", "परीक्षा केन्द्र")}</option>
              )}
              {allowedCategories.includes("routine") && (
                <option value="routine">{t("Routine", "दैनिक तालिका")}</option>
              )}
              {allowedCategories.includes("result") && (
                <option value="result">{t("Written Result", "लिखित नतिजा")}</option>
              )}
              {allowedCategories.includes("recommendation") && (
                <option value="recommendation">{t("Recommendation", "सिफारिस")}</option>
              )}
            </select>
          </div>
          <div>
            <select
              aria-label={t("Filter by government level", "सरकारी तह छान्नुहोस्")}
              value={level}
              onChange={(e) => {
                setLevel(e.target.value as GovernmentLevel | "all");
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
            >
              <option value="all">{t("All Gov Levels", "सबै तह")}</option>
              <option value="federal">{t("Federal", "संघीय")}</option>
              <option value="provincial">{t("Provincial", "प्रदेश")}</option>
              <option value="local">{t("Local Level", "स्थानीय तह")}</option>
            </select>
          </div>
        </div>
      </div>

      {usingSampleData && <SampleDataBanner />}

      {loading ? (
        <LoadingSkeleton count={4} />
      ) : paged.items.length === 0 ? (
        <EmptyState
          actionLabel={t("Reset Filters", "फिल्टर रिसेट गर्नुहोस्")}
          onAction={reset}
        />
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {paged.items.map((notice) => (
              <NoticeCard key={notice.id} notice={notice} />
            ))}
          </div>
          <Pagination
            currentPage={paged.currentPage}
            totalPages={paged.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </main>
  );
}
