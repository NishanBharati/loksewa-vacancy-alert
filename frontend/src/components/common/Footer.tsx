"use client";

import Link from "next/link";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import { useLanguage } from "@/context/LanguageContext";

export function Footer() {
  const { lang, t } = useLanguage();

  return (
    <footer className="mt-16 border-t border-slate-200 bg-[#0f294a] text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <span className="text-base font-bold">Nepal Loksewa Vacancy Alert</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {t(
                "Independent public monitoring tool tracking Computer Operator & Assistant Computer Operator recruitment notices across Federal, Provincial, and Local levels of Nepal.",
                "नेपालका संघीय, प्रदेश र स्थानीय तहका कम्प्युटर अपरेटर र सहायक कम्प्युटर अपरेटर विज्ञापनहरू निगरानी गर्ने स्वतन्त्र सूचना पोर्टल।"
              )}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              {t("Official Federal & Local Portals", "संघीय तथा स्थानीय आधिकारिक स्रोत")}
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <a
                  href="https://psc.gov.np"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white hover:underline"
                >
                  Public Service Commission (psc.gov.np)
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://mofaga.gov.np"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white hover:underline"
                >
                  Ministry of Federal Affairs (mofaga.gov.np)
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://nepal.gov.np"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white hover:underline"
                >
                  Government of Nepal Portal (nepal.gov.np)
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              {t("Provincial PSC Sources", "प्रदेश लोक सेवा आयोग स्रोतहरू")}
            </h3>
            <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs">
              {NEPAL_PROVINCES.map((prov) => (
                <li key={prov.id}>
                  <a
                    href={prov.psc_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white hover:underline"
                  >
                    {lang === "np" ? prov.name_np : prov.name_en}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              {t("Platform Navigation", "पोर्टल लिङ्कहरू")}
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/vacancies" className="hover:text-white hover:underline">
                  {t("All Vacancies", "सबै विज्ञापन")}
                </Link>
              </li>
              <li>
                <Link href="/notices" className="hover:text-white hover:underline">
                  {t("Examination Notices", "परीक्षा सूचना")}
                </Link>
              </li>
              <li>
                <Link href="/results" className="hover:text-white hover:underline">
                  {t("Results & Recommendations", "नतिजा तथा सिफारिस")}
                </Link>
              </li>
              <li>
                <Link href="/preferences" className="hover:text-white hover:underline">
                  {t("Notification Preferences", "अलर्ट प्राथमिकता")}
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white hover:underline">
                  {t("Admin Dashboard", "प्रशासन ड्यासबोर्ड")}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-white/15 pt-6 text-xs text-slate-300 sm:flex sm:items-center sm:justify-between">
          <p>
            {t(
              "Disclaimer: Always verify final deadlines and application instructions against the linked official government PDF notice.",
              "अस्वीकरण: आवेदन दिनुअघि सधैं आधिकारिक सरकारी PDF सूचनामा मिति र विवरण यकिन गर्नुहोस्।"
            )}
          </p>
          <p className="mt-2 sm:mt-0">
            © 2026 Nepal Loksewa Vacancy Alert
          </p>
        </div>
      </div>
    </footer>
  );
}
