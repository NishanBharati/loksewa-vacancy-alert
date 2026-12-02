"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reset link.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2 text-[#0f294a]">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-xl font-bold">
            {t("Reset Password", "पासवर्ड रिसेट गर्नुहोस्")}
          </h1>
        </div>
        <p className="mt-1.5 text-xs text-slate-600">
          {t(
            "Enter your registered email address and Firebase Authentication will send a password reset link.",
            "तपाईंको इमेल ठेगाना प्रविष्ट गर्नुहोस्, पासवर्ड रिसेट लिङ्क पठाइनेछ।"
          )}
        </p>

        {sent && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {t(
                "Password reset email sent. Please check your inbox.",
                "पासवर्ड रिसेट इमेल पठाइएको छ। कृपया इनबक्स जाँच गर्नुहोस्।"
              )}
            </span>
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0f294a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173b68] disabled:opacity-60"
          >
            {submitting
              ? t("Sending...", "पठाइँदैछ...")
              : t("Send Reset Link", "रिसेट लिङ्क पठाउनुहोस्")}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          <Link href="/auth/login" className="font-semibold text-[#0f294a] hover:underline">
            &larr; {t("Back to Sign In", "लगइनमा फर्कनुहोस्")}
          </Link>
        </p>
      </div>
    </main>
  );
}
