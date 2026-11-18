"use client";

import { useMemo, useState } from "react";
import { Course, calculateCourseGrade } from "@/lib/types";
import { useBlueberry } from "@/lib/store";
import { RotateCcw, Save, SlidersHorizontal, CheckCircle2 } from "lucide-react";

interface GradesTabProps {
  course: Course;
}

export default function GradesTab({ course }: GradesTabProps) {
  const { updateAssignment } = useBlueberry();

  const [draftScores, setDraftScores] = useState<Record<string, number | null>>({});
  const [savedNotice, setSavedNotice] = useState(false);

  const hasDrafts = Object.keys(draftScores).length > 0;

  const actualGrade = useMemo(() => calculateCourseGrade(course), [course]);

  const simulatedCourse: Course = useMemo(() => {
    if (!hasDrafts) return course;
    return {
      ...course,
      assignments: course.assignments.map((a) => {
        if (a.id in draftScores) {
          return { ...a, pointsEarned: draftScores[a.id] };
        }
        return a;
      }),
    };
  }, [course, draftScores, hasDrafts]);

  const simulatedGrade = useMemo(
    () => calculateCourseGrade(simulatedCourse),
    [simulatedCourse]
  );

  const delta =
    hasDrafts &&
    actualGrade.percentage !== null &&
    simulatedGrade.percentage !== null
      ? Number((simulatedGrade.percentage - actualGrade.percentage).toFixed(1))
      : null;

  const handleScoreChange = (assignmentId: string, rawValue: string) => {
    setSavedNotice(false);
    if (rawValue.trim() === "") {
      setDraftScores((prev) => ({ ...prev, [assignmentId]: null }));
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setDraftScores((prev) => ({ ...prev, [assignmentId]: parsed }));
    }
  };

  const handleSaveToGradebook = () => {
    Object.entries(draftScores).forEach(([assignmentId, score]) => {
      updateAssignment(course.code, assignmentId, {
        pointsEarned: score,
        status: score !== null ? "Graded" : "Pending",
      });
    });
    setDraftScores({});
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleReset = () => {
    setDraftScores({});
    setSavedNotice(false);
  };

  const categoryMap = useMemo(() => {
    const map: Record<string, { name: string; weight: number }> = {};
    course.categories.forEach((cat) => {
      map[cat.id] = { name: cat.name, weight: cat.weight };
    });
    return map;
  }, [course.categories]);

  return (
    <div className="space-y-6">
      {/* Top Grade & What-If Summary Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {hasDrafts ? "Simulated Grade" : "Current Weighted Grade"}
              </p>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-slate-900">
                  {simulatedGrade.percentage !== null
                    ? `${simulatedGrade.percentage}%`
                    : "No Grades"}
                </span>
                {simulatedGrade.letter && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-sm font-bold ${
                      simulatedGrade.letter === "A"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : simulatedGrade.letter === "B"
                        ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                        : simulatedGrade.letter === "C"
                        ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                        : "bg-red-50 text-red-700 ring-1 ring-red-200"
                    }`}
                  >
                    {simulatedGrade.letter}
                  </span>
                )}
                {delta !== null && delta !== 0 && (
                  <span
                    className={`text-xs font-semibold ${
                      delta > 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {delta > 0 ? `+${delta}%` : `${delta}%`} vs actual (
                    {actualGrade.percentage}%)
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Saved to gradebook
              </span>
            )}
            {hasDrafts ? (
              <>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset What-If
                </button>
                <button
                  type="button"
                  onClick={handleSaveToGradebook}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#001845] transition cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save to Gradebook
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Edit any score below to run What-If scenarios
              </span>
            )}
          </div>
        </div>

        {/* Category Weight Breakdown */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {simulatedGrade.categoryBreakdown.map(
            ({ category, earned, possible, percentage }) => (
              <div
                key={category.id}
                className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 truncate pr-2">
                    {category.name}
                  </span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
                    {category.weight}%
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-slate-900">
                    {percentage !== null ? `${percentage}%` : "—"}
                  </span>
                  <span className="text-xs text-slate-500">
                    {possible > 0 ? `${earned} / ${possible} pts` : "No grades"}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#00205B] transition-all duration-300"
                    style={{ width: `${Math.min(percentage ?? 0, 100)}%` }}
                  />
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* Interactive Gradebook Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Assignment Gradebook
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Type a hypothetical score on any pending item to preview its impact on your course average.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Assignment</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-6 py-3 text-right">Percent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {course.assignments.map((assignment) => {
                const isEdited = assignment.id in draftScores;
                const currentScore = isEdited
                  ? draftScores[assignment.id]
                  : assignment.pointsEarned;
                const pct =
                  currentScore !== null && assignment.pointsPossible > 0
                    ? Number(
                        ((currentScore / assignment.pointsPossible) * 100).toFixed(1)
                      )
                    : null;
                const cat = categoryMap[assignment.categoryId];

                return (
                  <tr
                    key={assignment.id}
                    className={`transition-colors ${
                      isEdited ? "bg-blue-50/40" : "hover:bg-slate-50/60"
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-slate-900">
                        {assignment.title}
                      </div>
                      {isEdited && (
                        <span className="text-[11px] font-medium text-[#00205B]">
                          What-If preview
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {cat?.name ?? "Uncategorized"}
                        {cat && (
                          <span className="text-slate-400">({cat.weight}%)</span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(assignment.dueDate + "T00:00:00").toLocaleDateString(
                        "en-US",
                        { month: "short", day: "numeric" }
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="—"
                          value={currentScore === null ? "" : currentScore}
                          onChange={(e) =>
                            handleScoreChange(assignment.id, e.target.value)
                          }
                          className={`w-18 rounded-md border px-2 py-1 text-right text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#00205B]/20 ${
                            isEdited
                              ? "border-[#00205B] bg-white text-[#00205B]"
                              : "border-slate-200 bg-slate-50 text-slate-900 focus:border-[#00205B] focus:bg-white"
                          }`}
                        />
                        <span className="text-xs text-slate-400">
                          / {assignment.pointsPossible}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-slate-700 whitespace-nowrap">
                      {pct !== null ? `${pct}%` : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}