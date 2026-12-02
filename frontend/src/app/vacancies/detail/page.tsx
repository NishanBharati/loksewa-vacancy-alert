"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  ExternalLink,
  FileText,
  GraduationCap,
  Hash,
  MapPin,
  Users,
} from "lucide-react";
import { useVacancyData } from "@/lib/vacancies/useVacancyData";
import { useLanguage } from "@/context/LanguageContext";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DeadlineIndicator } from "@/components/common/DeadlineIndicator";
import { SampleDataBanner } from "@/components/common/SampleDataBanner";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

function VacancyDetailContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const { lang, t } = useLanguage();
  const { vacancies, loading, usingSampleData } = useVacancyData();

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <LoadingSkeleton count={2} />
      </main>
    );
  }

  const vacancy = vacancies.find((v) => v.id === id);

  if (!vacancy) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12 sm:px-6">
        <EmptyState
          title={t("Vacancy notice not found", "विज्ञापन विवरण फेला परेन")}
          description={t(
            "The requested vacancy ID could not be found or has not been published yet.",
            "अनुरोध गरिएको विज्ञापन नम्बर भेटिएन वा प्रकाशित भएको छैन।"
          )}
        />
        <div className="text-center">
          <Link
            href="/vacancies"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f294a] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Back to All Vacancies", "सबै विज्ञापनमा फर्कनुहोस्")}
          </Link>
        </div>
      </main>
    );
  }

  const levelLabels = {
    federal: t("Federal Government (संघीय)", "संघीय सरकार"),
    provincial: t("Provincial Government (प्रदेश)", "प्रदेश सरकार"),
    local: t("Local Government (स्थानीय तह)", "स्थानीय तह"),
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/vacancies"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f294a] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Back to All Vacancies", "सबै विज्ञापनमा फर्कनुहोस्")}
      </Link>

      {usingSampleData && <SampleDataBanner />}

      <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-md bg-[#0f294a] px-3 py-1 text-xs font-semibold text-white">
            {levelLabels[vacancy.government_level]}
          </span>
          <StatusBadge
            status={vacancy.verification_status}
            isSample={vacancy.is_sample}
          />
        </div>

        {/* Bilingual Titles */}
        <h1 className="mt-4 text-2xl font-bold leading-snug text-slate-900">
          {vacancy.title_np}
        </h1>
        <p className="mt-1 text-base font-medium text-slate-700">
          {vacancy.title_en}
        </p>

        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <DeadlineIndicator
            deadline={vacancy.application_deadline}
            doubleFeeDeadline={vacancy.double_fee_deadline}
          />
        </div>

        {/* Structured Details Grid */}
        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Hash className="h-3.5 w-3.5" />
              {t("Advertisement Number", "विज्ञापन नम्बर")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {vacancy.advertisement_number}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Users className="h-3.5 w-3.5" />
              {t("Vacancy Count & Service/Group", "पद संख्या र सेवा/समूह")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {vacancy.number_of_positions} {t("position(s)", "पद")} •{" "}
              {vacancy.service_group}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Building2 className="h-3.5 w-3.5" />
              {t("Recruiting Organization", "विज्ञापन गर्ने निकाय")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {lang === "np" ? vacancy.organization_np : vacancy.organization_en}
            </dd>
            <dd className="text-xs text-slate-500">
              {lang === "np" ? vacancy.organization_en : vacancy.organization_np}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              {t("Province, District & Local Body", "प्रदेश, जिल्ला र स्थानीय तह")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {[vacancy.municipality, vacancy.district, vacancy.province]
                .filter(Boolean)
                .join(", ") || t("Federal / Nationwide", "संघीय / देशभरि")}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              {t("Publication Date", "प्रकाशन मिति")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              BS {vacancy.published_date.bs} ({vacancy.published_date.ad} AD)
            </dd>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              {t("Application & Double-Fee Deadlines", "दरखास्त र दोब्बर दस्तुर मिति")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {t("Single:", "सामान्य:")} BS {vacancy.application_deadline.bs} (
              {vacancy.application_deadline.ad})
            </dd>
            <dd className="mt-0.5 text-xs text-slate-600">
              {vacancy.double_fee_deadline
                ? `${t("Double Fee:", "दोब्बर दस्तुर:")} BS ${
                    vacancy.double_fee_deadline.bs
                  } (${vacancy.double_fee_deadline.ad})`
                : t("Double-fee extension not applicable", "दोब्बर दस्तुर व्यवस्था छैन")}
            </dd>
          </div>
        </dl>

        {/* Extracted Qualifications */}
        <section className="mt-6 border-t border-slate-200 pt-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0f294a]">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            {t("Required Qualifications (Extracted)", "आवश्यक न्यूनतम योग्यता")}
          </h2>
          {vacancy.qualifications_en?.length || vacancy.qualifications_np?.length ? (
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
              {vacancy.qualifications_en?.map((q, i) => (
                <li key={`en-${i}`}>{q}</li>
              ))}
              {vacancy.qualifications_np?.map((q, i) => (
                <li key={`np-${i}`}>{q}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              {t(
                "Qualification details were not automatically extracted for this notice. Please review the original official PDF below.",
                "यस सूचनाको शैक्षिक योग्यता विवरण स्वचालित रूपमा निकालिएको छैन। कृपया तलको आधिकारिक PDF हेर्नुहोस्।"
              )}
            </p>
          )}
        </section>

        {/* Official Links */}
        <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-200 pt-6">
          <a
            href={vacancy.original_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f294a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173b68]"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            {t("Open Original Official PDF", "आधिकारिक PDF खोल्नुहोस्")}
          </a>
          <a
            href={vacancy.original_notice_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t("Visit Original Official Source", "आधिकारिक स्रोत वेबसाइटमा जानुहोस्")}
          </a>
        </div>
      </article>
    </main>
  );
}

export default function VacancyDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <LoadingSkeleton count={2} />
        </div>
      }
    >
      <VacancyDetailContent />
    </Suspense>
  );
}
