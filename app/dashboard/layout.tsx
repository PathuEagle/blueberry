"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import Link from "next/link";
import { Shield, LogOut, User } from "lucide-react";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useBlueberry();
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    if (!user) {
      router.push("/login");
    }
  }, [user, router]);

  // Prevent server/client HTML mismatch during SSR hydration
  if (!isMounted || !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-pulse text-slate-400 text-sm font-medium">Loading Blueberry...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00205B] flex items-center justify-center text-white shadow-sm">
              <Shield className="w-5 h-5 text-[#C5A922]" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base tracking-tight">Blueberry</span>
              <span className="ml-2 text-[10px] font-semibold bg-blue-50 text-[#00205B] px-2 py-0.5 rounded-md">USNA</span>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl font-medium">
              <User className="w-3.5 h-3.5 text-[#00205B]" />
              <span>{user.name} ({user.email})</span>
            </div>
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </nav>

      <div className="flex-1">
        {children}
      </div>
    </div>
  );
}