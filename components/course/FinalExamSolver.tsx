"use client";

import React, { useMemo, useState } from "react";
import { Course, DEFAULT_GRADE_SCALE, GradeScaleEntry } from "@/lib/types";
import {
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface FinalExamSolverProps {
  course: Course;
}

function getLetterForPercent(
  percent: number,
  scale: GradeScaleEntry[]
): GradeScaleEntry {
  const sorted = [...scale].sort((a, b) => b.minPercent - a.minPercent);
  for (const entry of sorted) {
    if (percent >= entry.minPercent) return entry;
  }
  return sorted[sorted.length - 1] || { letter: "F", minPercent: 0, qpr: 0 };
}

export default function FinalExamSolver({ course }: FinalExamSolverProps) {
  const scale = useMemo(() => {
    const base =
      course.gradeScale && course.gradeScale.length > 0
        ? course.gradeScale
        : DEFAULT_GRADE_SCALE;
    return [...base].sort((a, b) => b.minPercent - a.minPercent);
  }, [course.gradeScale]);

  // Auto-detect a "Final" category if present
  const detectedFinalCat = useMemo(() => {
    return (
      course.categories.find((c) => /final/i.test(c.name)) ||
      course.categories.find((c) => {
        const gradedInCat = course.assignments.filter(
          (a) => a.categoryId === c.id && a.pointsEarned !== null
        );
        return gradedInCat.length === 0 && c.weight > 0;
      }) ||
      null
    );
  }, [course.categories, course.assignments]);

  const [selectedCatId, setSelectedCatId] = useState<string>(
    detectedFinalCat?.id || "CUSTOM"
  );
  const [finalWeight, setFinalWeight] = useState<number>(
    detectedFinalCat?.weight && detectedFinalCat.weight > 0
      ? detectedFinalCat.weight
      : 25
  );
  const [simulatedFinal, setSimulatedFinal] = useState<number>(90);
  const [manualStanding, setManualStanding] = useState<string>("");
  const [droppedCatIds, setDroppedCatIds] = useState<string[]>([]);

  const handleCategoryChange = (catId: string) => {
    setSelectedCatId(catId);
    if (catId !== "CUSTOM") {
      const cat = course.categories.find((c) => c.id === catId);
      if (cat && cat.weight > 0) {
        setFinalWeight(cat.weight);
      }
    }
  };

  const toggleDropLowest = (catId: string) => {
    setDroppedCatIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  // Compute per-category standings (with optional drop-lowest)
  const categoryBreakdown = useMemo(() => {
    return course.categories.map((cat) => {
      const graded = course.assignments.filter(
        (a) =>
          a.categoryId === cat.id &&
          a.pointsEarned !== null &&
          a.pointsPossible > 0
      );

      let droppedTitle: string | null = null;
      let droppedPct: number | null = null;
      let used = graded;

      if (droppedCatIds.includes(cat.id) && graded.length >= 2) {
        const sortedByPct = [...graded].sort(
          (a, b) =>
            (a.pointsEarned as number) / a.pointsPossible -
            (b.pointsEarned as number) / b.pointsPossible
        );
        const lowest = sortedByPct[0];
        droppedTitle = lowest.title;
        droppedPct = Math.round(
          ((lowest.pointsEarned as number) / lowest.pointsPossible) * 1000
        ) / 10;
        used = sortedByPct.slice(1);
      }

      const earned = used.reduce((sum, a) => sum + (a.pointsEarned || 0), 0);
      const possible = used.reduce((sum, a) => sum + a.pointsPossible, 0);
      const average = possible > 0 ? (earned / possible) * 100 : null;

      return {
        category: cat,
        gradedCount: graded.length,
        average,
        droppedTitle,
        droppedPct,
      };
    });
  }, [course.categories, course.assignments, droppedCatIds]);

  // Calculate current non-final standing across all other graded categories
  const computedStanding = useMemo(() => {
    let weightedSum = 0;
    let weightUsed = 0;

    for (const row of categoryBreakdown) {
      if (row.category.id === selectedCatId) continue;
      if (row.average !== null && row.category.weight > 0) {
        weightedSum += row.average * row.category.weight;
        weightUsed += row.category.weight;
      }
    }

    if (weightUsed === 0) return null;
    return weightedSum / weightUsed;
  }, [categoryBreakdown, selectedCatId]);

  const effectiveStanding = useMemo(() => {
    const manualNum = Number(manualStanding);
    if (manualStanding.trim() !== "" && !Number.isNaN(manualNum)) {
      return Math.max(0, Math.min(120, manualNum));
    }
    return computedStanding;
  }, [manualStanding, computedStanding]);

  const clampedWeight = Math.max(1, Math.min(100, Number(finalWeight) || 25));

  // Projected overall course grade for the slider value
  const projectedResult = useMemo(() => {
    if (effectiveStanding === null) return null;
    const nonFinalFraction = (100 - clampedWeight) / 100;
    const finalFraction = clampedWeight / 100;
    const overall =
      effectiveStanding * nonFinalFraction + simulatedFinal * finalFraction;
    const rounded = Math.round(overall * 100) / 100;
    const gradeEntry = getLetterForPercent(rounded, scale);
    return { percent: rounded, entry: gradeEntry };
  }, [effectiveStanding, clampedWeight, simulatedFinal, scale]);

  // Reverse-solve required final score for every letter grade cutoff
  const targetRows = useMemo(() => {
    if (effectiveStanding === null) return [];
    const nonFinalContribution = effectiveStanding * ((100 - clampedWeight) / 100);
    const finalFraction = clampedWeight / 100;

    return scale
      .filter((entry) => entry.minPercent > 0)
      .map((entry) => {
        const needed = (entry.minPercent - nonFinalContribution) / finalFraction;
        const roundedNeeded = Math.round(needed * 10) / 10;

        let status: "locked" | "achievable" | "stretch" | "impossible";
        if (roundedNeeded <= 0) status = "locked";
        else if (roundedNeeded <= 100) status = "achievable";
        else if (roundedNeeded <= 105) status = "stretch";
        else status = "impossible";

        return {
          ...entry,
          needed: roundedNeeded,
          status,
        };
      });
  }, [effectiveStanding, clampedWeight, scale]);

  const droppableCategories = categoryBreakdown.filter(
    (row) => row.gradedCount >= 2 && row.category.id !== selectedCatId
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Final Exam &amp; Target Grade Solver
            </h2>
            <p className="text-xs text-slate-500">
              Reverse-solve what you need on the final exam (or remaining work) to hit your target grade.
            </p>
          </div>
        </div>

        {course.policies?.dropPolicy && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-medium text-amber-900">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            Syllabus drop policy: {course.policies.dropPolicy}
          </span>
        )}
      </div>

      <div className="p-6 space-y-6">
        {/* Controls Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Exam / Remaining Category
            </label>
            <select
              value={selectedCatId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#00205B] focus:outline-none"
            >
              {course.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.weight}%)
                </option>
              ))}
              <option value="CUSTOM">Custom Remaining Weight</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Final Exam Weight (% of course)
            </label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={100}
                step="0.5"
                value={finalWeight}
                onChange={(e) => setFinalWeight(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-8 text-xs font-bold text-slate-900 focus:border-[#00205B] focus:outline-none"
              />
              <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">
                %
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Current Standing (excl. Final)
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={120}
                step="0.1"
                value={manualStanding}
                onChange={(e) => setManualStanding(e.target.value)}
                placeholder={
                  computedStanding !== null
                    ? `Live: ${computedStanding.toFixed(1)}%`
                    : "Enter % to simulate..."
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-8 text-xs font-bold text-slate-900 placeholder:font-medium placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none"
              />
              <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">
                %
              </span>
            </div>
          </div>
        </div>

        {/* Drop-Lowest Toggles */}
        {droppableCategories.length > 0 && (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Simulate Drop-Lowest Rules
            </p>
            <div className="flex flex-wrap gap-2">
              {droppableCategories.map((row) => {
                const active = droppedCatIds.includes(row.category.id);
                return (
                  <button
                    key={row.category.id}
                    type="button"
                    onClick={() => toggleDropLowest(row.category.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer border ${
                      active
                        ? "bg-[#00205B] text-white border-[#00205B]"
                        : "bg-white text-slate-700 border-slate-200 hover:border-[#00205B]"
                    }`}
                  >
                    Drop lowest {row.category.name}
                    {active && row.droppedTitle
                      ? ` (${row.droppedTitle}: ${row.droppedPct}%)`
                      : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {effectiveStanding === null ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-700">
              No graded assignments in {course.code} yet
            </p>
            <p className="text-xs text-slate-500">
              Scan your Blackboard gradebook, enter scores below, or type a hypothetical percentage into{" "}
              <strong>Current Standing</strong> above to run simulations.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Interactive What-If Final Slider */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Sliders className="w-3.5 h-3.5 text-[#00205B]" />
                    If I score on the Final...
                  </span>
                  <span className="text-lg font-extrabold text-[#00205B]">
                    {simulatedFinal}%
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={105}
                  step={0.5}
                  value={simulatedFinal}
                  onChange={(e) => setSimulatedFinal(Number(e.target.value))}
                  className="w-full accent-[#00205B] cursor-pointer"
                />

                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>0%</span>
                  <span>50%</span>
                  <span>75%</span>
                  <span>90%</span>
                  <span>105%</span>
                </div>
              </div>

              {projectedResult && (
                <div className="rounded-xl bg-[#00205B] text-white p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                    Projected Course Grade
                  </p>
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-extrabold">
                      {projectedResult.percent.toFixed(2)}%
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#C5A922] px-2.5 py-0.5 text-sm font-extrabold text-[#00205B]">
                        {projectedResult.entry.letter}
                      </span>
                      <span className="text-xs font-semibold text-white/80">
                        {projectedResult.entry.qpr.toFixed(1)} QPR
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-white/70 pt-1">
                    Based on {effectiveStanding.toFixed(1)}% standing ({100 - clampedWeight}%) +{" "}
                    {simulatedFinal}% final ({clampedWeight}%)
                  </p>
                </div>
              )}
            </div>

            {/* Right: Required Score Table */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Score Needed on Final ({clampedWeight}% Weight)
                </span>
                <span className="text-[11px] text-slate-500">
                  Click any row to test
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {targetRows.map((row) => (
                  <button
                    key={row.letter}
                    type="button"
                    onClick={() =>
                      setSimulatedFinal(
                        Math.max(0, Math.min(105, Math.ceil(row.needed * 2) / 2))
                      )
                    }
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 text-center rounded-md bg-slate-100 py-1 text-xs font-extrabold text-[#00205B]">
                        {row.letter}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          {row.minPercent}% minimum
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.qpr.toFixed(1)} quality pts
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          row.status === "locked"
                            ? "text-emerald-700"
                            : row.status === "achievable"
                            ? "text-slate-900"
                            : row.status === "stretch"
                            ? "text-amber-700"
                            : "text-slate-400 line-through"
                        }`}
                      >
                        {row.needed <= 0 ? "0%" : `${row.needed.toFixed(1)}%`}
                      </span>

                      {row.status === "locked" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          Locked In
                        </span>
                      )}
                      {row.status === "achievable" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-[#00205B]">
                          <TrendingUp className="w-3 h-3" />
                          Achievable
                        </span>
                      )}
                      {row.status === "stretch" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                          <AlertTriangle className="w-3 h-3" />
                          Extra Credit
                        </span>
                      )}
                      {row.status === "impossible" && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                          Over 105%
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}