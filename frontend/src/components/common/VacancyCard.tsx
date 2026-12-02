"use client";

import Link from "next/link";
import { Building2, MapPin, Users, FileText, ArrowRight, Hash } from "lucide-react";
import type { VacancyRecord } from "@/types/vacancy";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DeadlineIndicator } from "@/components/common/DeadlineIndicator";
import { useLanguage } from "@/context/LanguageContext";

interface VacancyCardProps {
  vacancy: VacancyRecord;
}

export function VacancyCard({ vacancy }: VacancyCardProps) {
  const { lang, t } = useLanguage();

  const levelBadge: Record<VacancyRecord["government_level"], { label: string; cls: string }> = {
    federal: {
      label: t("Federal", "संघीय"),
      cls: "bg-[#0f294a] text-white",
    },
    provincial: {
      label: t("Provincial", "प्रदेश"),
      cls: "bg-sky-700 text-white",
    },
    local: {
      label: t("Local Level", "स्थानीय तह"),
      cls: "bg-teal-700 text-white",
    },
  };

  const level = levelBadge[vacancy.government_level];
  const primaryTitle = lang === "np" ? vacancy.title_np : vacancy.title_en;
  const secondaryTitle = lang === "np" ? vacancy.title_en : vacancy.title_np;
  const orgName = lang === "np" ? vacancy.organization_np : vacancy.organization_en;

  const locationParts = [
    vacancy.municipality,
    vacancy.district,
    vacancy.province,
  ].filter(Boolean);

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#0f294a]/35 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold ${level.cls}`}
          >
            {level.label}
          </span>
          <StatusBadge
            status={vacancy.verification_status}
            isSample={vacancy.is_sample}
          />
        </div>

        <h3 className="mt-3 text-base font-bold leading-snug text-slate-900">
          <Link
            href={`/vacancies/detail?id=${encodeURIComponent(vacancy.id)}`}
            className="hover:text-[#0f294a] hover:underline"
          >
            {primaryTitle}
          </Link>
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {secondaryTitle}
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="line-clamp-2">{orgName}</span>
          </div>
          <div className="flex items-start gap-2">
            <Hash className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              {t("Ad No:", "वि.नं.:")} <strong>{vacancy.advertisement_number}</strong>
            </span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              {locationParts.length > 0
                ? locationParts.join(", ")
                : t("Nationwide / Federal", "देशभरि / संघीय")}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              {t("Seats:", "पद संख्या:")} <strong>{vacancy.number_of_positions}</strong>
            </span>
          </div>
        </dl>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3.5">
        <DeadlineIndicator
          deadline={vacancy.application_deadline}
          doubleFeeDeadline={vacancy.double_fee_deadline}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <a
            href={vacancy.original_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f294a]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Official PDF", "आधिकारिक PDF")}
          </a>
          <Link
            href={`/vacancies/detail?id=${encodeURIComponent(vacancy.id)}`}
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[#0f294a] transition hover:bg-[#0f294a] hover:text-white"
          >
            {t("View Details", "विवरण हेर्नुहोस्")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
