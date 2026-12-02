"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function RegisterPage() {
  const router = useRouter();
  const { register, isFirebaseReady } = useAuth();
  const { t } = useLanguage();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError(t("Password must be at least 8 characters.", "पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ।"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("Passwords do not match.", "पासवर्ड मिलेन।"));
      return;
    }

    setSubmitting(true);
    try {
      await register(name, email, password);
      router.push("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2 text-[#0f294a]">
          <UserPlus className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-xl font-bold">{t("Create Account", "नयाँ खाता खोल्नुहोस्")}</h1>
        </div>
        <p className="mt-1.5 text-xs text-slate-600">
          {t(
            "Register to save your target positions, provinces, and Telegram alert preferences.",
            "आफ्नो लक्षित पद र प्रदेश अनुसार अलर्ट प्राथमिकता सुरक्षित गर्न दर्ता गर्नुहोस्।"
          )}
        </p>

        {!isFirebaseReady && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {t(
              "Firebase Authentication is not configured yet. Add NEXT_PUBLIC_FIREBASE_* in frontend/.env.local.",
              "Firebase Authentication कन्फिगर गरिएको छैन।"
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Full Name", "पूरा नाम")}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. Sita Sharma", "उदा. सीता शर्मा")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Email Address", "इमेल ठेगाना")}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Password", "पासवर्ड")}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("Minimum 8 characters", "कम्तीमा ८ अक्षर")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {t("Confirm Password", "पासवर्ड पुष्टि गर्नुहोस्")}
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0f294a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
          >
            {submitting
              ? t("Creating account...", "खाता खुल्दैछ...")
              : t("Register", "दर्ता गर्नुहोस्")}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          {t("Already registered?", "पहिले नै खाता छ?")}{" "}
          <Link href="/auth/login" className="font-semibold text-[#0f294a] hover:underline">
            {t("Sign In", "लगइन गर्नुहोस्")}
          </Link>
        </p>
      </div>
    </main>
  );
}
