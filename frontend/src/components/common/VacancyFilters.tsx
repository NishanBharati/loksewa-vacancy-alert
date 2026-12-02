"use client";

import { useState } from "react";
import { SlidersHorizontal, RotateCcw, ChevronDown, ChevronUp } from "lucide-react";
import type {
  GovernmentLevel,
  TargetPosition,
  VacancyFilterState,
  VerificationStatus,
} from "@/types/vacancy";
import { ALL_DISTRICTS, NEPAL_PROVINCES } from "@/data/nepalGeography";
import { useLanguage } from "@/context/LanguageContext";

interface VacancyFiltersProps {
  filters: VacancyFilterState;
  onChange: (next: VacancyFilterState) => void;
  onReset: () => void;
  lockGovernmentLevel?: GovernmentLevel;
  hideProvinceFilter?: boolean;
  showMunicipalityFilter?: boolean;
  showStatusFilter?: boolean;
}

export function VacancyFilters({
  filters,
  onChange,
  onReset,
  lockGovernmentLevel,
  hideProvinceFilter = false,
  showMunicipalityFilter = true,
  showStatusFilter = true,
}: VacancyFiltersProps) {
  const { lang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedProvinceObj = NEPAL_PROVINCES.find(
    (p) => p.name_en === filters.province
  );
  const districtOptions = selectedProvinceObj
    ? selectedProvinceObj.districts
    : ALL_DISTRICTS;

  const update = <K extends keyof VacancyFilterState>(
    key: K,
    value: VacancyFilterState[K]
  ) => {
    const next = { ...filters, [key]: value };
    if (key === "province") {
      next.district = "";
    }
    onChange(next);
  };

  return (
    <section
      aria-label={t("Vacancy filters", "विज्ञापन फिल्टरहरू")}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-[#0f294a]" aria-hidden="true" />
          <span>{t("Filter Vacancies", "विज्ञापन छान्नुहोस्")}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Reset", "रिसेट")}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 md:hidden"
          >
            {mobileOpen ? (
              <>
                {t("Hide", "लुकाउनुहोस्")}
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                {t("Filters", "फिल्टर")}
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      <div
        className={`mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 ${
          mobileOpen ? "grid" : "hidden md:grid"
        }`}
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {t("Position", "पद")}
          </label>
          <select
            value={filters.position}
            onChange={(e) =>
              update("position", e.target.value as TargetPosition | "all")
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
          >
            <option value="all">{t("All Target Positions", "सबै लक्षित पदहरू")}</option>
            <option value="computer_operator">
              {t("Computer Operator", "कम्प्युटर अपरेटर")}
            </option>
            <option value="assistant_computer_operator">
              {t("Assistant Computer Operator", "सहायक कम्प्युटर अपरेटर")}
            </option>
          </select>
        </div>

        {!lockGovernmentLevel && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Government Level", "सरकारी तह")}
            </label>
            <select
              value={filters.governmentLevel}
              onChange={(e) =>
                update(
                  "governmentLevel",
                  e.target.value as GovernmentLevel | "all"
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
            >
              <option value="all">{t("All Levels", "सबै तह")}</option>
              <option value="federal">{t("Federal (संघीय)", "संघीय")}</option>
              <option value="provincial">{t("Provincial (प्रदेश)", "प्रदेश")}</option>
              <option value="local">{t("Local Level (स्थानीय तह)", "स्थानीय तह")}</option>
            </select>
          </div>
        )}

        {!hideProvinceFilter && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Province", "प्रदेश")}
            </label>
            <select
              value={filters.province}
              onChange={(e) => update("province", e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
            >
              <option value="">{t("All 7 Provinces", "सबै ७ प्रदेश")}</option>
              {NEPAL_PROVINCES.map((prov) => (
                <option key={prov.id} value={prov.name_en}>
                  {lang === "np" ? prov.name_np : prov.name_en}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {t("District", "जिल्ला")}
          </label>
          <select
            value={filters.district}
            onChange={(e) => update("district", e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
          >
            <option value="">{t("All Districts", "सबै जिल्ला")}</option>
            {districtOptions.map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
        </div>

        {showMunicipalityFilter && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Municipality / Rural Mun.", "नगर / गाउँपालिका")}
            </label>
            <input
              type="text"
              value={filters.municipality}
              onChange={(e) => update("municipality", e.target.value)}
              placeholder={t("e.g. Godawari, Siyari...", "उदा. गोदावरी...")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {t("Organization", "निकाय / आयोग")}
          </label>
          <input
            type="text"
            value={filters.organization}
            onChange={(e) => update("organization", e.target.value)}
            placeholder={t("PSC, Provincial PSC...", "लोक सेवा आयोग...")}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f294a] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {t("Published From (AD)", "प्रकाशन मिति देखि")}
          </label>
          <input
            type="date"
            value={filters.publishedFrom}
            onChange={(e) => update("publishedFrom", e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {t("Deadline Before (AD)", "अन्तिम मिति सम्म")}
          </label>
          <input
            type="date"
            value={filters.deadlineBefore}
            onChange={(e) => update("deadlineBefore", e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
          />
        </div>

        {showStatusFilter && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Vacancy Status", "प्रमाणीकरण अवस्था")}
            </label>
            <select
              value={filters.status}
              onChange={(e) =>
                update("status", e.target.value as VerificationStatus | "all")
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f294a] focus:outline-none"
            >
              <option value="verified">{t("Verified Only", "प्रमाणित मात्र")}</option>
              <option value="all">{t("All Statuses", "सबै अवस्था")}</option>
              <option value="pending_review">{t("Pending Review", "समीक्षाधीन")}</option>
              <option value="archived">{t("Archived", "सङ्ग्रहित")}</option>
            </select>
          </div>
        )}
      </div>
    </section>
  );
}
