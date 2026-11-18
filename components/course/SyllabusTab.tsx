"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Assignment, Course, GradeCategory } from "@/lib/types";
import { useBlueberry } from "@/lib/store";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";

interface SyllabusTabProps {
  course: Course;
  onImportComplete: () => void;
}

type ReviewAssignment = Omit<Assignment, "id"> & {
  tempId: string;
  selected: boolean;
};

const SAMPLE_SYLLABUS = `COURSE POLICY & GRADING BREAKDOWN
Exams: 40%
Research Papers: 35%
Reading Quizzes: 15%
Participation: 10%

FALL 2026 SCHEDULE & DELIVERABLES
- Reading Quiz 4: Naval Tactics — Nov 25, 2026 (20 pts)
- Derna Expedition Peer Review Draft — Nov 30, 2026 (50 pts)
- Reading Quiz 5: War of 1812 — Dec 4, 2026 (20 pts)
- Final Research Paper Submission — Dec 9, 2026 (100 pts)
- Comprehensive Final Exam — Dec 14, 2026 (100 pts)`;

export default function SyllabusTab({
  course,
  onImportComplete,
}: SyllabusTabProps) {
  const { importSyllabusData } = useBlueberry();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Parsed review state
  const [parseMode, setParseMode] = useState<"gemini" | "local" | null>(null);
  const [lastUploadedName, setLastUploadedName] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [categories, setCategories] = useState<GradeCategory[]>([]);
  const [assignments, setAssignments] = useState<ReviewAssignment[]>([]);
  const [updateWeights, setUpdateWeights] = useState(true);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  const syncedAiAssignments = course.assignments.filter(
    (a) => a.source === "Syllabus AI"
  );
  const hasResults = parseMode !== null;
  const totalWeight = categories.reduce(
    (sum, c) => sum + (Number(c.weight) || 0),
    0
  );
  const selectedCount = assignments.filter((a) => a.selected).length;

  const handleFileSelect = (picked: File | null) => {
    if (!picked) return;
    setError(null);
    setImportedCount(null);
    setFile(picked);
  };

  const handleAnalyze = async () => {
    if (!file && !rawText.trim()) {
      setError("Upload a syllabus PDF/TXT file or paste syllabus text first.");
      return;
    }

    setIsParsing(true);
    setError(null);
    setImportedCount(null);

    try {
      const formData = new FormData();
      if (file) formData.append("file", file);
      if (rawText.trim()) formData.append("text", rawText.trim());
      formData.append("courseCode", course.code);
      formData.append("courseName", course.name);

      const res = await fetch("/api/parse-syllabus", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not parse syllabus.");
      }

      const parsedCats: GradeCategory[] = Array.isArray(data.categories)
        ? data.categories
        : [];
      const parsedAsgs: ReviewAssignment[] = Array.isArray(data.assignments)
        ? data.assignments.map((a: Omit<Assignment, "id">, idx: number) => ({
            ...a,
            tempId: `rev-${Date.now()}-${idx}`,
            selected: true,
          }))
        : [];

      if (parsedCats.length === 0 && parsedAsgs.length === 0) {
        setError(
          "No grade weights or dated assignments were detected. Try pasting the grading policy and schedule sections directly."
        );
        return;
      }

      setParseMode(data.mode);
      setLastUploadedName(data.fileName || file?.name || "Pasted Syllabus");
      setSummary(data.summary || "");
      setCategories(parsedCats);
      setAssignments(parsedAsgs);
      setUpdateWeights(parsedCats.length > 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Parsing failed.");
    } finally {
      setIsParsing(false);
    }
  };

  const updateCategoryField = (
    id: string,
    field: "name" | "weight",
    value: string
  ) => {
    setCategories((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, [field]: field === "weight" ? Number(value) || 0 : value }
          : c
      )
    );
  };

  const addCategoryRow = () => {
    setCategories((prev) => [
      ...prev,
      { id: `cat-manual-${Date.now()}`, name: "New Category", weight: 10 },
    ]);
  };

  const removeCategoryRow = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const updateAssignmentRow = (
    tempId: string,
    updates: Partial<ReviewAssignment>
  ) => {
    setAssignments((prev) =>
      prev.map((a) => (a.tempId === tempId ? { ...a, ...updates } : a))
    );
  };

  const removeAssignmentRow = (tempId: string) => {
    setAssignments((prev) => prev.filter((a) => a.tempId !== tempId));
  };

  const handleImport = () => {
    const activeCats = updateWeights ? categories : course.categories;

    const toImport: Omit<Assignment, "id">[] = assignments
      .filter((a) => a.selected)
      .map(({ tempId: _tempId, selected: _selected, ...rest }) => {
        if (updateWeights) return rest;
        const extractedCat = categories.find((c) => c.id === rest.categoryId);
        const matchedExisting = extractedCat
          ? course.categories.find(
              (ec) =>
                ec.name.toLowerCase() === extractedCat.name.toLowerCase() ||
                ec.name
                  .toLowerCase()
                  .includes(extractedCat.name.toLowerCase().split(" ")[0])
            )
          : undefined;
        return {
          ...rest,
          categoryId: matchedExisting?.id || activeCats[0]?.id || "",
        };
      });

    importSyllabusData(
      course.code,
      updateWeights && categories.length > 0 ? categories : [],
      toImport
    );
    setImportedCount(toImport.length);
  };

  const activeCategoryOptions =
    updateWeights && categories.length > 0 ? categories : course.categories;

  return (
    <div className="space-y-6">
      {/* Persistent Synced Syllabus Status Banner */}
      {syncedAiAssignments.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Syllabus Synced to {course.code}
                {lastUploadedName ? ` (${lastUploadedName})` : ""}
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {course.categories.length} grade categories and{" "}
                {syncedAiAssignments.length} Syllabus AI assignments are live in
                your Gradebook, Classwork, and Upcoming Deadlines.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onImportComplete}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100/60 transition cursor-pointer"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Grades &amp; Weights
            </button>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition"
            >
              <Calendar className="h-3.5 w-3.5" />
              Deadlines
            </Link>
          </div>
        </div>
      )}

      {/* Upload & Paste Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C5A922]" />
              Syllabus AI Parser for {course.code}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload your syllabus PDF or paste the grading policy and course
              calendar to auto-populate weights and due dates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRawText(SAMPLE_SYLLABUS);
              setFile(null);
              setError(null);
            }}
            className="self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Load Sample Syllabus
          </button>
        </div>

        {/* Drag & Drop File Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFileSelect(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
            isDragging
              ? "border-[#00205B] bg-blue-50/40"
              : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
          />
          {file ? (
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#00205B]/10 text-[#00205B]">
                <FileText className="h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-slate-900">
                  {file.name}
                </p>
                <p className="text-xs text-slate-500">
                  {(file.size / 1024).toFixed(1)} KB • Ready to analyze
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                }}
                className="ml-2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                title="Remove file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <Upload className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Drop syllabus PDF or TXT here, or{" "}
                <span className="text-[#00205B] underline">browse</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Supports PDF, TXT, and Markdown files
              </p>
            </>
          )}
        </div>

        {/* Paste Raw Syllabus Text */}
        <div>
          <label
            htmlFor="syllabus-text"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Or paste syllabus text (grading weights &amp; schedule)
          </label>
          <textarea
            id="syllabus-text"
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste your course grading breakdown (e.g., Exams: 40%, Labs: 35%) and assignment due dates..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00205B]/15 transition"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isParsing || (!file && !rawText.trim())}
            className="inline-flex items-center gap-2 rounded-lg bg-[#00205B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#001845] disabled:opacity-50 transition cursor-pointer"
          >
            {isParsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Extracting weights &amp; dates...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analyze Syllabus
              </>
            )}
          </button>
        </div>
      </div>

      {/* Review & Import Results */}
      {hasResults && (
        <div className="space-y-6">
          {/* Status Banner */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    parseMode === "gemini"
                      ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                      : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                  }`}
                >
                  {parseMode === "gemini"
                    ? "Gemini AI Extraction"
                    : "Local Text Parser"}
                </span>
                <span className="text-xs text-slate-500">
                  Found {categories.length} categories &amp; {assignments.length}{" "}
                  dated items
                </span>
              </div>
              {summary && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  {summary}
                </p>
              )}
            </div>

            {importedCount !== null ? (
              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Imported {importedCount} items
                </span>
                <button
                  type="button"
                  onClick={onImportComplete}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#001845] transition cursor-pointer"
                >
                  View in Grades
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleImport}
                disabled={selectedCount === 0 && !updateWeights}
                className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-[#00205B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#001845] disabled:opacity-50 transition cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Import {selectedCount} Items into {course.code}
              </button>
            )}
          </div>

          {/* Extracted Grade Weights */}
          {categories.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Extracted Grade Weights
                  </h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      totalWeight === 100
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    Total: {totalWeight}%
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateWeights}
                      onChange={(e) => setUpdateWeights(e.target.checked)}
                      className="rounded border-slate-300 text-[#00205B] focus:ring-[#00205B]"
                    />
                    Apply weights to {course.code}
                  </label>
                  <button
                    type="button"
                    onClick={addCategoryRow}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <input
                      type="text"
                      value={cat.name}
                      onChange={(e) =>
                        updateCategoryField(cat.id, "name", e.target.value)
                      }
                      className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-800 focus:border-slate-300 focus:bg-white focus:outline-none"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={cat.weight}
                        onChange={(e) =>
                          updateCategoryField(cat.id, "weight", e.target.value)
                        }
                        className="w-12 rounded border border-slate-200 bg-white px-1.5 py-1 text-right text-xs font-bold text-[#00205B] focus:border-[#00205B] focus:outline-none"
                      />
                      <span className="text-xs text-slate-400">%</span>
                      <button
                        type="button"
                        onClick={() => removeCategoryRow(cat.id)}
                        className="p-1 text-slate-300 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Assignments & Deadlines Table */}
          {assignments.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Extracted Course Calendar &amp; Deliverables
                </h3>
                <span className="text-xs text-slate-500">
                  {selectedCount} of {assignments.length} selected
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="w-10 px-4 py-3"></th>
                      <th className="px-3 py-3">Title</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3">Due Date</th>
                      <th className="px-3 py-3 text-right">Points</th>
                      <th className="w-10 px-3 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignments.map((item) => (
                      <tr
                        key={item.tempId}
                        className={
                          item.selected ? "bg-white" : "bg-slate-50/60 opacity-60"
                        }
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              updateAssignmentRow(item.tempId, {
                                selected: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-[#00205B] focus:ring-[#00205B]"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              updateAssignmentRow(item.tempId, {
                                title: e.target.value,
                              })
                            }
                            className="w-full min-w-[200px] rounded border border-transparent px-2 py-1 text-sm font-medium text-slate-900 hover:border-slate-200 focus:border-[#00205B] focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={item.categoryId}
                            onChange={(e) =>
                              updateAssignmentRow(item.tempId, {
                                categoryId: e.target.value,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-[#00205B] focus:outline-none"
                          >
                            {activeCategoryOptions.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name} ({cat.weight}%)
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="date"
                            value={item.dueDate}
                            onChange={(e) =>
                              updateAssignmentRow(item.tempId, {
                                dueDate: e.target.value,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-[#00205B] focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            min={1}
                            value={item.pointsPossible}
                            onChange={(e) =>
                              updateAssignmentRow(item.tempId, {
                                pointsPossible: Number(e.target.value) || 100,
                              })
                            }
                            className="w-18 rounded-md border border-slate-200 bg-white px-2 py-1 text-right text-xs font-medium text-slate-700 focus:border-[#00205B] focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeAssignmentRow(item.tempId)}
                            className="text-slate-300 hover:text-red-500 cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}