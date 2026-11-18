"use client";

import { useRef, useState } from "react";
import { useBlueberry } from "@/lib/store";
import { DEFAULT_GRADE_SCALE, GradeCategory, GradeScaleEntry } from "@/lib/types";
import { Upload, Sparkles, X, Loader2, CheckCircle2, FileText, AlertTriangle } from "lucide-react";

interface ImportCourseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ImportCourseModal({ isOpen, onClose }: ImportCourseModalProps) {
  const { importSyllabusData } = useBlueberry();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editable parsed preview state
  const [step, setStep] = useState<"upload" | "preview">("upload");
  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [credits, setCredits] = useState(3);
  const [instructor, setInstructor] = useState("TBA");
  const [schedule, setSchedule] = useState("TBA");
  const [room, setRoom] = useState("TBA");
  const [categories, setCategories] = useState<GradeCategory[]>([]);
  const [gradeScale, setGradeScale] = useState<GradeScaleEntry[]>(DEFAULT_GRADE_SCALE);
  const [assignments, setAssignments] = useState<any[]>([]);

  if (!isOpen) return null;

  const handleAnalyze = async () => {
    if (!file && !rawText.trim()) {
      setError("Please upload a syllabus file or paste text first.");
      return;
    }

    setIsParsing(true);
    setError(null);

    try {
      const formData = new FormData();
      if (file) formData.append("file", file);
      if (rawText.trim()) formData.append("text", rawText.trim());
      formData.append("courseCode", "NEW");
      formData.append("courseName", "New Course");

      const res = await fetch("/api/parse-syllabus", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse syllabus.");

      if (data.courseCode && data.courseCode !== "NEW") setCourseCode(data.courseCode);
      else setCourseCode("EE301"); // Sensible fallback code

      if (data.courseName) setCourseName(data.courseName);
      else setCourseName(file?.name.replace(/\.[^/.]+$/, "") || "Custom Course");

      if (data.credits) setCredits(data.credits);
      if (data.gradeScale && data.gradeScale.length > 0) setGradeScale(data.gradeScale);
      if (data.categories && data.categories.length > 0) setCategories(data.categories);
      else setCategories([
        { id: `cat-1`, name: "Exams", weight: 50 },
        { id: `cat-2`, name: "Assignments", weight: 50 },
      ]);

      if (data.assignments) setAssignments(data.assignments);

      setStep("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Parsing failed.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveCourse = () => {
    if (!courseCode.trim()) {
      setError("Course code is required (e.g. NE301).");
      return;
    }

    importSyllabusData(
      courseCode.toUpperCase(),
      categories,
      assignments,
      gradeScale,
      courseName || courseCode.toUpperCase(),
      credits
    );

    // Reset and close
    setFile(null);
    setRawText("");
    setStep("upload");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full overflow-hidden border border-slate-200 my-8">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#C5A922]" />
            <h2 className="text-base font-semibold text-slate-900">Import Course via Syllabus</h2>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {step === "upload" ? (
            <div className="space-y-5">
              <p className="text-sm text-slate-500">
                Upload your course syllabus PDF or paste the text. Blueberry will automatically extract the course name, code, credits, grading scale, and assignments to create a permanent card on your dashboard.
              </p>

              {/* Drop Zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-6 text-center hover:border-slate-300 hover:bg-slate-50 transition cursor-pointer"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                {file ? (
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-[#00205B]" />
                    <div className="text-left">
                      <p className="text-sm font-semibold text-slate-900">{file.name}</p>
                      <p className="text-xs text-slate-500">Ready for AI extraction</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-400 mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      Drop syllabus PDF here, or <span className="text-[#00205B] underline">browse</span>
                    </p>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Or paste syllabus text</label>
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste course info, grading breakdown, or schedule..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-[#00205B] focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={isParsing || (!file && !rawText.trim())}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg disabled:opacity-50 transition shadow-sm cursor-pointer"
                >
                  {isParsing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing Syllabus...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Extract &amp; Preview Course
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 p-3 rounded-lg border border-emerald-200 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Syllabus successfully parsed! Verify details below before adding to your dashboard.</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Course Code *</label>
                  <input
                    type="text"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    placeholder="e.g. EE301"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Course Title</label>
                  <input
                    type="text"
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Credits (for QPR)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={credits}
                    onChange={(e) => setCredits(Number(e.target.value) || 3)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Instructor</label>
                  <input
                    type="text"
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Schedule / Room</label>
                  <input
                    type="text"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Extracted Categories &amp; Deliverables</p>
                  <p className="text-xs text-slate-500">{categories.length} categories • {assignments.length} assignments found</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("upload")}
                  className="text-xs font-medium text-[#00205B] hover:underline"
                >
                  Upload different file
                </button>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep("upload")}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSaveCourse}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg transition shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Course to Dashboard Forever
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}