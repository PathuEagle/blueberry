"use client";

import React, { useState, useRef } from "react";
import { useBlueberry } from "@/lib/store";
import type { Assignment, GradeCategory, GradeScaleEntry } from "@/lib/types";
import {
  Upload,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Loader2,
  X,
  Eye,
  Trash2,
  Calendar,
  User,
  Clock,
  Percent,
  ShieldAlert,
  Plus,
} from "lucide-react";

interface ParsedAssignment {
  tempId: string;
  selected: boolean;
  title: string;
  type: NonNullable<Assignment["type"]>;
  dueDate: string;
  dueTime: string;
  categoryName: string;
  pointsPossible: number;
  description?: string;
  sourceQuote: string;
  sourcePage: number;
  confidence: NonNullable<Assignment["confidence"]>;
}

interface ParsedSyllabus {
  fileName: string;
  summary: string;
  course: {
    code: string;
    name: string;
    credits: number;
    term: string;
    instructor: string;
    instructorEmail: string;
    officeLocation: string;
    officeHours: string;
    schedule: string;
    room: string;
  };
  policies: {
    latePolicy?: string;
    attendancePolicy?: string;
    dropPolicy?: string;
    sourceQuote?: string;
  };
  categories: GradeCategory[];
  gradeScale: GradeScaleEntry[];
  assignments: ParsedAssignment[];
  warnings: string[];
}

interface ImportCourseModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCourseCode?: string;
}

const ANALYSIS_STEPS = [
  "Reading syllabus pages & tables...",
  "Extracting instructor, office hours & class schedule...",
  "Mapping grade weights, cutoffs & late policies...",
  "Pinpointing exam dates, deadlines & source quotes...",
];

export default function ImportCourseModal({
  isOpen,
  onClose,
  defaultCourseCode,
}: ImportCourseModalProps) {
  const { importSyllabusData } = useBlueberry();

  const [mode, setMode] = useState<"file" | "paste">("file");
  const [stage, setStage] = useState<"upload" | "analyzing" | "review">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [parsed, setParsed] = useState<ParsedSyllabus | null>(null);
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetModal = () => {
    setStage("upload");
    setSelectedFile(null);
    setRawText("");
    setParsed(null);
    setError(null);
    setExpandedSourceId(null);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const handleAnalyze = async () => {
    setError(null);
    if (mode === "file" && !selectedFile) {
      setError("Drop a PDF, Word doc, screenshot, or text file first.");
      return;
    }
    if (mode === "paste" && rawText.trim().length < 30) {
      setError("Paste more syllabus content so there is enough context to parse.");
      return;
    }

    setStage("analyzing");
    setStepIndex(0);

    const interval = setInterval(() => {
      setStepIndex((prev) => (prev < ANALYSIS_STEPS.length - 1 ? prev + 1 : prev));
    }, 1400);

    try {
      const formData = new FormData();
      if (mode === "file" && selectedFile) {
        formData.append("file", selectedFile);
      } else {
        formData.append("rawText", rawText);
      }
      if (defaultCourseCode) {
        formData.append("courseCode", defaultCourseCode);
      }

      const res = await fetch("/api/parse-syllabus", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze syllabus.");
      }

      const stamp = Date.now();
      const normalizedCategories: GradeCategory[] = (data.categories || []).map(
        (c: { name?: string; weight?: number }, idx: number) => ({
          id: `cat-${stamp}-${idx}`,
          name: c.name || `Category ${idx + 1}`,
          weight: Number(c.weight) || 0,
        })
      );

      const normalizedGradeScale: GradeScaleEntry[] = Array.isArray(data.gradeScale)
        ? data.gradeScale.map((g: { letter?: string; minPercent?: number; qpr?: number }) => ({
            letter: String(g.letter || ""),
            minPercent: Number(g.minPercent) || 0,
            qpr: Number(g.qpr) || 0,
          }))
        : [];

      const normalizedAssignments: ParsedAssignment[] = (data.assignments || []).map(
        (a: Partial<ParsedAssignment>, idx: number) => ({
          tempId: `tmp-${stamp}-${idx}`,
          selected: a.type !== "reading",
          title: a.title || "Untitled Deliverable",
          type: a.type || "homework",
          dueDate: a.dueDate || "",
          dueTime: a.dueTime || "23:59",
          categoryName: a.categoryName || normalizedCategories[0]?.name || "Coursework",
          pointsPossible: Number(a.pointsPossible) || 100,
          description: a.description || undefined,
          sourceQuote: a.sourceQuote || "",
          sourcePage: Number(a.sourcePage) || 1,
          confidence: a.confidence || "high",
        })
      );

      setParsed({
        fileName: data.fileName || selectedFile?.name || "Pasted Syllabus",
        summary: data.summary || "",
        course: {
          code: defaultCourseCode || data.course?.code || data.courseCode || "COURSE",
          name: data.course?.name || data.courseName || "New Course",
          credits: Number(data.course?.credits ?? data.credits) || 3,
          term: data.course?.term || "",
          instructor: data.course?.instructor || "Faculty",
          instructorEmail: data.course?.instructorEmail || "",
          officeLocation: data.course?.officeLocation || "",
          officeHours: data.course?.officeHours || "",
          schedule: data.course?.schedule || "TBA",
          room: data.course?.room || "TBA",
        },
        policies: data.policies || {},
        categories: normalizedCategories,
        gradeScale: normalizedGradeScale,
        assignments: normalizedAssignments,
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
      });

      setStage("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStage("upload");
    } finally {
      clearInterval(interval);
    }
  };

  const handleConfirmImport = () => {
    if (!parsed) return;

    const courseCode = parsed.course.code.trim().toUpperCase() || "COURSE";
    const categoriesToImport: GradeCategory[] =
      parsed.categories.length > 0
        ? parsed.categories
        : [{ id: `cat-${Date.now()}-default`, name: "Coursework", weight: 100 }];

    const categoryIdByName = new Map(
      categoriesToImport.map((c) => [c.name.trim().toLowerCase(), c.id])
    );
    const fallbackCatId = categoriesToImport[0].id;

    const selectedAssignments: Omit<Assignment, "id">[] = parsed.assignments
      .filter((a) => a.selected)
      .map((a) => ({
        title: a.title.trim() || "Untitled Deliverable",
        categoryId:
          categoryIdByName.get(a.categoryName.trim().toLowerCase()) || fallbackCatId,
        dueDate: a.dueDate || "TBA",
        dueTime: a.dueTime || "23:59",
        pointsPossible: a.pointsPossible,
        pointsEarned: null,
        status: "Pending",
        description: a.description || undefined,
        source: "Syllabus AI",
        type: a.type,
        sourceQuote: a.sourceQuote || undefined,
        sourcePage: a.sourcePage,
        confidence: a.confidence,
      }));

    importSyllabusData(
      courseCode,
      categoriesToImport,
      selectedAssignments,
      parsed.gradeScale.length > 0 ? parsed.gradeScale : undefined,
      parsed.course.name,
      parsed.course.credits,
      {
        name: parsed.course.name,
        credits: parsed.course.credits,
        instructor: parsed.course.instructor,
        instructorEmail: parsed.course.instructorEmail,
        officeLocation: parsed.course.officeLocation,
        officeHours: parsed.course.officeHours,
        schedule: parsed.course.schedule,
        room: parsed.course.room,
        policies: parsed.policies,
        syllabusFileName: parsed.fileName,
        summary: parsed.summary,
      }
    );

    handleClose();
  };

  const handleDeleteAssignment = (tempId: string) => {
    if (!parsed) return;
    if (expandedSourceId === tempId) setExpandedSourceId(null);
    setParsed({
      ...parsed,
      assignments: parsed.assignments.filter((item) => item.tempId !== tempId),
    });
  };

  const handleDeleteAllAssignments = () => {
    if (!parsed) return;
    setExpandedSourceId(null);
    setParsed({ ...parsed, assignments: [] });
  };

  const totalWeight = parsed
    ? parsed.categories.reduce((acc, c) => acc + (Number(c.weight) || 0), 0)
    : 0;

  const selectedCount = parsed
    ? parsed.assignments.filter((a) => a.selected).length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00205B] flex items-center justify-center text-[#C5A922]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Syllabus Intelligence Import
              </h2>
              <p className="text-xs text-slate-500">
                Drop a PDF, Word doc, or screenshot — keep or permanently delete any extracted deadlines before creating the course.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* STAGE 1: UPLOAD */}
          {stage === "upload" && (
            <div className="space-y-5">
              {/* Mode Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMode("file")}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === "file"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Upload PDF / Word / Screenshot
                </button>
                <button
                  type="button"
                  onClick={() => setMode("paste")}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    mode === "paste"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Paste Syllabus Text
                </button>
              </div>

              {mode === "file" ? (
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
                    if (dropped) setSelectedFile(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
                    isDragging
                      ? "border-[#00205B] bg-blue-50/70"
                      : selectedFile
                      ? "border-emerald-400 bg-emerald-50/40"
                      : "border-slate-300 hover:border-[#00205B] hover:bg-slate-50"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.odt,.xlsx,.xls,.pptx,.png,.jpg,.jpeg,.webp,.heic,.txt,.md"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />

                  {selectedFile ? (
                    <div className="space-y-2">
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        {selectedFile.type.startsWith("image/") ? (
                          <ImageIcon className="w-6 h-6" />
                        ) : (
                          <FileText className="w-6 h-6" />
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(selectedFile.size / 1024).toFixed(1)} KB • Click to swap file
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-[#00205B] flex items-center justify-center">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Drop your syllabus here, or click to browse
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Supports PDF, Word (.docx/.doc), Excel, PowerPoint, PNG/JPG screenshots, and TXT files
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <textarea
                  rows={10}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste your syllabus text, course schedule table, and grading breakdown here..."
                  className="w-full rounded-xl border border-slate-300 p-4 text-sm font-mono focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none"
                />
              )}

              {/* What gets extracted preview strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {[
                  { icon: User, label: "Instructor & Office" },
                  { icon: Clock, label: "Meeting Schedule" },
                  { icon: Percent, label: "Weights & Policies" },
                  { icon: Calendar, label: "Source-Linked Dates" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700 font-medium"
                  >
                    <item.icon className="w-3.5 h-3.5 text-[#00205B]" />
                    {item.label}
                  </div>
                ))}
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: ANALYZING */}
          {stage === "analyzing" && (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-5">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-[#00205B]/10 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-[#00205B] animate-spin" />
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-slate-900">
                  Turning your syllabus into a semester plan...
                </p>
                <p className="text-xs text-slate-500">
                  {ANALYSIS_STEPS[stepIndex]}
                </p>
              </div>
              <div className="w-64 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00205B] transition-all duration-700"
                  style={{
                    width: `${((stepIndex + 1) / ANALYSIS_STEPS.length) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* STAGE 3: REVIEW & SOURCE CHECK */}
          {stage === "review" && parsed && (
            <div className="space-y-6">
              {/* Warnings Banner */}
              {parsed.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Items to double-check before importing
                  </div>
                  <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                    {parsed.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Top Summary Cards: Course Identity + Instructor & Policies */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Course Identity
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Code</label>
                      <input
                        value={parsed.course.code}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, code: e.target.value },
                          })
                        }
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[11px] text-slate-500">Title</label>
                      <input
                        value={parsed.course.name}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, name: e.target.value },
                          })
                        }
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Credits</label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        step="0.5"
                        value={parsed.course.credits}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: {
                              ...parsed.course,
                              credits: Number(e.target.value) || 3,
                            },
                          })
                        }
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Schedule</label>
                      <input
                        value={parsed.course.schedule}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, schedule: e.target.value },
                          })
                        }
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Room / Hall</label>
                      <input
                        value={parsed.course.room}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, room: e.target.value },
                          })
                        }
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Editable Instructor & Policies Card */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Instructor &amp; Policies
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Instructor</label>
                      <input
                        value={parsed.course.instructor}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, instructor: e.target.value },
                          })
                        }
                        placeholder="Faculty"
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Email</label>
                      <input
                        value={parsed.course.instructorEmail}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: {
                              ...parsed.course,
                              instructorEmail: e.target.value,
                            },
                          })
                        }
                        placeholder="name@usna.edu"
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Office</label>
                      <input
                        value={parsed.course.officeLocation}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: {
                              ...parsed.course,
                              officeLocation: e.target.value,
                            },
                          })
                        }
                        placeholder="Hall & Room"
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Office Hours</label>
                      <input
                        value={parsed.course.officeHours}
                        onChange={(e) =>
                          setParsed({
                            ...parsed,
                            course: { ...parsed.course, officeHours: e.target.value },
                          })
                        }
                        placeholder="EI hours"
                        className="w-full mt-0.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>
                  {(parsed.policies.latePolicy || parsed.policies.dropPolicy) && (
                    <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-[11px] text-slate-700 space-y-1">
                      {parsed.policies.latePolicy && (
                        <p>
                          <ShieldAlert className="w-3 h-3 inline mr-1 text-amber-600" />
                          <strong>Late Policy:</strong> {parsed.policies.latePolicy}
                        </p>
                      )}
                      {parsed.policies.dropPolicy && (
                        <p>
                          <CheckCircle2 className="w-3 h-3 inline mr-1 text-emerald-600" />
                          <strong>Drop Policy:</strong> {parsed.policies.dropPolicy}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Grade Breakdown Editor */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Grade Breakdown ({parsed.categories.length} categories)
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        Math.abs(totalWeight - 100) < 0.5
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      Total: {totalWeight}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setParsed({
                          ...parsed,
                          categories: [
                            ...parsed.categories,
                            { id: `cat-${Date.now()}`, name: "New Category", weight: 0 },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {parsed.categories.map((cat, idx) => (
                    <div
                      key={cat.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5"
                    >
                      <input
                        value={cat.name}
                        onChange={(e) => {
                          const oldName = cat.name;
                          const newName = e.target.value;
                          const nextCats = [...parsed.categories];
                          nextCats[idx] = { ...cat, name: newName };
                          const nextAsgs = parsed.assignments.map((a) =>
                            a.categoryName.toLowerCase() === oldName.toLowerCase()
                              ? { ...a, categoryName: newName }
                              : a
                          );
                          setParsed({
                            ...parsed,
                            categories: nextCats,
                            assignments: nextAsgs,
                          });
                        }}
                        className="flex-1 text-xs font-medium text-slate-800 focus:outline-none"
                      />
                      <input
                        type="number"
                        value={cat.weight}
                        onChange={(e) => {
                          const next = [...parsed.categories];
                          next[idx] = { ...cat, weight: Number(e.target.value) };
                          setParsed({ ...parsed, categories: next });
                        }}
                        className="w-14 text-right text-xs font-bold text-slate-900 border-l border-slate-200 pl-2 focus:outline-none"
                      />
                      <span className="text-xs text-slate-400">%</span>
                      <button
                        type="button"
                        onClick={() =>
                          setParsed({
                            ...parsed,
                            categories: parsed.categories.filter((c) => c.id !== cat.id),
                          })
                        }
                        className="text-slate-300 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Source-Linked Key Dates & Deliverables */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Extracted Deadlines ({selectedCount} of {parsed.assignments.length} kept)
                  </p>
                  {parsed.assignments.length > 0 && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const allSelected = selectedCount === parsed.assignments.length;
                          setParsed({
                            ...parsed,
                            assignments: parsed.assignments.map((a) => ({
                              ...a,
                              selected: !allSelected,
                            })),
                          });
                        }}
                        className="text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
                      >
                        {selectedCount === parsed.assignments.length
                          ? "Deselect All"
                          : "Select All"}
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={handleDeleteAllAssignments}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete All (Skip Assignments)
                      </button>
                    </div>
                  )}
                </div>

                {parsed.assignments.length > 0 ? (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {parsed.assignments.map((asg, idx) => {
                      const isSourceOpen = expandedSourceId === asg.tempId;
                      return (
                        <div key={asg.tempId} className="px-4 py-2.5 hover:bg-slate-50/70">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={asg.selected}
                              onChange={(e) => {
                                const next = [...parsed.assignments];
                                next[idx] = { ...asg, selected: e.target.checked };
                                setParsed({ ...parsed, assignments: next });
                              }}
                              className="rounded border-slate-300 text-[#00205B]"
                              title="Keep or skip this assignment"
                            />

                            <input
                              value={asg.title}
                              onChange={(e) => {
                                const next = [...parsed.assignments];
                                next[idx] = { ...asg, title: e.target.value };
                                setParsed({ ...parsed, assignments: next });
                              }}
                              className="flex-1 text-xs font-semibold text-slate-900 bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#00205B] rounded px-1 py-0.5"
                            />

                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
                              {asg.type}
                            </span>

                            <input
                              type="date"
                              value={asg.dueDate}
                              onChange={(e) => {
                                const next = [...parsed.assignments];
                                next[idx] = { ...asg, dueDate: e.target.value };
                                setParsed({ ...parsed, assignments: next });
                              }}
                              className="text-xs text-slate-700 border border-slate-200 rounded-md px-2 py-1"
                            />

                            {asg.sourceQuote && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSourceId(isSourceOpen ? null : asg.tempId)
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                                  isSourceOpen
                                    ? "bg-[#00205B] text-white"
                                    : "bg-blue-50 text-[#00205B] hover:bg-blue-100"
                                }`}
                                title="Verify against exact syllabus line"
                              >
                                <Eye className="w-3 h-3" />
                                Source
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteAssignment(asg.tempId)}
                              className="p-1 text-slate-300 hover:text-red-500 transition cursor-pointer"
                              title="Permanently delete this assignment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* View Source citation drawer */}
                          {isSourceOpen && asg.sourceQuote && (
                            <div className="mt-2 ml-7 rounded-lg bg-slate-900 text-slate-100 px-3 py-2 text-[11px] flex items-start justify-between gap-3">
                              <p className="font-mono leading-relaxed">
                                &ldquo;{asg.sourceQuote}&rdquo;
                              </p>
                              <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                                {parsed.fileName} • p.{asg.sourcePage}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    No syllabus assignments will be imported. Your course details, policies, and grade weights will still be saved — you can scan your Blackboard gradebook inside the course anytime.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          {stage === "review" ? (
            <>
              <button
                type="button"
                onClick={() => setStage("upload")}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← Upload a different file
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] transition shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                {selectedCount > 0
                  ? `Import ${selectedCount} Deadline${selectedCount === 1 ? "" : "s"} & Course Plan`
                  : "Create Course (Weights & Info Only)"}
              </button>
            </>
          ) : (
            <>
              <span className="text-[11px] text-slate-400">
                Organizes course logistics only • Verified against source quotes
              </span>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={stage === "analyzing"}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] transition shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#C5A922]" />
                Analyze Syllabus
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}