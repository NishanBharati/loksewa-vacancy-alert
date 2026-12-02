"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  Menu,
  X,
  Languages,
  Bell,
  User,
  Lock,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";

export function Navbar() {
  const pathname = usePathname();
  const { lang, toggleLang, t } = useLanguage();
  const { user, isAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: "/", label: t("Home", "गृहपृष्ठ") },
    { href: "/vacancies", label: t("All Vacancies", "सबै विज्ञापन") },
    { href: "/federal", label: t("Federal", "संघीय") },
    { href: "/provincial", label: t("Provincial", "प्रदेश") },
    { href: "/local", label: t("Local Level", "स्थानीय तह") },
    { href: "/notices", label: t("Exam Notices", "परीक्षा सूचना") },
    { href: "/results", label: t("Results", "नतिजा") },
  ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname?.startsWith(href) ?? false;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      {/* Top official utility strip */}
      <div className="bg-[#0f294a] px-4 py-1.5 text-xs text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span>
            {t(
              "Monitoring Computer Operator & Assistant Computer Operator Vacancies Across Nepal",
              "नेपालभरका कम्प्युटर अपरेटर तथा सहायक कम्प्युटर अपरेटर विज्ञापन निगरानी प्रणाली"
            )}
          </span>
          <div className="flex items-center gap-3">
            <Link href="/preferences" className="inline-flex items-center gap-1 hover:underline">
              <Bell className="h-3 w-3" aria-hidden="true" />
              {t("Alerts", "अलर्ट सेटिङ")}
            </Link>
            <Link href="/admin" className="inline-flex items-center gap-1 hover:underline">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {t("Admin", "प्रशासन")}
            </Link>
          </div>
        </div>
      </div>

      {/* Main navigation bar */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0f294a] text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-[#0f294a] sm:text-base">
              Nepal Loksewa Vacancy Alert
            </span>
            <span className="block text-[11px] font-medium text-slate-600">
              नेपाल लोकसेवा रिक्त पद सूचना
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label={t("Primary navigation", "मुख्य मेनु")} className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                isActive(item.href)
                  ? "bg-[#0f294a] text-white"
                  : "text-slate-700 hover:bg-slate-100 hover:text-[#0f294a]"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t("Switch language", "भाषा परिवर्तन गर्नुहोस्")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Languages className="h-3.5 w-3.5 text-[#0f294a]" aria-hidden="true" />
            <span>{lang === "en" ? "नेपाली" : "EN"}</span>
          </button>

          {user ? (
            <Link
              href={isAdmin ? "/admin" : "/profile"}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:inline-flex"
            >
              <User className="h-3.5 w-3.5 text-[#0f294a]" aria-hidden="true" />
              {user.displayName || t("Profile", "प्रोफाइल")}
            </Link>
          ) : (
            <Link
              href="/auth/login"
              className="hidden rounded-lg bg-[#0f294a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173b68] sm:inline-flex"
            >
              {t("Sign In", "लगइन")}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={t("Toggle menu", "मेनु खोल्नुहोस्")}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          aria-label={t("Mobile navigation", "मोबाइल मेनु")}
          className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive(item.href)
                    ? "bg-[#0f294a] text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <Link
                href={user ? "/profile" : "/auth/login"}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-800"
              >
                {user ? t("Profile", "प्रोफाइल") : t("Sign In", "लगइन")}
              </Link>
              <Link
                href="/preferences"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg bg-slate-100 px-3 py-2 text-center text-xs font-semibold text-[#0f294a]"
              >
                {t("Alert Preferences", "अलर्ट सेटिङ")}
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
