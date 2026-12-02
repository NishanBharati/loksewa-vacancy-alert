"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signInWithGoogle, isFirebaseReady } = useAuth();
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      router.push("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      router.push("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-2 text-[#0f294a]">
          <LogIn className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-xl font-bold">{t("Sign In", "लगइन गर्नुहोस्")}</h1>
        </div>
        <p className="mt-1.5 text-xs text-slate-600">
          {t(
            "Sign in with your Firebase Authentication account to manage alert preferences or access admin tools.",
            "अलर्ट प्राथमिकता व्यवस्थापन वा प्रशासन पहुँचका लागि लगइन गर्नुहोस्।"
          )}
        </p>

        {!isFirebaseReady && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {t(
              "Firebase Web SDK environment variables are not configured yet. Set NEXT_PUBLIC_FIREBASE_* in frontend/.env.local to enable live sign-in.",
              "Firebase Web SDK कन्फिगर गरिएको छैन। लाइभ लगइनका लागि frontend/.env.local मा NEXT_PUBLIC_FIREBASE_* थप्नुहोस्।"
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
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">
                {t("Password", "पासवर्ड")}
              </label>
              <Link
                href="/auth/forgot-password"
                className="text-xs font-medium text-[#0f294a] hover:underline"
              >
                {t("Forgot password?", "पासवर्ड बिर्सनुभयो?")}
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f294a] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0f294a] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173b68] disabled:opacity-60"
          >
            {submitting ? t("Signing in...", "लगइन हुँदैछ...") : t("Sign In", "लगइन")}
          </button>
        </form>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          {t("Continue with Google", "Google बाट लगइन गर्नुहोस्")}
        </button>

        <p className="mt-5 text-center text-xs text-slate-600">
          {t("Don't have an account?", "खाता छैन?")}{" "}
          <Link href="/auth/register" className="font-semibold text-[#0f294a] hover:underline">
            {t("Register", "दर्ता गर्नुहोस्")}
          </Link>
        </p>
      </div>
    </main>
  );
}
