"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  Send,
  AlertCircle,
  Lock,
} from "lucide-react";
import type {
  GovernmentLevel,
  NotificationPreferences,
  TargetPosition,
} from "@/types/vacancy";
import { NEPAL_PROVINCES } from "@/data/nepalGeography";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { getFirebaseClient } from "@/lib/firebase/client";
import {
  DEFAULT_USER_PREFERENCES,
  getUserPreferences,
  saveUserPreferences,
  unsubscribeUserAlerts,
} from "@/lib/firebase/firestore";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

const PREFS_STORAGE_KEY = "nlva_notification_preferences";

const INITIAL_PREFS: NotificationPreferences = {
  ...DEFAULT_USER_PREFERENCES,
  telegram_enabled: true,
};

export default function PreferencesPage() {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading, isFirebaseReady } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPreferences>(INITIAL_PREFS);
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (isFirebaseReady && user) {
        const { db } = getFirebaseClient();
        if (db) {
          setLoadingPrefs(true);
          setError(null);
          try {
            const remotePrefs = await getUserPreferences(db, user.uid);
            setPrefs(remotePrefs);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load preferences from Firestore."
            );
          } finally {
            setLoadingPrefs(false);
          }
          return;
        }
      }

      if (!isFirebaseReady) {
        try {
          const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
          if (raw) {
            setPrefs({ ...INITIAL_PREFS, ...JSON.parse(raw) });
          }
        } catch {
          // Ignore invalid local storage
        }
      }
    };

    if (!authLoading) {
      void load();
    }
  }, [authLoading, isFirebaseReady, user]);

  const toggleArrayValue = <T extends string>(arr: T[], value: T): T[] =>
    arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);

    if (prefs.positions.length === 0) {
      setError(
        t(
          "Please select at least one target position.",
          "कृपया कम्तीमा एक लक्षित पद छान्नुहोस्।"
        )
      );
      return;
    }
    if (prefs.government_levels.length === 0) {
      setError(
        t(
          "Please select at least one government level.",
          "कृपया कम्तीमा एक सरकारी तह छान्नुहोस्।"
        )
      );
      return;
    }

    setSaving(true);
    try {
      const { db } = getFirebaseClient();
      if (isFirebaseReady && user && db) {
        await saveUserPreferences(db, user, prefs);
        setSavedMessage(
          t(
            "Preferences saved to Firestore (users & subscriptions).",
            "प्राथमिकताहरू Firestore मा सफलतापूर्वक सुरक्षित गरियो।"
          )
        );
      } else {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
        setSavedMessage(
          t(
            "Preferences saved locally (Firebase not configured).",
            "प्राथमिकता स्थानीय रूपमा सुरक्षित गरियो।"
          )
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save notification preferences."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUnsubscribe = async () => {
    setError(null);
    setSavedMessage(null);
    setSaving(true);
    try {
      const updated: NotificationPreferences = {
        ...prefs,
        telegram_enabled: false,
        email_digest_enabled: false,
      };
      const { db } = getFirebaseClient();
      if (isFirebaseReady && user && db) {
        await unsubscribeUserAlerts(db, user);
        setPrefs(updated);
        setSavedMessage(
          t(
            "You have unsubscribed from all Telegram and digest alerts.",
            "तपाईंले सबै टेलिग्राम तथा डाइजेस्ट अलर्टबाट अनसब्स्क्राइब गर्नुभएको छ।"
          )
        );
      } else {
        setPrefs(updated);
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(updated));
        setSavedMessage(
          t(
            "Alerts paused locally (Firebase not configured).",
            "स्थानीय रूपमा अलर्टहरू रोकिएका छन्।"
          )
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to unsubscribe from alerts."
      );
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loadingPrefs) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <LoadingSkeleton count={3} />
      </main>
    );
  }

  if (isFirebaseReady && !user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {t("Sign in required", "लगइन आवश्यक छ")}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {t(
              "Sign in to save your Computer Operator / Assistant Computer Operator alert preferences and preferred provinces to Cloud Firestore.",
              "तपाईंको पद, तह र प्रदेश अलर्ट प्राथमिकताहरू Firestore मा सुरक्षित गर्न लगइन गर्नुहोस्।"
            )}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-lg bg-[#0f294a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173b68]"
            >
              {t("Sign In", "लगइन")}
            </Link>
            <Link
              href="/auth/register"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {t("Register", "दर्ता गर्नुहोस्")}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2.5 text-[#0f294a]">
          <Bell className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-2xl font-bold">
            {t("Notification Preferences", "अलर्ट तथा सूचना प्राथमिकता")}
          </h1>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">
          {t(
            "Choose which positions, government levels, and provinces you want to track via Telegram Bot alerts.",
            "टेलिग्राम बोट मार्फत कुन पद, तह र प्रदेशको सूचना पाउने भनी छान्नुहोस्।"
          )}
        </p>

        {savedMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedMessage}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-6 space-y-6">
          {/* Telegram Channel / Bot Info */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Send className="h-4 w-4 text-[#0f294a]" aria-hidden="true" />
                {t("Telegram Bot Alerts (Free Tier)", "टेलिग्राम बोट अलर्ट (निःशुल्क)")}
              </div>
              <input
                type="checkbox"
                checked={prefs.telegram_enabled}
                onChange={(e) =>
                  setPrefs({ ...prefs, telegram_enabled: e.target.checked })
                }
                aria-label="Enable Telegram alerts"
                className="h-4 w-4 accent-[#0f294a]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t("Telegram Chat ID or Handle (Optional)", "टेलिग्राम च्याट ID वा युजरनेम")}
              </label>
              <input
                type="text"
                value={prefs.telegram_username}
                onChange={(e) =>
                  setPrefs({ ...prefs, telegram_username: e.target.value })
                }
                placeholder="@your_telegram_handle or numeric chat ID"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
              />
            </div>
          </section>

          {/* Positions */}
          <section>
            <h2 className="text-sm font-semibold text-slate-900">
              {t("Target Positions", "लक्षित पदहरू")}
            </h2>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    id: "computer_operator",
                    label: t("Computer Operator (कम्प्युटर अपरेटर)", "कम्प्युटर अपरेटर"),
                  },
                  {
                    id: "assistant_computer_operator",
                    label: t(
                      "Assistant Computer Operator (सहायक कम्प्युटर अपरेटर)",
                      "सहायक कम्प्युटर अपरेटर"
                    ),
                  },
                ] as { id: TargetPosition; label: string }[]
              ).map((pos) => (
                <label
                  key={pos.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={prefs.positions.includes(pos.id)}
                    onChange={() =>
                      setPrefs({
                        ...prefs,
                        positions: toggleArrayValue(prefs.positions, pos.id),
                      })
                    }
                    className="h-4 w-4 accent-[#0f294a]"
                  />
                  <span>{pos.label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Government Levels */}
          <section>
            <h2 className="text-sm font-semibold text-slate-900">
              {t("Government Levels", "सरकारी तहहरू")}
            </h2>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {(
                [
                  { id: "federal", label: t("Federal", "संघीय") },
                  { id: "provincial", label: t("Provincial", "प्रदेश") },
                  { id: "local", label: t("Local Level", "स्थानीय तह") },
                ] as { id: GovernmentLevel; label: string }[]
              ).map((lvl) => (
                <label
                  key={lvl.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={prefs.government_levels.includes(lvl.id)}
                    onChange={() =>
                      setPrefs({
                        ...prefs,
                        government_levels: toggleArrayValue(
                          prefs.government_levels,
                          lvl.id
                        ),
                      })
                    }
                    className="h-4 w-4 accent-[#0f294a]"
                  />
                  <span>{lvl.label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Provinces */}
          <section>
            <h2 className="text-sm font-semibold text-slate-900">
              {t("Provinces to Monitor", "निगरानी गरिने प्रदेशहरू")}
            </h2>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {NEPAL_PROVINCES.map((prov) => (
                <label
                  key={prov.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 p-2.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={prefs.provinces.includes(prov.name_en)}
                    onChange={() =>
                      setPrefs({
                        ...prefs,
                        provinces: toggleArrayValue(prefs.provinces, prov.name_en),
                      })
                    }
                    className="h-4 w-4 accent-[#0f294a]"
                  />
                  <span>{lang === "np" ? prov.name_np : prov.name_en}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Deadline Reminder */}
          <section>
            <label className="block text-sm font-semibold text-slate-900">
              {t("Deadline Reminder Window", "म्याद सकिनु अघिको रिमाइन्डर")}
            </label>
            <select
              value={prefs.deadline_reminder_days}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  deadline_reminder_days: Number(e.target.value) as 3 | 7 | 14,
                })
              }
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-64 focus:border-[#0f294a] focus:outline-none"
            >
              <option value={3}>{t("3 days before deadline", "३ दिन अगाडि")}</option>
              <option value={7}>{t("7 days before deadline", "७ दिन अगाडि")}</option>
              <option value={14}>{t("14 days before deadline", "१४ दिन अगाडि")}</option>
            </select>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0f294a] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
            >
              {saving
                ? t("Saving...", "सुरक्षित हुँदैछ...")
                : t("Save Preferences", "प्राथमिकता सुरक्षित गर्नुहोस्")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleUnsubscribe}
              className="rounded-lg border border-rose-300 bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
            >
              {t(
                "Pause / Unsubscribe from All Alerts",
                "सबै अलर्ट रोक्नुहोस् / अनसब्स्क्राइब गर्नुहोस्"
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
