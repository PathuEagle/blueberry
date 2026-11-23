"use client";

import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import { getInitials } from "@/lib/supabase";

function NavbarContent() {
  const pathname = usePathname();
  const { user, username, courses } = useBlueberry();

  const firstCourseHref =
    courses.length > 0
      ? `/dashboard/course/${encodeURIComponent(courses[0].code)}`
      : "/dashboard";

  const navItems = [
    { label: "Dashboard", href: "/dashboard", matchPrefix: false },
    { label: "Courses", href: firstCourseHref, matchPrefix: true, prefix: "/dashboard/course" },
    { label: "Accountability", href: "/dashboard/accountability", matchPrefix: true, prefix: "/dashboard/accountability" },
    { label: "Profile", href: "/profile", matchPrefix: true, prefix: "/profile" },
  ];

  const initials = getInitials(user?.name || username, "US");

  return (
    <header className="sticky top-0 z-50 h-14 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-6">
        {/* Brand */}
        <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2.5 group">
          <Image
            src="/icon.jpg"
            alt="Blueberry"
            width={30}
            height={30}
            className="rounded-full ring-1 ring-slate-200"
          />
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">
              Blueberry
            </span>
            <span className="rounded bg-[#00205B]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#00205B]">
              USNA
            </span>
          </div>
        </Link>

        {/* Navigation Links (shown when signed in) */}
        {user && (
          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = item.matchPrefix && item.prefix
                ? pathname.startsWith(item.prefix)
                : pathname === item.href;

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-slate-100 text-[#00205B]"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right Utility */}
        <div className="flex items-center gap-3">
          {!user || pathname === "/" ? (
            <span className="text-xs font-medium text-slate-400">
              AY 2026–27
            </span>
          ) : (
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-3 text-xs font-medium text-slate-700 hover:border-slate-300 transition"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="h-6 w-6 rounded-full object-cover ring-1 ring-slate-200"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#00205B] text-[10px] font-semibold text-white">
                  {initials}
                </span>
              )}
              <span>{user.name || username}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function NavbarFallback() {
  return (
    <header className="sticky top-0 z-50 h-14 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-2.5">
          <div className="h-[30px] w-[30px] rounded-full bg-slate-200" />
          <span className="text-[15px] font-semibold tracking-tight text-slate-900">
            Blueberry
          </span>
        </div>
      </div>
    </header>
  );
}

export default function Navbar() {
  return (
    <Suspense fallback={<NavbarFallback />}>
      <NavbarContent />
    </Suspense>
  );
}