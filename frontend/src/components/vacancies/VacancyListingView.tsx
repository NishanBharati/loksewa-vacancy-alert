"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { GovernmentLevel, TargetPosition, VacancyFilterState } from "@/types/vacancy";
import {
  DEFAULT_VACANCY_FILTERS,
  filterVacancies,
  paginateItems,
} from "@/lib/vacancies/filters";
import { useVacancyData } from "@/lib/vacancies/useVacancyData";
import { useLanguage } from "@/context/LanguageContext";
import { SearchBar } from "@/components/common/SearchBar";
import { VacancyFilters } from "@/components/common/VacancyFilters";
import { VacancyCard } from "@/components/common/VacancyCard";
import { Pagination } from "@/components/common/Pagination";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { SampleDataBanner } from "@/components/common/SampleDataBanner";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";

interface VacancyListingViewProps {
  titleEn: string;
  titleNp: string;
  subtitleEn: string;
  subtitleNp: string;
  lockGovernmentLevel?: GovernmentLevel;
  hideProvinceFilter?: boolean;
  showProvinceQuickTabs?: boolean;
  showMunicipalityFilter?: boolean;
  readQueryParams?: boolean;
}

const PAGE_SIZE = 6;

export function VacancyListingView({
  titleEn,
  titleNp,
  subtitleEn,
  subtitleNp,
  lockGovernmentLevel,
  hideProvinceFilter = false,
  showProvinceQuickTabs = false,
  showMunicipalityFilter = true,
  readQueryParams = false,
}: VacancyListingViewProps) {
  const { lang, t } = useLanguage();
  const searchParams = useSearchParams();
  const { vacancies, loading, error, usingSampleData, reload } = useVacancyData();

  const initialFilters: VacancyFilterState = {
    ...DEFAULT_VACANCY_FILTERS,
    governmentLevel: lockGovernmentLevel ?? "all",
  };

  const [filters, setFilters] = useState<VacancyFilterState>(initialFilters);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!readQueryParams) return;
    const q = searchParams.get("q") ?? "";
    const pos = searchParams.get("position");
    const level = searchParams.get("level");
    const province = searchParams.get("province") ?? "";

    setFilters((prev) => ({
      ...prev,
      query: q,
      position:
        pos === "computer_operator" || pos === "assistant_computer_operator"
          ? (pos as TargetPosition)
          : prev.position,
      governmentLevel:
        !lockGovernmentLevel &&
        (level === "federal" || level === "provincial" || level === "local")
          ? (level as GovernmentLevel)
          : prev.governmentLevel,
      province: province || prev.province,
    }));
  }, [readQueryParams, searchParams, lockGovernmentLevel]);

  const filtered = useMemo(
    () =>
      filterVacancies(vacancies, {
        ...filters,
        governmentLevel: lockGovernmentLevel ?? filters.governmentLevel,
      }),
    [vacancies, filters, lockGovernmentLevel]
  );

  const paged = useMemo(
    () => paginateItems(filtered, page, PAGE_SIZE),
    [filtered, page]
  );

  const handleFilterChange = (next: VacancyFilterState) => {
    setFilters(next);
    setPage(1);
  };

  const handleReset = () => {
    setFilters({
      ...DEFAULT_VACANCY_FILTERS,
      governmentLevel: lockGovernmentLevel ?? "all",
    });
    setPage(1);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold text-[#0f294a] sm:text-3xl">
          {t(titleEn, titleNp)}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">{t(subtitleEn, subtitleNp)}</p>

        <div className="mt-5">
          <SearchBar
            value={filters.query}
            onChange={(q) => handleFilterChange({ ...filters, query: q })}
            showSubmitButton
          />
        </div>

        {showProvinceQuickTabs && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleFilterChange({ ...filters, province: "", district: "" })}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                filters.province === ""
                  ? "bg-[#0f294a] text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t("All 7 Provinces", "सबै ७ प्रदेश")}
            </button>
            {NEPAL_PROVINCES.map((prov) => (
              <button
                key={prov.id}
                type="button"
                onClick={() =>
                  handleFilterChange({
                    ...filters,
                    province: prov.name_en,
                    district: "",
                  })
                }
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  filters.province === prov.name_en
                    ? "bg-[#0f294a] text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {lang === "np" ? prov.name_np : prov.name_en}
              </button>
            ))}
          </div>
        )}
      </div>

      {usingSampleData && <SampleDataBanner />}

      <VacancyFilters
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleReset}
        lockGovernmentLevel={lockGovernmentLevel}
        hideProvinceFilter={hideProvinceFilter}
        showMunicipalityFilter={showMunicipalityFilter}
      />

      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          {t(
            `Showing ${filtered.length} matching vacancy record(s)`,
            `${filtered.length} वटा मिल्ने विज्ञापन देखाइँदैछ`
          )}
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton count={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : paged.items.length === 0 ? (
        <EmptyState
          actionLabel={t("Clear All Filters", "सबै फिल्टर हटाउनुहोस्")}
          onAction={handleReset}
        />
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {paged.items.map((vacancy) => (
              <VacancyCard key={vacancy.id} vacancy={vacancy} />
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
