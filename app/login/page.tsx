"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import { Shield, Lock, Mail, Loader2, Sparkles, CheckCircle2 } from "lucide-react";

export default function LoginPage() {
  const { login } = useBlueberry();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await login(email, password);
      if (result.success) {
        router.push("/dashboard");
      } else {
        setError(result.error || "Authentication failed.");
      }
    } catch {
      setError("An unexpected error occurred during login.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Navy Crest Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#00205B]/30 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-8 space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#00205B] text-white shadow-md mb-2">
            <Shield className="w-7 h-7 text-[#C5A922]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Blueberry USNA</h1>
          <p className="text-xs text-slate-500">
            United States Naval Academy Academic &amp; QPR Portal
          </p>
        </div>

        {/* Feature Pill */}
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#00205B] shrink-0 mt-0.5" />
          <p className="text-[11px] text-blue-900 leading-relaxed">
            Log in with your USNA email to securely sync Google Classroom courses and save your academic workspace.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">USNA Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="m300438@usna.edu"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password (Google Classroom / USNA SSO)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none transition"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#00205B] py-3 text-sm font-semibold text-white hover:bg-[#001845] transition shadow-md cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Authenticating &amp; Syncing Classroom...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                Sign In to Blueberry
              </>
            )}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-slate-100">
          <p className="text-[11px] text-slate-400">
            Securely encrypted local session storage • GradeMelon architecture
          </p>
        </div>

      </div>
    </main>
  );
}