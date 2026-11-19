"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import { extractAlphaFromUsnaEmail, supabase } from "@/lib/supabase";
import {
  Shield,
  Lock,
  Mail,
  Loader2,
  Sparkles,
  CheckCircle2,
  Eye,
  EyeOff,
  AlertTriangle,
  MailCheck,
  User,
  RefreshCw,
} from "lucide-react";

function LoginFormContent() {
  const { user, authLoading, login, signUp } = useBlueberry();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [classYear, setClassYear] = useState("MIDN 4/C");
  const [company, setCompany] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);

  const parsedAlpha = extractAlphaFromUsnaEmail(email);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace("/dashboard");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (searchParams.get("verified") === "1") {
      setMode("signin");
      setSuccessMsg("Your USNA account is confirmed! Sign in below.");
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setShowResend(false);

    if (!parsedAlpha) {
      setError("Email must be in the format mXXXXXX@usna.edu (e.g. m300438@usna.edu).");
      return;
    }

    setIsLoading(true);
    try {
      if (mode === "signin") {
        const result = await login(email, password);
        if (result.success) {
          router.push("/dashboard");
        } else {
          const msg = result.error || "Authentication failed.";
          setError(msg);
          if (/confirm/i.test(msg)) {
            setShowResend(true);
          }
        }
      } else {
        const result = await signUp({
          email,
          password,
          name: fullName,
          company,
          classYear,
        });
        if (result.success) {
          setSuccessMsg(
            result.message ||
              `Confirmation email sent to ${email.trim().toLowerCase()}. Click the link in your inbox to activate your account.`
          );
          setShowResend(true);
          setPassword("");
        } else {
          setError(result.error || "Could not create account.");
        }
      }
    } catch {
      setError("An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!extractAlphaFromUsnaEmail(cleanEmail)) {
      setError("Enter your mXXXXXX@usna.edu email first to resend confirmation.");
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
        setSuccessMsg(`Confirmation link resent to ${cleanEmail}. Check Spam/Junk if it doesn't appear in 1 minute.`);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Navy Crest Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#00205B]/30 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#00205B] text-white shadow-md mb-1">
            <Shield className="w-7 h-7 text-[#C5A922]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Blueberry USNA
          </h1>
          <p className="text-xs text-slate-500">
            United States Naval Academy Academic &amp; QPR Portal
          </p>
        </div>

        {/* Sign In / Sign Up Switcher */}
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setSuccessMsg(null);
              setShowResend(false);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
              mode === "signin"
                ? "bg-white text-[#00205B] shadow-xs"
                : "text-slate-500 hover:text-slate-800"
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
            className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
              mode === "signup"
                ? "bg-white text-[#00205B] shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Sign Up
          </button>
        </div>

        {/* Feature Pill */}
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#00205B] shrink-0 mt-0.5" />
          <p className="text-[11px] text-blue-900 leading-relaxed">
            {mode === "signin"
              ? "Sign in with your confirmed mXXXXXX@usna.edu email to access your courses, grades, and QPR workspace."
              : "Create an account with your mXXXXXX@usna.edu email. We'll send a confirmation link before activating it."}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Pavan Bengeri"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none transition"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                USNA Email
              </label>
              {parsedAlpha && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" />
                  Alpha {parsedAlpha}
                </span>
              )}
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="m300438@usna.edu"
                autoComplete="email"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none transition"
              />
            </div>
          </div>

          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Class
                </label>
                <select
                  value={classYear}
                  onChange={(e) => setClassYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#00205B] focus:outline-none"
                >
                  <option value="MIDN 4/C">MIDN 4/C</option>
                  <option value="MIDN 3/C">MIDN 3/C</option>
                  <option value="MIDN 2/C">MIDN 2/C</option>
                  <option value="MIDN 1/C">MIDN 1/C</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Company (Optional)
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="21st Co."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#00205B] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "signup" ? "Create a password (min 6 chars)" : "••••••••"
                }
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                className="w-full rounded-xl border border-slate-300 pl-10 pr-10 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-start gap-2">
              <MailCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {showResend && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={resending}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-[#00205B] hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
              {resending ? "Resending..." : "Resend Confirmation Email"}
            </button>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00205B] py-3 text-sm font-semibold text-white hover:bg-[#001845] transition shadow-md cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {mode === "signin" ? "Signing in..." : "Creating account..."}
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                {mode === "signin"
                  ? "Sign In to Blueberry"
                  : "Create Account & Send Confirmation"}
              </>
            )}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-slate-100">
          <p className="text-[11px] text-slate-400">
            Restricted to verified mXXXXXX@usna.edu accounts • Powered by Supabase Auth
          </p>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-900 flex items-center justify-center">
          <Loader2 className="w-7 h-7 text-white animate-spin" />
        </main>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}