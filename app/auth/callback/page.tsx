"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";

function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [message, setMessage] = useState("Confirming your USNA account...");

  useEffect(() => {
    let active = true;

    const verify = async () => {
      try {
        const errorDesc = searchParams.get("error_description");
        if (errorDesc) {
          throw new Error(errorDesc);
        }

        const code = searchParams.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          // Handles implicit hash tokens automatically via detectSessionInUrl
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          if (!data.session) {
            // Account may be confirmed without an active browser session yet
            if (active) {
              setStatus("success");
              setMessage("Email confirmed! Redirecting you to sign in...");
              setTimeout(() => router.replace("/?verified=1"), 1500);
            }
            return;
          }
        }

        if (active) {
          setStatus("success");
          setMessage("Account verified! Taking you to your dashboard...");
          setTimeout(() => router.replace("/dashboard"), 1200);
        }
      } catch (err) {
        if (active) {
          setStatus("error");
          setMessage(
            err instanceof Error
              ? err.message
              : "Confirmation link is invalid or expired. Try signing up or logging in again."
          );
        }
      }
    };

    verify();
    return () => {
      active = false;
    };
  }, [router, searchParams]);

  return (
    <main className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        {status === "verifying" && (
          <Loader2 className="w-10 h-10 text-[#00205B] animate-spin mx-auto" />
        )}
        {status === "success" && (
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
        )}
        {status === "error" && (
          <AlertTriangle className="w-10 h-10 text-red-600 mx-auto" />
        )}

        <h1 className="text-lg font-bold text-slate-900">
          {status === "verifying"
            ? "Verifying Account"
            : status === "success"
            ? "USNA Account Confirmed"
            : "Verification Failed"}
        </h1>
        <p className="text-sm text-slate-600">{message}</p>

        {status === "error" && (
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#001845] transition"
          >
            Back to Sign In
          </Link>
        )}
      </div>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center bg-slate-50">
          <Loader2 className="w-8 h-8 text-[#00205B] animate-spin" />
        </main>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}