"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Mail,
  Shield,
  Bell,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Save,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";

export default function ProfilePage() {
  const {
    user,
    userProfile,
    role,
    loading,
    isAdmin,
    signOut,
    updateUserProfile,
  } = useAuth();
  const { t } = useLanguage();

  const [name, setName] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || user?.displayName || "");
      setTelegramChatId(userProfile.telegramChatId || "");
      setTelegramEnabled(Boolean(userProfile.telegramEnabled));
    } else if (user) {
      setName(user.displayName || "");
    }
  }, [user, userProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);
    setSaving(true);
    try {
      await updateUserProfile({
        name,
        telegramChatId,
        telegramEnabled,
      });
      setSavedMessage(
        t(
          "Profile updated in Firestore.",
          "प्रोफाइल विवरण Firestore मा सुरक्षित गरियो।"
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <LoadingSkeleton count={2} />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <User className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {t("Sign in required", "लगइन आवश्यक छ")}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {t(
              "This page is protected. Please sign in to view and manage your Firestore profile.",
              "यो पृष्ठ सुरक्षित छ। आफ्नो प्रोफाइल हेर्न र अद्यावधिक गर्न लगइन गर्नुहोस्।"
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0f294a] text-white">
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {userProfile?.name || user.displayName || t("Registered User", "दर्ता प्रयोगकर्ता")}
              </h1>
              <p className="flex items-center gap-1.5 text-xs text-slate-600">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Sign Out", "लगआउट")}
          </button>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">UID</dt>
            <dd className="mt-1 break-all font-mono text-xs text-slate-800">
              {user.uid}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
              <Shield className="h-3.5 w-3.5" />
              {t("Access Role (Server-Managed)", "प्रयोगकर्ता भूमिका (सर्भरद्वारा नियन्त्रित)")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {isAdmin || role === "admin"
                ? t("Administrator (admin)", "प्रशासक (admin)")
                : t("Standard User (user)", "सामान्य प्रयोगकर्ता (user)")}
            </dd>
          </div>
        </dl>

        {savedMessage && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedMessage}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="mt-6 space-y-4 border-t border-slate-200 pt-6">
          <h2 className="text-sm font-bold text-slate-900">
            {t("Edit Profile Details", "प्रोफाइल विवरण अद्यावधिक गर्नुहोस्")}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t("Full Name", "पूरा नाम")}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t("Telegram Chat ID / Handle", "टेलिग्राम च्याट ID / युजरनेम")}
              </label>
              <input
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="@username or numeric chat id"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => setTelegramEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0f294a]"
            />
            <span>
              {t(
                "Enable Telegram vacancy alerts for my account",
                "मेरो खाताका लागि टेलिग्राम विज्ञापन अलर्ट सक्रिय गर्नुहोस्"
              )}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f294a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? t("Saving...", "सुरक्षित हुँदैछ...")
                : t("Save Profile", "प्रोफाइल सुरक्षित गर्नुहोस्")}
            </button>
            <Link
              href="/preferences"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Bell className="h-3.5 w-3.5" />
              {t("Manage Alert Preferences", "अलर्ट प्राथमिकता मिलाउनुहोस्")}
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                {t("Open Admin Dashboard", "प्रशासन ड्यासबोर्ड खोल्नुहोस्")}
              </Link>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
