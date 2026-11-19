"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBlueberry, normalizeAssignmentTitle } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Trash2,
  Upload,
  X,
  AlertTriangle,
  Sparkles,
} from "lucide-react";

interface PreviewRow {
  tempId: string;
  selected: boolean;
  alreadyExists: boolean;
  existingHasNoGrade: boolean;
  title: string;
  dueDate: string;
  dueTime: string;
  pointsEarned: string; // string for clean numeric input editing
  pointsPossible: string;
  status: Assignment["status"];
  categoryId: string;
}

type PreviewFilter = "ALL" | "NEW" | "UPCOMING" | "COMPLETED" | "GRADED" | "SUBMITTED" | "PENDING";

interface GradebookImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  course: Course;
}

export default function GradebookImportModal({
  isOpen,
  onClose,
  course,
}: GradebookImportModalProps) {
  const { mergeGradebookAssignments } = useBlueberry();

  const [mode, setMode] = useState<"image" | "text">("image");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [filter, setFilter] = useState<PreviewFilter>("ALL");
  const [fillMissingGrades, setFillMissingGrades] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingByKey = useMemo(() => {
    const map = new Map<string, Assignment>();
    course.assignments.forEach((a) => {
      map.set(normalizeAssignmentTitle(a.title), a);
    });
    return map;
  }, [course.assignments]);

  // Allow Ctrl+V screenshot paste while modal is open
  useEffect(() => {
    if (!isOpen || rows) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const pastedFile = new File([blob], `gradebook-${Date.now()}.png`, {
              type: blob.type || "image/png",
            });
            setMode("image");
            setFile(pastedFile);
            setPreviewUrl(URL.createObjectURL(pastedFile));
            setError(null);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [isOpen, rows]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setRawText("");
    setRows(null);
    setError(null);
    setFilter("ALL");
    setFillMissingGrades(false);
    onClose();
  };

  const handleSelectFile = (f: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(f && f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
    setError(null);
  };

  const handleScan = async () => {
    setError(null);
    if (mode === "image" && !file) {
      setError("Paste a screenshot (Ctrl+V) or upload an image/PDF of your gradebook.");
      return;
    }
    if (mode === "text" && rawText.trim().length < 10) {
      setError("Paste your gradebook table text first.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      if (mode === "image" && file) {
        formData.append("file", file);
      } else {
        formData.append("rawText", rawText);
      }
      formData.append("categories", JSON.stringify(course.categories.map((c) => c.name)));

      const res = await fetch("/api/parse-gradebook", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to read gradebook.");

      const stamp = Date.now();
      const fallbackCatId = course.categories[0]?.id || "";
      const catByName = new Map(
        course.categories.map((c) => [c.name.trim().toLowerCase(), c.id])
      );

      const mapped: PreviewRow[] = (data.items || []).map(
        (
          item: {
            title: string;
            dueDate: string;
            dueTime: string;
            pointsEarned: number | null;
            pointsPossible: number;
            status: Assignment["status"];
            categoryName: string;
          },
          idx: number
        ) => {
          const existing = existingByKey.get(normalizeAssignmentTitle(item.title));
          const alreadyExists = Boolean(existing);
          const matchedCatId =
            catByName.get((item.categoryName || "").trim().toLowerCase()) || fallbackCatId;

          return {
            tempId: `gb-${stamp}-${idx}`,
            // Keep existing items untouched by default; auto-select only brand-new items
            selected: !alreadyExists,
            alreadyExists,
            existingHasNoGrade: Boolean(existing && existing.pointsEarned === null && item.pointsEarned !== null),
            title: item.title,
            dueDate: item.dueDate || "",
            dueTime: item.dueTime || "23:59",
            pointsEarned: item.pointsEarned !== null ? String(item.pointsEarned) : "",
            pointsPossible: String(item.pointsPossible || 100),
            status: item.status,
            categoryId: matchedCatId,
          };
        }
      );

      if (mapped.length === 0) {
        throw new Error("No assignments were detected. Try a sharper screenshot or copy-paste the table text.");
      }

      setRows(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse gradebook.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmMerge = () => {
    if (!rows) return;

    const toMerge: Omit<Assignment, "id">[] = rows
      .filter((r) => r.selected || (fillMissingGrades && r.existingHasNoGrade))
      .map((r) => {
        const earned = r.pointsEarned.trim() === "" ? null : Number(r.pointsEarned);
        const possible = Number(r.pointsPossible) > 0 ? Number(r.pointsPossible) : 100;
        const status: Assignment["status"] =
          earned !== null && !Number.isNaN(earned) ? "Graded" : r.status;

        return {
          title: r.title.trim(),
          categoryId: r.categoryId || course.categories[0]?.id || "",
          dueDate: r.dueDate || "TBA",
          dueTime: r.dueTime || "23:59",
          pointsEarned: earned !== null && !Number.isNaN(earned) ? earned : null,
          pointsPossible: possible,
          status,
          source: "Blackboard",
        };
      });

    mergeGradebookAssignments(course.code, toMerge, { fillMissingGrades });
    handleClose();
  };

  const visibleRows = (rows || []).filter((r) => {
    if (filter === "NEW") return !r.alreadyExists;
    if (filter === "UPCOMING") return r.status === "Pending";
    if (filter === "COMPLETED") return r.status === "Submitted" || r.status === "Graded";
    if (filter === "GRADED") return r.status === "Graded";
    if (filter === "SUBMITTED") return r.status === "Submitted";
    if (filter === "PENDING") return r.status === "Pending";
    return true;
  });

  const newSelectedCount = (rows || []).filter((r) => !r.alreadyExists && r.selected).length;
  const existingCount = (rows || []).filter((r) => r.alreadyExists).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Scan Gradebook Screenshot or Text ({course.code})
              </h2>
              <p className="text-xs text-slate-500">
                Existing assignments stay untouched — only brand-new items are appended.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!rows ? (
            <>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMode("image")}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === "image" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Screenshot / Image (Ctrl+V works)
                </button>
                <button
                  type="button"
                  onClick={() => setMode("text")}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === "text" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Paste Gradebook Text
                </button>
              </div>

              {mode === "image" ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) handleSelectFile(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#00205B] p-8 text-center transition space-y-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                  />
                  {previewUrl ? (
                    <div className="space-y-2">
                      <img
                        src={previewUrl}
                        alt="Gradebook preview"
                        className="max-h-56 mx-auto rounded-lg border border-slate-200 shadow-xs"
                      />
                      <p className="text-xs font-semibold text-emerald-700">
                        {file?.name} • Click or press Ctrl+V to replace
                      </p>
                    </div>
                  ) : (
                    <>
                      <Upload className="w-8 h-8 text-[#00205B] mx-auto" />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border text-xs">Ctrl + V</kbd> to paste a Blackboard screenshot, or click to upload
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Reads Item Name, Due Date, Status, and Grade pills (including extra credit like 108/100)
                        </p>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <textarea
                  rows={9}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Copy and paste rows straight from your Blackboard / Google Classroom gradebook..."
                  className="w-full rounded-xl border border-slate-300 p-4 text-xs font-mono focus:border-[#00205B] focus:outline-none"
                />
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* Summary & Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["ALL", `All (${rows.length})`],
                      ["NEW", `New Only (${rows.length - existingCount})`],
                      ["UPCOMING", "Upcoming"],
                      ["COMPLETED", "Completed"],
                      ["GRADED", "Graded"],
                      ["SUBMITTED", "Submitted"],
                      ["PENDING", "Yet to Submit"],
                    ] as [PreviewFilter, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        filter === id
                          ? "bg-[#00205B] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {rows.some((r) => r.existingHasNoGrade) && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fillMissingGrades}
                      onChange={(e) => setFillMissingGrades(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Also fill in grades on existing ungraded items
                  </label>
                )}
              </div>

              {/* Extracted Rows Table */}
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {visibleRows.map((row) => (
                  <div
                    key={row.tempId}
                    className={`px-4 py-2.5 flex flex-wrap items-center gap-2.5 ${
                      row.alreadyExists ? "bg-slate-50/80 opacity-80" : "hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={row.alreadyExists}
                      checked={row.selected}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev
                            ? prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, selected: e.target.checked }
                                  : r
                              )
                            : prev
                        )
                      }
                      className="rounded border-slate-300"
                    />

                    <div className="flex-1 min-w-[170px]">
                      <input
                        value={row.title}
                        disabled={row.alreadyExists}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev
                              ? prev.map((r) =>
                                  r.tempId === row.tempId
                                    ? { ...r, title: e.target.value }
                                    : r
                                )
                              : prev
                          )
                        }
                        className="w-full text-xs font-semibold text-slate-900 bg-transparent rounded px-1 py-0.5 focus:bg-white focus:ring-1 focus:ring-[#00205B] focus:outline-none disabled:text-slate-500"
                      />
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          row.alreadyExists
                            ? "bg-slate-200 text-slate-600"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {row.alreadyExists
                          ? "Already in course • Kept as-is"
                          : "New • Will append"}
                      </span>
                    </div>

                    {/* Category Picker */}
                    <select
                      value={row.categoryId}
                      disabled={row.alreadyExists}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev
                            ? prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, categoryId: e.target.value }
                                  : r
                              )
                            : prev
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 disabled:bg-slate-100"
                    >
                      {course.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.weight}%)
                        </option>
                      ))}
                    </select>

                    {/* Due Date */}
                    <input
                      type="date"
                      value={row.dueDate}
                      disabled={row.alreadyExists}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev
                            ? prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, dueDate: e.target.value }
                                  : r
                              )
                            : prev
                        )
                      }
                      className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-700 disabled:bg-slate-100"
                    />

                    {/* Score */}
                    <div className="flex items-center gap-1 text-xs">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="—"
                        disabled={row.alreadyExists && !fillMissingGrades}
                        value={row.pointsEarned}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev
                              ? prev.map((r) =>
                                  r.tempId === row.tempId
                                    ? {
                                        ...r,
                                        pointsEarned: e.target.value,
                                        status:
                                          e.target.value.trim() !== ""
                                            ? "Graded"
                                            : r.status === "Graded"
                                            ? "Pending"
                                            : r.status,
                                      }
                                    : r
                                )
                              : prev
                          )
                        }
                        className="w-14 rounded-md border border-slate-200 px-1.5 py-1 text-right font-semibold text-slate-900"
                      />
                      <span className="text-slate-400">/</span>
                      <input
                        type="number"
                        disabled={row.alreadyExists && !fillMissingGrades}
                        value={row.pointsPossible}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev
                              ? prev.map((r) =>
                                  r.tempId === row.tempId
                                    ? { ...r, pointsPossible: e.target.value }
                                    : r
                                )
                              : prev
                          )
                        }
                        className="w-14 rounded-md border border-slate-200 px-1.5 py-1 text-slate-700"
                      />
                    </div>

                    {/* Status */}
                    <select
                      value={row.status}
                      disabled={row.alreadyExists}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev
                            ? prev.map((r) =>
                                r.tempId === row.tempId
                                  ? { ...r, status: e.target.value as Assignment["status"] }
                                  : r
                              )
                            : prev
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                    >
                      <option value="Pending">Yet to Submit</option>
                      <option value="Submitted">Submitted</option>
                      <option value="Graded">Graded</option>
                    </select>

                    {/* Permanently remove from preview */}
                    <button
                      type="button"
                      onClick={() =>
                        setRows((prev) =>
                          prev ? prev.filter((r) => r.tempId !== row.tempId) : prev
                        )
                      }
                      className="text-slate-300 hover:text-red-500 cursor-pointer"
                      title="Delete from import"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          {rows ? (
            <>
              <button
                type="button"
                onClick={() => setRows(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← Scan Another Screenshot
              </button>
              <button
                type="button"
                onClick={handleConfirmMerge}
                disabled={newSelectedCount === 0 && !fillMissingGrades}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                Append {newSelectedCount} New Assignment{newSelectedCount === 1 ? "" : "s"}
                {existingCount > 0 ? ` (Keep ${existingCount} Existing As-Is)` : ""}
              </button>
            </>
          ) : (
            <>
              <span className="text-[11px] text-slate-400">
                Existing assignments in {course.code} will never be overwritten
              </span>
              <button
                type="button"
                onClick={handleScan}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reading Gradebook...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#C5A922]" />
                    Scan Gradebook
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}