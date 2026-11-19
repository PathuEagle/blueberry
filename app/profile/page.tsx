"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import { getInitials } from "@/lib/supabase";
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  LogOut,
  Save,
} from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { user, authLoading, updateUserProfile, uploadAvatar, logout } =
    useBlueberry();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [classYear, setClassYear] = useState("MIDN 4/C");
  const [company, setCompany] = useState("");
  const [major, setMajor] = useState("");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setClassYear(user.classYear || "MIDN 4/C");
      setCompany(user.company || "");
      setMajor(user.major || "");
    }
  }, [user]);

  if (authLoading) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center bg-slate-50">
        <Loader2 className="w-7 h-7 text-[#00205B] animate-spin" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] flex flex-col items-center justify-center bg-slate-50 p-6 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-900">Sign in required</h1>
        <p className="text-sm text-slate-500">
          Sign in with your USNA email to view and customize your profile.
        </p>
        <Link
          href="/"
          className="rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#001845] transition"
        >
          Go to Sign In
        </Link>
      </main>
    );
  }

  // Always derive Alpha cleanly as everything after 'm' and before '@usna.edu'
  const emailAlphaMatch = user.email
    .trim()
    .toLowerCase()
    .match(/^m([^@]+)@usna\.edu$/);
  const displayAlpha = emailAlphaMatch?.[1] || user.alpha || "—";
  const initials = getInitials(user.name, displayAlpha.slice(0, 2) || "US");

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    setUploadingAvatar(true);
    try {
      const res = await uploadAvatar(file);
      if (res.success) {
        setNotice({ type: "success", text: "Profile picture updated!" });
      } else {
        setNotice({
          type: "error",
          text: res.error || "Could not upload profile picture.",
        });
      }
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      const res = await updateUserProfile({
        name: name.trim() || user.name,
        classYear,
        company: company.trim(),
        major: major.trim(),
      });
      if (res.success) {
        setNotice({ type: "success", text: "Profile details saved." });
      } else {
        setNotice({
          type: "error",
          text: res.error || "Failed to save profile.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/");
  };

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Midshipman Profile
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage your profile photo and USNA details
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </header>

        {notice && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
              notice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {notice.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Profile Header Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="h-28 bg-[#00205B] relative">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(197,169,34,0.22),transparent_60%)]" />
          </div>

          <div className="px-6 pb-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
              <div className="flex items-end gap-4">
                {/* Interactive Avatar Upload */}
                <div className="relative group shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="relative w-24 h-24 rounded-full border-4 border-white bg-[#00205B] text-white flex items-center justify-center text-2xl font-bold shadow-md overflow-hidden cursor-pointer"
                    title="Upload profile picture"
                  >
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}

                    <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                      {uploadingAvatar ? (
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      ) : (
                        <Camera className="w-5 h-5 text-white" />
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#00205B] hover:bg-slate-50 cursor-pointer"
                    title="Change photo"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </div>

                {/* Name & Class — sits cleanly next to avatar with zero overlap */}
                <div className="pb-1">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                    {user.name}
                  </h2>
                  <p className="text-sm font-semibold text-[#00205B] mt-0.5">
                    {user.classYear || "MIDN"} • Alpha {displayAlpha}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:pb-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#00205B]" />
                  {uploadingAvatar ? "Uploading..." : "Change Photo"}
                </button>
                <span className="bg-green-100 text-green-800 text-xs font-bold px-3 py-1.5 rounded-full border border-green-200">
                  Active Status
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Institutional Details Form (System Permissions card removed) */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">
              Institutional Details
            </h3>
            <span className="text-xs text-slate-400">
              Alpha &amp; email are tied to your USNA login
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#00205B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Class Year
              </label>
              <select
                value={classYear}
                onChange={(e) => setClassYear(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#00205B] focus:outline-none"
              >
                <option value="MIDN 4/C">MIDN 4/C</option>
                <option value="MIDN 3/C">MIDN 3/C</option>
                <option value="MIDN 2/C">MIDN 2/C</option>
                <option value="MIDN 1/C">MIDN 1/C</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Alpha
              </label>
              <input
                type="text"
                value={displayAlpha}
                disabled
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-mono font-semibold text-slate-600 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                USNA Email
              </label>
              <input
                type="email"
                value={user.email}
                disabled
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-600 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Company
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g., 21st Company"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#00205B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Major
              </label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="e.g., Cyber Operations"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#00205B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-60 transition cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4 text-[#C5A922]" />
              )}
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}