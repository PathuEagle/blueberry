"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

export default function Home() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    router.push("/dashboard");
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
            and stay synced with Google Calendar across the semester.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-blue-200/60">
          <span>Annapolis, MD</span>
          <span>Ex Scientia Tridens</span>
        </div>
      </section>

      {/* Right Column: Sign-In Form */}
      <section className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 bg-slate-50/50">
        <div className="w-full max-w-sm">
          <div className="mb-8">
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
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Use your USNA username and password to continue.
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className="space-y-4 rounded-xl border border-slate-200/90 bg-white p-6 shadow-xs"
          >
            <div>
              <label
                htmlFor="username"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                USNA Username
              </label>
              <div className="relative">
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="m300438"
                  autoComplete="username"
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-20 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  @usna.edu
                </span>
              </div>
            </div>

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
                  className="text-xs font-medium text-slate-500 hover:text-[#00205B] transition"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 w-full rounded-lg bg-[#00205B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#001845] focus:outline-none focus:ring-2 focus:ring-[#00205B] focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            Authorized USNA users only. Sessions are tied to your academy account.
          </p>
        </div>
      </section>
    </main>
  );
}