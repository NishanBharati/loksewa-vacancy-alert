"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Landmark,
  Map,
  Building,
  Monitor,
  Laptop,
  ArrowRight,
  Clock,
  FileSpreadsheet,
  Award,
  BellRing,
} from "lucide-react";
import { SearchBar } from "@/components/common/SearchBar";
import { VacancyCard } from "@/components/common/VacancyCard";
import { NoticeCard } from "@/components/common/NoticeCard";
import { SampleDataBanner } from "@/components/common/SampleDataBanner";
import { DeadlineIndicator } from "@/components/common/DeadlineIndicator";
import { useVacancyData } from "@/lib/vacancies/useVacancyData";
import { useLanguage } from "@/context/LanguageContext";

export default function HomePage() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { vacancies, notices, usingSampleData } = useVacancyData();
  const [heroQuery, setHeroQuery] = useState("");

  const verifiedVacancies = vacancies.filter(
    (v) => v.verification_status === "verified"
  );
  const upcomingDeadlines = [...verifiedVacancies]
    .sort((a, b) => a.application_deadline.ad.localeCompare(b.application_deadline.ad))
    .slice(0, 3);

  const examNotices = notices
    .filter((n) => n.category !== "result" && n.category !== "recommendation")
    .slice(0, 2);

  const recentResults = notices
    .filter((n) => n.category === "result" || n.category === "recommendation")
    .slice(0, 2);

  const handleHeroSearch = () => {
    const q = heroQuery.trim();
    router.push(q ? `/vacancies?q=${encodeURIComponent(q)}` : "/vacancies");
  };

  return (
    <main>
      {/* Hero & Search Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0f294a]/20 bg-[#0f294a]/5 px-3 py-1 text-xs font-semibold text-[#0f294a]">
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              {t(
                "Federal • 7 Provinces • Local Governments",
                "संघीय • ७ प्रदेश • स्थानीय तह निगरानी"
              )}
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0f294a] sm:text-4xl lg:text-5xl">
              {t(
                "Nepal Loksewa Vacancy Alert",
                "नेपाल लोकसेवा रिक्त पद सूचना"
              )}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">
              {t(
                "Official monitoring for Computer Operator (कम्प्युटर अपरेटर) and Assistant Computer Operator (सहायक कम्प्युटर अपरेटर) vacancies, exam routines, and results.",
                "कम्प्युटर अपरेटर तथा सहायक कम्प्युटर अपरेटर पदका विज्ञापन, परीक्षा तालिका र नतिजाहरूको आधिकारिक सूचना प्रणाली।"
              )}
            </p>

            <div className="mt-7">
              <SearchBar
                value={heroQuery}
                onChange={setHeroQuery}
                onSubmit={handleHeroSearch}
                showSubmitButton
              />
            </div>

            {/* Quick Position Filters */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <span className="text-xs font-medium text-slate-500">
                {t("Quick Filters:", "द्रुत छनोट:")}
              </span>
              <Link
                href="/vacancies?position=computer_operator"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f294a] transition hover:border-[#0f294a] hover:bg-[#0f294a] hover:text-white"
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Computer Operator (कम्प्युटर अपरेटर)", "कम्प्युटर अपरेटर")}
              </Link>
              <Link
                href="/vacancies?position=assistant_computer_operator"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0f294a] transition hover:border-[#0f294a] hover:bg-[#0f294a] hover:text-white"
              >
                <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                {t(
                  "Assistant Computer Operator (सहायक कम्प्युटर अपरेटर)",
                  "सहायक कम्प्युटर अपरेटर"
                )}
              </Link>
            </div>
          </div>

          {/* Government Level Categories */}
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <Link
              href="/federal"
              className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-[#0f294a] hover:bg-white hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0f294a] text-white">
                  <Landmark className="h-5 w-5" aria-hidden="true" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#0f294a]" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900">
                {t("Federal Government", "संघीय सरकार")}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t(
                  "Central Public Service Commission (psc.gov.np) recruitment notices.",
                  "लोक सेवा आयोग (psc.gov.np) का संघीय विज्ञापनहरू।"
                )}
              </p>
            </Link>

            <Link
              href="/provincial"
              className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-[#0f294a] hover:bg-white hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-700 text-white">
                  <Map className="h-5 w-5" aria-hidden="true" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-sky-700" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900">
                {t("Provincial Government", "प्रदेश सरकार (७ प्रदेश)")}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t(
                  "All 7 Provincial PSC portals from Koshi to Sudurpashchim.",
                  "कोशीदेखि सुदूरपश्चिमसम्मका सातै प्रदेश लोक सेवा आयोगहरू।"
                )}
              </p>
            </Link>

            <Link
              href="/local"
              className="group rounded-xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-[#0f294a] hover:bg-white hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 text-white">
                  <Building className="h-5 w-5" aria-hidden="true" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-700" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900">
                {t("Local Level Bodies", "स्थानीय तह")}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t(
                  "Municipalities and Rural Municipalities across 77 districts.",
                  "७७ जिल्लाका नगरपालिका तथा गाउँपालिकाका सूचनाहरू।"
                )}
              </p>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        {usingSampleData && <SampleDataBanner />}

        {/* Latest Verified Vacancies & Upcoming Deadlines */}
        <div className="grid gap-8 lg:grid-cols-3">
          <section className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#0f294a]">
                  {t("Latest Verified Vacancies", "पछिल्ला प्रमाणित विज्ञापनहरू")}
                </h2>
                <p className="text-xs text-slate-600">
                  {t(
                    "Verified notices matching Computer Operator & Assistant roles.",
                    "कम्प्युटर अपरेटर र सहायक पदका प्रमाणित विज्ञापनहरू।"
                  )}
                </p>
              </div>
              <Link
                href="/vacancies"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f294a] hover:underline"
              >
                {t("View all", "सबै हेर्नुहोस्")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {verifiedVacancies.slice(0, 4).map((vacancy) => (
                <VacancyCard key={vacancy.id} vacancy={vacancy} />
              ))}
            </div>
          </section>

          {/* Upcoming Deadlines Sidebar */}
          <aside className="space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#0f294a]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#0f294a]">
                {t("Upcoming Deadlines", "नजिकिँदै गरेका म्यादहरू")}
              </h2>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              {upcomingDeadlines.map((item) => (
                <div
                  key={item.id}
                  className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0"
                >
                  <Link
                    href={`/vacancies/detail?id=${encodeURIComponent(item.id)}`}
                    className="block text-sm font-semibold text-slate-900 hover:text-[#0f294a] hover:underline"
                  >
                    {lang === "np" ? item.title_np : item.title_en}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {lang === "np" ? item.organization_np : item.organization_en}
                  </p>
                  <div className="mt-2">
                    <DeadlineIndicator
                      deadline={item.application_deadline}
                      compact
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#0f294a]/20 bg-[#0f294a] p-5 text-white">
              <h3 className="text-sm font-bold">
                {t("Instant Telegram Alerts", "तत्काल टेलिग्राम अलर्ट")}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                {t(
                  "Configure your position and province filters to receive free alerts as soon as official notices are verified.",
                  "आफ्नो पद र प्रदेश अनुसार निःशुल्क अलर्ट प्राप्त गर्न प्राथमिकता सेट गर्नुहोस्।"
                )}
              </p>
              <Link
                href="/preferences"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#0f294a] hover:bg-slate-100"
              >
                {t("Configure Preferences", "अलर्ट सेटिङ मिलाउनुहोस्")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>
        </div>

        {/* Recent Examination Notices & Results */}
        <div className="grid gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-[#0f294a]" aria-hidden="true" />
                <h2 className="text-xl font-bold text-[#0f294a]">
                  {t("Recent Examination Notices", "पछिल्ला परीक्षा सूचनाहरू")}
                </h2>
              </div>
              <Link
                href="/notices"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f294a] hover:underline"
              >
                {t("All notices", "सबै सूचना")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-4">
              {examNotices.map((notice) => (
                <NoticeCard key={notice.id} notice={notice} />
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#0f294a]" aria-hidden="true" />
                <h2 className="text-xl font-bold text-[#0f294a]">
                  {t("Recent Results", "पछिल्ला नतिजा तथा सिफारिस")}
                </h2>
              </div>
              <Link
                href="/results"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f294a] hover:underline"
              >
                {t("All results", "सबै नतिजा")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-4">
              {recentResults.map((notice) => (
                <NoticeCard key={notice.id} notice={notice} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
