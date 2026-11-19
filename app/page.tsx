"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { useBlueberry } from "@/lib/store";
import { extractAlphaFromUsnaEmail, supabase } from "@/lib/supabase";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MailCheck,
  RefreshCw,
} from "lucide-react";

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, login, signUp } = useBlueberry();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [classYear, setClassYear] = useState("MIDN 4/C");
  const [company, setCompany] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const verifiedParam = searchParams.get("verified");

  useEffect(() => {
    if (!authLoading && user) {
      router.replace("/dashboard");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (verifiedParam === "1") {
      setSuccessMsg("Your USNA account is confirmed! Sign in below.");
      setMode("signin");
    }
  }, [verifiedParam]);

  const parsedAlpha = extractAlphaFromUsnaEmail(email);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setShowResend(false);

    if (!parsedAlpha) {
      setError(
        "Email must be in the format mXXXXXX@usna.edu (e.g. m300438@usna.edu)."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signin") {
        const res = await login(email, password);
        if (!res.success) {
          const msg = res.error || "Invalid email or password.";
          setError(msg);
          if (/confirm/i.test(msg)) setShowResend(true);
          return;
        }
        router.push("/dashboard");
      } else {
        const res = await signUp({
          email,
          password,
          name: fullName,
          company,
          classYear,
        });
        if (!res.success) {
          setError(res.error || "Could not create account.");
          return;
        }
        setSuccessMsg(
          res.message ||
            "Confirmation email sent! Click the link in your @usna.edu inbox to activate your account."
        );
        setShowResend(true);
        setPassword("");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!extractAlphaFromUsnaEmail(cleanEmail)) {
      setError("Enter your mXXXXXX@usna.edu email first.");
      return;
    }
    setResending(true);
    setError(null);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (resendErr) {
        setError(resendErr.message);
      } else {
        setSuccessMsg(`Confirmation link resent to ${cleanEmail}.`);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-3.5rem)] grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Column: Clean Institutional Panel */}
      <section className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#00205B] p-12 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(197,169,34,0.16),transparent_55%)] pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <Image
            src="/icon.jpg"
            alt="USNA Blueberry Seal"
            width={44}
            height={44}
            className="rounded-full ring-2 ring-[#C5A922]/70"
            priority
          />
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              United States Naval Academy
            </p>
            <p className="text-xs text-blue-200/80">
              Academic Workspace &amp; Gradebook
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-sm space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C5A922]">
            Project Blueberry
          </p>
          <h1 className="text-3xl font-semibold tracking-tight leading-snug text-white">
            Courses, weighted grades, and syllabus deadlines in one place.
          </h1>
          <p className="text-sm leading-relaxed text-blue-100/75">
            Track live course averages, parse syllabus calendars automatically,
            scan Blackboard gradebooks, and simulate your QPR across the semester.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-blue-200/60">
          <span>Annapolis, MD</span>
          <span>Ex Scientia Tridens</span>
        </div>
      </section>

      {/* Right Column: Sign-In / Sign-Up Form */}
      <section className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 bg-slate-50/50">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <div className="mb-5 flex items-center gap-3 lg:hidden">
              <Image
                src="/icon.jpg"
                alt="USNA Blueberry Seal"
                width={40}
                height={40}
                className="rounded-full ring-1 ring-slate-200"
                priority
              />
              <span className="text-lg font-semibold text-slate-900">
                Blueberry
              </span>
            </div>

            <div className="inline-flex w-full rounded-xl bg-slate-200/70 p-1 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setSuccessMsg(null);
                  setShowResend(false);
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                  mode === "signin"
                    ? "bg-white text-[#00205B] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                  setSuccessMsg(null);
                  setShowResend(false);
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                  mode === "signup"
                    ? "bg-white text-[#00205B] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign Up
              </button>
            </div>

            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {mode === "signin"
                ? "Sign in to your account"
                : "Create your USNA account"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === "signin"
                ? "Use your confirmed mXXXXXX@usna.edu email and password."
                : "We'll send a confirmation link to your @usna.edu inbox before activating."}
            </p>
          </div>

          {successMsg && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 flex items-start gap-2.5">
              <MailCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-200/90 bg-white p-6 shadow-xs"
          >
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="fullName"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Pavan Bengeri"
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-slate-700"
                >
                  USNA Email
                </label>
                {parsedAlpha && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" />
                    Alpha {parsedAlpha}
                  </span>
                )}
              </div>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="m300438@usna.edu"
                autoComplete="email"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
              />
            </div>

            {mode === "signup" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="classYear"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Class
                  </label>
                  <select
                    id="classYear"
                    value={classYear}
                    onChange={(e) => setClassYear(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00205B] focus:outline-none"
                  >
                    <option value="MIDN 4/C">MIDN 4/C</option>
                    <option value="MIDN 3/C">MIDN 3/C</option>
                    <option value="MIDN 2/C">MIDN 2/C</option>
                    <option value="MIDN 1/C">MIDN 1/C</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="company"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Company (Optional)
                  </label>
                  <input
                    id="company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g., 21st Co."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs font-medium text-slate-500 hover:text-[#00205B] transition cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "signup"
                    ? "Create a password (min 6 chars)"
                    : "Enter your password"
                }
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                minLength={6}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
              />
            </div>

            {showResend && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={resending}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-[#00205B] hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`}
                />
                {resending ? "Resending..." : "Resend Confirmation Email"}
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#00205B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#001845] focus:outline-none focus:ring-2 focus:ring-[#00205B] focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === "signin"
                ? isSubmitting
                  ? "Signing in..."
                  : "Sign in"
                : isSubmitting
                ? "Creating account..."
                : "Create Account & Send Confirmation"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            Restricted to verified mXXXXXX@usna.edu accounts.
          </p>
        </div>
      </section>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center bg-slate-50">
          <Loader2 className="w-7 h-7 text-[#00205B] animate-spin" />
        </main>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}