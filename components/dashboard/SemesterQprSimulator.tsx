"use client";

import React, { useMemo, useState } from "react";
import { useBlueberry } from "@/lib/store";
import { calculateCourseGrade, DEFAULT_GRADE_SCALE } from "@/lib/types";
import { Award, RotateCcw, Sparkles, TrendingUp } from "lucide-react";

export default function SemesterQprSimulator() {
  const { courses } = useBlueberry();

  // Map of course.id -> selected letter override (e.g. "A", "B")
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [showCumulative, setShowCumulative] = useState(false);
  const [priorQpr, setPriorQpr] = useState("");
  const [priorCredits, setPriorCredits] = useState("");

  const rows = useMemo(() => {
    return courses.filter((c) => c.status !== "completed").map((course) => {
      const live = calculateCourseGrade(course);
      const scale =
        course.gradeScale && course.gradeScale.length > 0
          ? [...course.gradeScale].sort((a, b) => b.qpr - a.qpr)
          : DEFAULT_GRADE_SCALE;

      const selectedLetter = overrides[course.id] ?? live.letter ?? null;
      const selectedEntry = selectedLetter
        ? scale.find((s) => s.letter === selectedLetter) || null
        : null;

      return {
        course,
        scale,
        live,
        selectedLetter,
        projectedQpr:
          selectedEntry !== null
            ? selectedEntry.qpr
            : overrides[course.id]
            ? null
            : live.qprPoints,
        isOverridden: Boolean(overrides[course.id]),
      };
    });
  }, [courses, overrides]);

  const stats = useMemo(() => {
    let liveQP = 0;
    let liveCr = 0;
    let projQP = 0;
    let projCr = 0;

    for (const r of rows) {
      const cr = Number(r.course.credits) || 0;
      if (cr <= 0) continue;

      if (r.live.qprPoints !== null) {
        liveQP += r.live.qprPoints * cr;
        liveCr += cr;
      }
      if (r.projectedQpr !== null) {
        projQP += r.projectedQpr * cr;
        projCr += cr;
      }
    }

    const liveQpr = liveCr > 0 ? liveQP / liveCr : null;
    const projectedQpr = projCr > 0 ? projQP / projCr : null;
    const delta =
      liveQpr !== null && projectedQpr !== null ? projectedQpr - liveQpr : null;

    // Optional cumulative projection
    const pQpr = Number(priorQpr);
    const pCr = Number(priorCredits);
    let cumulativeQpr: number | null = null;
    if (
      showCumulative &&
      projectedQpr !== null &&
      !Number.isNaN(pQpr) &&
      !Number.isNaN(pCr) &&
      pCr > 0
    ) {
      cumulativeQpr = (pQpr * pCr + projQP) / (pCr + projCr);
    }

    return {
      liveQpr,
      projectedQpr,
      projCr,
      delta,
      cumulativeQpr,
    };
  }, [rows, showCumulative, priorQpr, priorCredits]);

  if (courses.length === 0) return null;

  const setAllToTopGrade = () => {
    const next: Record<string, string> = {};
    for (const r of rows) {
      const top = r.scale[0];
      if (top) next[r.course.id] = top.letter;
    }
    setOverrides(next);
  };

  const hasOverrides = Object.keys(overrides).length > 0;
  const barPercent =
    stats.projectedQpr !== null
      ? Math.min(100, Math.max(0, (stats.projectedQpr / 4.0) * 100))
      : 0;

  const honorsBadge =
    stats.projectedQpr === null
      ? null
      : stats.projectedQpr >= 3.8
      ? { label: "Supe's List QPR (≥ 3.80)", cls: "bg-[#C5A922] text-[#00205B]" }
      : stats.projectedQpr >= 3.4
      ? { label: "Dean's List QPR (≥ 3.40)", cls: "bg-emerald-100 text-emerald-800" }
      : stats.projectedQpr >= 2.0
      ? { label: "Good Standing (≥ 2.00)", cls: "bg-blue-50 text-[#00205B]" }
      : { label: "Below 2.00 Threshold", cls: "bg-red-100 text-red-700" };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Semester QPR &ldquo;What-If&rdquo; Simulator
            </h2>
            <p className="text-xs text-slate-500">
              Click projected letter grades below to simulate your term QPR and USNA academic honors.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={setAllToTopGrade}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#00205B] hover:bg-slate-50 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#C5A922]" />
            All A&apos;s
          </button>
          {hasOverrides && (
            <button
              type="button"
              onClick={() => setOverrides({})}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Live
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Top Metrics + Benchmark Bar */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-baseline gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Projected Term QPR
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#00205B] tabular-nums">
                    {stats.projectedQpr !== null
                      ? stats.projectedQpr.toFixed(3)
                      : "N/A"}
                  </span>
                  {stats.delta !== null && Math.abs(stats.delta) >= 0.001 && (
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-bold ${
                        stats.delta > 0 ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" />
                      {stats.delta > 0 ? "+" : ""}
                      {stats.delta.toFixed(3)}
                    </span>
                  )}
                </div>
              </div>

              {stats.cumulativeQpr !== null && (
                <div className="pl-4 border-l border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Projected Cumulative
                  </p>
                  <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {stats.cumulativeQpr.toFixed(3)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {honorsBadge && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${honorsBadge.cls}`}
                >
                  {honorsBadge.label}
                </span>
              )}
              <span className="text-xs font-medium text-slate-500">
                {stats.projCr} Credits Counted
              </span>
            </div>
          </div>

          {/* 0.00 – 4.00 Benchmark Progress Bar */}
          <div className="space-y-1.5">
            <div className="relative h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00205B] transition-all duration-300"
                style={{ width: `${barPercent}%` }}
              />
              {/* 2.00, 3.40, 3.80 tick marks */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white/90"
                style={{ left: "50%" }}
                title="2.00 Good Standing"
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white/90"
                style={{ left: "85%" }}
                title="3.40 Dean's List"
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#C5A922]"
                style={{ left: "95%" }}
                title="3.80 Supe's List"
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>0.00</span>
              <span>2.00 Standing</span>
              <span>3.40 Dean&apos;s</span>
              <span>3.80 Supe&apos;s</span>
            </div>
          </div>
        </div>

        {/* Per-Course Grade Selectors */}
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {rows.map(({ course, scale, live, selectedLetter, isOverridden }) => (
            <div
              key={course.id}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: course.accentColor || "#00205B" }}
                  />
                  <span className="text-xs font-bold text-slate-900">
                    {course.code}
                  </span>
                  <span className="text-xs text-slate-500 truncate max-w-[200px]">
                    {course.name}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {course.credits} cr
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 ml-4.5">
                  Live:{" "}
                  {live.percentage !== null
                    ? `${live.percentage}% (${live.letter})`
                    : "No grades yet"}
                  {isOverridden && (
                    <span className="ml-2 font-semibold text-[#00205B]">
                      • Simulated
                    </span>
                  )}
                </p>
              </div>

              {/* Letter Grade Pills */}
              <div className="flex flex-wrap items-center gap-1">
                {scale.map((entry) => {
                  const active = selectedLetter === entry.letter;
                  return (
                    <button
                      key={entry.letter}
                      type="button"
                      onClick={() =>
                        setOverrides((prev) => ({
                          ...prev,
                          [course.id]: entry.letter,
                        }))
                      }
                      className={`min-w-[34px] rounded-lg px-2 py-1 text-xs font-bold transition cursor-pointer ${
                        active
                          ? "bg-[#00205B] text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {entry.letter}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Optional Prior Cumulative QPR Expander */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowCumulative((prev) => !prev)}
            className="text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
          >
            {showCumulative
              ? "− Hide cumulative QPR inputs"
              : "+ Factor in prior cumulative QPR & credits"}
          </button>

          {showCumulative && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prior Cumulative QPR
                </label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  step="0.001"
                  value={priorQpr}
                  onChange={(e) => setPriorQpr(e.target.value)}
                  placeholder="e.g. 3.650"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#00205B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prior Graded Credits Earned
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step="0.5"
                  value={priorCredits}
                  onChange={(e) => setPriorCredits(e.target.value)}
                  placeholder="e.g. 18"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#00205B] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}