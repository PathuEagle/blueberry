"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import AssignmentsToolbar from "@/components/course/AssignmentsToolbar";
import { useBlueberry } from "@/lib/store";
import {
  Assignment,
  GradeCategory,
  DEFAULT_GRADE_SCALE,
  calculateCourseGrade,
} from "@/lib/types";
import FinalExamSolver from "@/components/course/FinalExamSolver";
import GradesTab from "@/components/course/GradesTab";
import SyllabusTab from "@/components/course/SyllabusTab";
import GradebookImportModal from "@/components/course/GradebookImportModal";
import CourseStreamPanel from "@/components/course/CourseStreamPanel";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Edit2,
  Eye,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  MessageSquare,
  Percent,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";

type TabId = "stream" | "classwork" | "grades" | "syllabus";

function formatShortDate(dueDate: string): string {
  if (!dueDate || dueDate === "TBA") return "TBA";
  const parsed = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dueDate;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getDateSortTime(dueDate: string): number {
  if (!dueDate || dueDate === "TBA") return Number.MAX_SAFE_INTEGER;
  const time = new Date(`${dueDate}T00:00:00`).getTime();
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

export default function CourseWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const code = decodeURIComponent(String(params.code || "")).trim().toUpperCase();
  const {
    courses,
    addAssignment,
    updateAssignment,
    deleteAssignment,
    updateCourseMetadata,
    updateCourseCategories,
    setCourseStatus,
    deleteCourse,
  } = useBlueberry();

  const course = courses.find((c) => c.code.trim().toUpperCase() === code);

  const [activeTab, setActiveTab] = useState<TabId>("stream");
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);
  const [isGradebookModalOpen, setIsGradebookModalOpen] = useState(false);

  // Filtering & Sorting State for Classwork
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("dueDate");

  // Edit Course Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editCredits, setEditCredits] = useState("3");
  const [editSection, setEditSection] = useState("");
  const [editTerm, setEditTerm] = useState("Fall 2026");
  const [editInstructor, setEditInstructor] = useState("");
  const [editInstructorEmail, setEditInstructorEmail] = useState("");
  const [editOfficeLocation, setEditOfficeLocation] = useState("");
  const [editOfficeHours, setEditOfficeHours] = useState("");
  const [editSchedule, setEditSchedule] = useState("");
  const [editRoom, setEditRoom] = useState("");
  const [editLatePolicy, setEditLatePolicy] = useState("");
  const [editDropPolicy, setEditDropPolicy] = useState("");
  const [editAttendancePolicy, setEditAttendancePolicy] = useState("");

  // Edit Categories & Weights Modal State
  const [isWeightsModalOpen, setIsWeightsModalOpen] = useState(false);
  const [draftCategories, setDraftCategories] = useState<GradeCategory[]>([]);

  // Complete / Archive Course Modal State
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completeTerm, setCompleteTerm] = useState("Fall 2026");
  const [completeLetter, setCompleteLetter] = useState("");
  const [completePercent, setCompletePercent] = useState("");

  // Permanent Delete Confirmation Popup State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Add assignment form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newDueDate, setNewDueDate] = useState("2026-12-01");
  const [newDueTime, setNewDueTime] = useState("23:59");
  const [newPoints, setNewPoints] = useState("100");

  if (!course) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] flex flex-col items-center justify-center bg-slate-50 p-6">
        <h1 className="text-xl font-semibold text-slate-900">
          Course &ldquo;{code}&rdquo; not found
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Select one of your courses from the dashboard.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-4 py-2 text-sm font-medium text-white hover:bg-[#001845] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </main>
    );
  }

  const grade = calculateCourseGrade(course);
  const isCompleted = course.status === "completed";
  const displayPercent =
    isCompleted && course.finalPercent !== undefined && course.finalPercent !== null
      ? course.finalPercent
      : grade.percentage;
  const displayLetter =
    isCompleted && course.finalLetter ? course.finalLetter : grade.letter;

  const pendingAssignments = course.assignments
    .filter((a) => a.status === "Pending")
    .sort((a, b) => getDateSortTime(a.dueDate) - getDateSortTime(b.dueDate));

  const counts = {
    all: course.assignments.length,
    upcoming: course.assignments.filter((a) => a.status === "Pending").length,
    completed: course.assignments.filter(
      (a) => a.status === "Submitted" || a.status === "Graded"
    ).length,
    graded: course.assignments.filter((a) => a.status === "Graded").length,
    submitted: course.assignments.filter((a) => a.status === "Submitted").length,
  };

  const openEditModal = () => {
    setEditName(course.name || "");
    setEditCode(course.code || "");
    setEditCredits(String(course.credits ?? 3));
    setEditSection(course.section || "");
    setEditTerm(course.term || "Fall 2026");
    setEditInstructor(course.instructor || "");
    setEditInstructorEmail(course.instructorEmail || "");
    setEditOfficeLocation(course.officeLocation || "");
    setEditOfficeHours(course.officeHours || "");
    setEditSchedule(course.schedule || "");
    setEditRoom(course.room || "");
    setEditLatePolicy(course.policies?.latePolicy || "");
    setEditDropPolicy(course.policies?.dropPolicy || "");
    setEditAttendancePolicy(course.policies?.attendancePolicy || "");
    setIsEditModalOpen(true);
  };

  const openWeightsModal = () => {
    setDraftCategories(
      course.categories.length > 0
        ? course.categories.map((c) => ({ ...c }))
        : [{ id: `cat-${Date.now()}-1`, name: "Coursework", weight: 100 }]
    );
    setIsWeightsModalOpen(true);
  };

  const openCompleteModal = () => {
    setCompleteTerm(course.term || "Fall 2026");
    setCompleteLetter(course.finalLetter || grade.letter || "A");
    setCompletePercent(
      course.finalPercent !== undefined && course.finalPercent !== null
        ? String(course.finalPercent)
        : grade.percentage !== null
        ? String(grade.percentage)
        : ""
    );
    setIsCompleteModalOpen(true);
  };

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault();
    updateCourseCategories(course.code, draftCategories);
    setIsWeightsModalOpen(false);
  };

  const handleConfirmComplete = (e: React.FormEvent) => {
    e.preventDefault();
    const pctNum =
      completePercent.trim() !== "" && !Number.isNaN(Number(completePercent))
        ? Number(completePercent)
        : null;
    setCourseStatus(course.code, "completed", {
      term: completeTerm.trim() || "Fall 2026",
      finalLetter: completeLetter.trim() || undefined,
      finalPercent: pctNum,
    });
    setIsCompleteModalOpen(false);
  };

  const handleConfirmDeleteCourse = () => {
    deleteCourse(course.id);
    setIsDeleteModalOpen(false);
    router.push("/dashboard");
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const categoryId = newCategoryId || course.categories[0]?.id || "";
    addAssignment(course.code, {
      title: newTitle.trim(),
      categoryId,
      dueDate: newDueDate,
      dueTime: newDueTime,
      pointsEarned: null,
      pointsPossible: Number(newPoints) || 100,
      status: "Pending",
      source: "Manual",
    });
    setNewTitle("");
    setShowAddForm(false);
  };

  const handleSaveCourseMetadata = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCredits = Number(editCredits);
    const hasPolicyEdits =
      editLatePolicy.trim() ||
      editDropPolicy.trim() ||
      editAttendancePolicy.trim() ||
      course.policies?.sourceQuote;

    updateCourseMetadata(course.code, {
      name: editName.trim() || course.name,
      credits: parsedCredits > 0 ? parsedCredits : course.credits,
      section: editSection.trim() || "Sec 01",
      term: editTerm.trim() || "Fall 2026",
      instructor: editInstructor.trim() || "Faculty",
      instructorEmail: editInstructorEmail.trim(),
      officeLocation: editOfficeLocation.trim(),
      officeHours: editOfficeHours.trim(),
      schedule: editSchedule.trim() || "TBA",
      room: editRoom.trim() || "TBA",
      policies: hasPolicyEdits
        ? {
            ...course.policies,
            latePolicy: editLatePolicy.trim() || undefined,
            dropPolicy: editDropPolicy.trim() || undefined,
            attendancePolicy: editAttendancePolicy.trim() || undefined,
          }
        : undefined,
    });
    setIsEditModalOpen(false);
  };

  const toggleStatus = (assignment: Assignment) => {
    const nextStatus: Assignment["status"] =
      assignment.status === "Pending"
        ? "Submitted"
        : assignment.status === "Submitted"
        ? "Pending"
        : "Graded";
    if (assignment.status !== "Graded") {
      updateAssignment(course.code, assignment.id, { status: nextStatus });
    }
  };

  const matchesActiveFilters = (a: Assignment) => {
    if (
      searchQuery.trim() &&
      !a.title.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    if (statusFilter === "UPCOMING" || statusFilter === "Pending") {
      return a.status === "Pending";
    }
    if (statusFilter === "COMPLETED") {
      return a.status === "Submitted" || a.status === "Graded";
    }
    if (statusFilter !== "ALL") {
      return a.status === statusFilter;
    }
    return true;
  };

  const courseOverviewText = course.summary || course.syllabusSummary;
  const hasPolicies = Boolean(
    course.policies?.latePolicy ||
      course.policies?.dropPolicy ||
      course.policies?.attendancePolicy
  );

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "stream", label: "Stream", icon: <MessageSquare className="h-4 w-4" /> },
    { id: "classwork", label: "Classwork", icon: <FileText className="h-4 w-4" /> },
    {
      id: "grades",
      label: "Grades & What-If",
      icon: <GraduationCap className="h-4 w-4" />,
    },
    { id: "syllabus", label: "Syllabus AI", icon: <Sparkles className="h-4 w-4" /> },
  ];

  const filterPills = [
    { id: "ALL", label: `All (${counts.all})` },
    { id: "UPCOMING", label: `Upcoming / Yet to Submit (${counts.upcoming})` },
    { id: "COMPLETED", label: `Completed (${counts.completed})` },
    { id: "Graded", label: `Graded (${counts.graded})` },
    { id: "Submitted", label: `Submitted • Ungraded (${counts.submitted})` },
  ];

  const anyVisibleClasswork = course.assignments.some(matchesActiveFilters);
  const draftWeightTotal = draftCategories.reduce(
    (sum, c) => sum + (Number(c.weight) || 0),
    0
  );
  const gradeScale =
    course.gradeScale && course.gradeScale.length > 0
      ? course.gradeScale
      : DEFAULT_GRADE_SCALE;

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50/60 pb-16">
      {/* Top Sub-Header with Course Switcher & Tabs */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#00205B] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Courses
            </Link>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {courses.map((c) => (
                <Link
                  key={c.id}
                  href={`/dashboard/course/${encodeURIComponent(c.code)}`}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    c.code === course.code
                      ? "bg-[#00205B] text-white"
                      : c.status === "completed"
                      ? "text-slate-400 hover:bg-slate-100"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {c.code}
                </Link>
              ))}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex gap-1 overflow-x-auto -mb-px">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "border-[#00205B] text-[#00205B]"
                      : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 space-y-6">
        {/* Completed Archive Banner */}
        {isCompleted && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Archive className="w-4 h-4 text-emerald-700" />
              Archived as Completed ({course.term || "Past Term"}) — Final Grade:{" "}
              {displayLetter || "N/A"}
              {displayPercent !== null ? ` (${displayPercent}%)` : ""}
            </span>
            <button
              type="button"
              onClick={() => setCourseStatus(course.code, "active")}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-300 px-3 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore to Active Courses
            </button>
          </div>
        )}

        {/* Course Banner */}
        <section
          className="relative overflow-hidden rounded-2xl p-6 sm:p-8 text-white shadow-sm"
          style={{ backgroundColor: course.accentColor }}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(197,169,34,0.22),transparent_55%)]" />
          <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold tracking-wider backdrop-blur-xs">
                  {course.code}
                </span>
                <span className="text-xs font-medium text-white/80">
                  {course.section} • {course.credits} Credits
                  {course.term ? ` • ${course.term}` : ""}
                </span>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/25 transition cursor-pointer backdrop-blur-xs"
                >
                  <Edit2 className="h-3 w-3" />
                  Edit Course
                </button>
                <button
                  type="button"
                  onClick={openWeightsModal}
                  className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/25 transition cursor-pointer backdrop-blur-xs"
                >
                  <Percent className="h-3 w-3" />
                  Edit Weights
                </button>
                <button
                  type="button"
                  onClick={() => setIsGradebookModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded bg-[#C5A922] px-2.5 py-0.5 text-xs font-bold text-[#00205B] hover:bg-[#d6ba31] transition cursor-pointer shadow-xs"
                >
                  <Camera className="h-3 w-3" />
                  Scan Gradebook
                </button>
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={openCompleteModal}
                    className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-emerald-500/80 transition cursor-pointer backdrop-blur-xs"
                    title="Mark course completed and move to Past Courses"
                  >
                    <Archive className="h-3 w-3" />
                    Complete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded bg-red-500/25 px-2 py-0.5 text-xs font-semibold text-red-100 hover:bg-red-600 hover:text-white transition cursor-pointer backdrop-blur-xs"
                  title="Permanently delete this course"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">
                {course.name}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  {course.instructor}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {course.schedule}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {course.room}
                </span>
              </div>
            </div>

            {/* Live / Final Grade Pill */}
            <button
              type="button"
              onClick={() => setActiveTab("grades")}
              className="rounded-xl bg-white/12 px-4 py-3 text-left backdrop-blur-xs ring-1 ring-white/20 hover:bg-white/20 transition cursor-pointer"
            >
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/75">
                {isCompleted ? "Final Grade" : "Current Average"}
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold">
                  {displayPercent !== null ? `${displayPercent}%` : "N/A"}
                </span>
                {displayLetter && (
                  <span className="rounded bg-[#C5A922] px-1.5 py-0.5 text-xs font-bold text-[#00205B]">
                    {displayLetter}
                  </span>
                )}
              </div>
            </button>
          </div>
        </section>

        {/* TAB 1: STREAM */}
        {activeTab === "stream" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Sidebar */}
            <aside className="lg:col-span-4 space-y-5">
              {/* Upcoming */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-slate-900">Upcoming</h2>
                {pendingAssignments.length > 0 ? (
                  <ul className="mt-3.5 space-y-3">
                    {pendingAssignments.slice(0, 4).map((a) => (
                      <li key={a.id} className="text-sm">
                        <p className="font-medium text-slate-800">{a.title}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3 w-3" />
                          Due {formatShortDate(a.dueDate)}
                          {a.dueTime && a.dueDate !== "TBA" && ` at ${a.dueTime}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No upcoming deadlines.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("classwork")}
                  className="mt-4 text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
                >
                  View all classwork &rarr;
                </button>
              </div>

              {/* Instructor & Office Hours Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Instructor &amp; Logistics
                  </h2>
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="text-[11px] font-semibold text-[#00205B] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
                <div className="space-y-2 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-800">{course.instructor}</span>
                  </p>
                  {course.instructorEmail && (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <a
                        href={`mailto:${course.instructorEmail}`}
                        className="text-[#00205B] hover:underline truncate"
                      >
                        {course.instructorEmail}
                      </a>
                    </p>
                  )}
                  {(course.officeLocation || course.officeHours) && (
                    <p className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {[course.officeLocation, course.officeHours]
                          .filter(Boolean)
                          .join(" • ")}
                      </span>
                    </p>
                  )}
                </div>
                {courseOverviewText && (
                  <p className="pt-2 border-t border-slate-100 text-xs leading-relaxed text-slate-600">
                    {courseOverviewText}
                  </p>
                )}
              </div>

              {/* Syllabus Policies Card */}
              {hasPolicies && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 shadow-xs space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    Course Policies
                  </h2>
                  <div className="space-y-2 text-xs text-amber-950 leading-relaxed">
                    {course.policies?.latePolicy && (
                      <p>
                        <strong>Late Work:</strong> {course.policies.latePolicy}
                      </p>
                    )}
                    {course.policies?.dropPolicy && (
                      <p>
                        <strong>Dropped Grades:</strong> {course.policies.dropPolicy}
                      </p>
                    )}
                    {course.policies?.attendancePolicy && (
                      <p>
                        <strong>Attendance:</strong> {course.policies.attendancePolicy}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </aside>

            {/* Right Main Feed: Shared Course Code Stream + Private Personal Stream */}
            <div className="lg:col-span-8">
              <CourseStreamPanel course={course} />
            </div>
          </div>
        )}

        {/* TAB 2: CLASSWORK */}
        {activeTab === "classwork" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Classwork by Weighted Category
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {counts.all} total • {counts.graded} graded • {counts.submitted} submitted •{" "}
                  {counts.upcoming} yet to submit
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openWeightsModal}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <Percent className="h-3.5 w-3.5 text-[#00205B]" />
                  Edit Categories &amp; Weights
                </button>
                <button
                  type="button"
                  onClick={() => setIsGradebookModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#00205B] hover:bg-slate-50 transition cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-[#C5A922]" />
                  Scan Gradebook
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#001845] transition cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add Assignment
                </button>
              </div>
            </div>

            {/* Quick Status / Completion Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {filterPills.map((pill) => {
                const isActive =
                  statusFilter === pill.id ||
                  (pill.id === "UPCOMING" && statusFilter === "Pending");
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? "bg-[#00205B] text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Assignments Toolbar */}
            <AssignmentsToolbar
              onSearchChange={setSearchQuery}
              onStatusFilterChange={setStatusFilter}
              onSortChange={setSortBy}
            />

            {showAddForm && (
              <form
                onSubmit={handleCreateAssignment}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assignment Title
                    </label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g., Lab 13: Network Defense"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={newCategoryId || course.categories[0]?.id || ""}
                      onChange={(e) => setNewCategoryId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                    >
                      {course.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({cat.weight}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Points Possible
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newPoints}
                      onChange={(e) => setNewPoints(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Due Date
                    </label>
                    <input
                      type="date"
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Due Time
                    </label>
                    <input
                      type="time"
                      value={newDueTime}
                      onChange={(e) => setNewDueTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#00205B] px-4 py-2 text-xs font-medium text-white hover:bg-[#001845] cursor-pointer"
                  >
                    Save Assignment
                  </button>
                </div>
              </form>
            )}

            {/* Category Sections */}
            {anyVisibleClasswork || (!searchQuery && statusFilter === "ALL") ? (
              <div className="space-y-6">
                {course.categories.map((category) => {
                  const items = course.assignments
                    .filter((a) => a.categoryId === category.id)
                    .filter(matchesActiveFilters)
                    .sort((a, b) => {
                      if (sortBy === "dueDate") {
                        return getDateSortTime(a.dueDate) - getDateSortTime(b.dueDate);
                      } else if (sortBy === "points") {
                        return b.pointsPossible - a.pointsPossible;
                      } else if (sortBy === "title") {
                        return a.title.localeCompare(b.title);
                      }
                      return 0;
                    });

                  if (items.length === 0 && (searchQuery || statusFilter !== "ALL")) {
                    return null;
                  }

                  return (
                    <div
                      key={category.id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {category.name}
                        </h3>
                        <button
                          type="button"
                          onClick={openWeightsModal}
                          className="rounded-md bg-[#00205B]/10 px-2.5 py-0.5 text-xs font-semibold text-[#00205B] hover:bg-[#00205B]/20 transition cursor-pointer"
                          title="Click to edit category weights"
                        >
                          Weight: {category.weight}%
                        </button>
                      </div>

                      {items.length > 0 ? (
                        <ul className="divide-y divide-slate-100">
                          {items.map((item) => {
                            const isSourceOpen = expandedSourceId === item.id;
                            return (
                              <li
                                key={item.id}
                                className="px-5 py-3.5 hover:bg-slate-50/60 transition"
                              >
                                <div className="flex items-center justify-between gap-4">
                                  <div className="flex items-start gap-3 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleStatus(item)}
                                      title={
                                        item.status === "Graded"
                                          ? "Graded"
                                          : "Toggle submitted status"
                                      }
                                      className="mt-0.5 text-slate-400 hover:text-[#00205B] transition cursor-pointer"
                                    >
                                      {item.status === "Pending" ? (
                                        <Circle className="h-4 w-4" />
                                      ) : (
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                      )}
                                    </button>
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-slate-900 truncate">
                                        {item.title}
                                      </p>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                        <span>
                                          Due {formatShortDate(item.dueDate)}
                                          {item.dueTime &&
                                            item.dueDate !== "TBA" &&
                                            ` • ${item.dueTime}`}
                                        </span>
                                        {item.source === "Syllabus AI" && (
                                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                            Syllabus AI
                                          </span>
                                        )}
                                        {(item.source === "Blackboard" ||
                                          item.source === "Google Classroom") && (
                                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                            {item.source}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    {item.sourceQuote && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedSourceId(
                                            isSourceOpen ? null : item.id
                                          )
                                        }
                                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                          isSourceOpen
                                            ? "bg-[#00205B] text-white"
                                            : "bg-blue-50 text-[#00205B] hover:bg-blue-100"
                                        }`}
                                        title="View syllabus source quote"
                                      >
                                        <Eye className="h-3 w-3" />
                                        Source
                                      </button>
                                    )}
                                    {item.pointsEarned !== null ? (
                                      <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                        {item.pointsEarned} / {item.pointsPossible}
                                      </span>
                                    ) : (
                                      <span
                                        className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                                          item.status === "Submitted"
                                            ? "bg-blue-50 text-blue-700"
                                            : "bg-slate-100 text-slate-600"
                                        }`}
                                      >
                                        {item.status === "Pending"
                                          ? "Yet to Submit"
                                          : item.status}{" "}
                                        • {item.pointsPossible} pts
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => deleteAssignment(course.code, item.id)}
                                      className="text-slate-300 hover:text-red-500 transition cursor-pointer"
                                      title="Delete assignment"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>

                                {isSourceOpen && item.sourceQuote && (
                                  <div className="mt-2.5 ml-7 rounded-lg bg-slate-900 text-slate-100 px-3.5 py-2.5 text-xs flex items-start justify-between gap-3">
                                    <p className="font-mono leading-relaxed">
                                      &ldquo;{item.sourceQuote}&rdquo;
                                    </p>
                                    <span className="shrink-0 rounded bg-slate-700 px-2 py-0.5 text-[10px] text-slate-300">
                                      {course.syllabusFileName || "Syllabus"} • p.
                                      {item.sourcePage || 1}
                                    </span>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="px-5 py-4 text-xs text-slate-400">
                          No assignments in this category yet.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  No assignments match this filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setSearchQuery("");
                  }}
                  className="text-xs font-semibold text-[#00205B] hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: GRADES & WHAT-IF */}
        {activeTab === "grades" && (
          <div className="space-y-6">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openWeightsModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#00205B] hover:bg-slate-50 transition cursor-pointer shadow-2xs"
              >
                <Percent className="h-3.5 w-3.5" />
                Edit Categories &amp; Weights
              </button>
            </div>
            <FinalExamSolver course={course} />
            <GradesTab course={course} />
          </div>
        )}

        {/* TAB 4: SYLLABUS AI */}
        {activeTab === "syllabus" && (
          <SyllabusTab
            course={course}
            onImportComplete={() => setActiveTab("grades")}
          />
        )}
      </div>

      {/* MODAL 1: EDIT COURSE */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Edit Course ({course.code})
              </h3>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCourseMetadata}
              className="flex-1 overflow-y-auto px-6 py-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Course Title
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Code
                  </label>
                  <input
                    type="text"
                    value={editCode}
                    disabled
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs uppercase font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Section
                  </label>
                  <input
                    type="text"
                    value={editSection}
                    onChange={(e) => setEditSection(e.target.value)}
                    placeholder="Sec 01"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Term
                  </label>
                  <input
                    type="text"
                    value={editTerm}
                    onChange={(e) => setEditTerm(e.target.value)}
                    placeholder="Fall 2026"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    step="0.5"
                    value={editCredits}
                    onChange={(e) => setEditCredits(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold focus:border-[#00205B] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Instructor
                  </label>
                  <input
                    type="text"
                    value={editInstructor}
                    onChange={(e) => setEditInstructor(e.target.value)}
                    placeholder="e.g., LCDR Stephen Webber"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Instructor Email
                  </label>
                  <input
                    type="email"
                    value={editInstructorEmail}
                    onChange={(e) => setEditInstructorEmail(e.target.value)}
                    placeholder="name@usna.edu"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Schedule
                  </label>
                  <input
                    type="text"
                    value={editSchedule}
                    onChange={(e) => setEditSchedule(e.target.value)}
                    placeholder="MWF 0955-1045"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Room
                  </label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    placeholder="Sampson 201"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Office Location
                  </label>
                  <input
                    type="text"
                    value={editOfficeLocation}
                    onChange={(e) => setEditOfficeLocation(e.target.value)}
                    placeholder="Sampson 310"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Office Hours (EI)
                  </label>
                  <input
                    type="text"
                    value={editOfficeHours}
                    onChange={(e) => setEditOfficeHours(e.target.value)}
                    placeholder="TR 1330-1500 or by appt"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Course Policies (Optional)
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Late Work Policy
                  </label>
                  <input
                    type="text"
                    value={editLatePolicy}
                    onChange={(e) => setEditLatePolicy(e.target.value)}
                    placeholder="e.g., -10% per day late"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Drop Policy
                    </label>
                    <input
                      type="text"
                      value={editDropPolicy}
                      onChange={(e) => setEditDropPolicy(e.target.value)}
                      placeholder="Lowest quiz dropped"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Attendance Policy
                    </label>
                    <input
                      type="text"
                      value={editAttendancePolicy}
                      onChange={(e) => setEditAttendancePolicy(e.target.value)}
                      placeholder="Mandatory per USNA"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setIsDeleteModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Course
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT CATEGORIES & WEIGHTS POST-CREATION */}
      {isWeightsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setIsWeightsModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit Categories &amp; Weights ({course.code})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, rename, or reweight grade categories anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsWeightsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveWeights}
              className="flex-1 overflow-y-auto px-6 py-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    Math.abs(draftWeightTotal - 100) < 0.5
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  Total Weight: {Math.round(draftWeightTotal * 10) / 10}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftCategories((prev) => [
                      ...prev,
                      {
                        id: `cat-${Date.now()}-${prev.length}`,
                        name: "New Category",
                        weight: 0,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[#00205B] hover:bg-slate-200 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Category
                </button>
              </div>

              <div className="space-y-2.5">
                {draftCategories.map((cat, idx) => {
                  const assignedCount = course.assignments.filter(
                    (a) => a.categoryId === cat.id
                  ).length;

                  return (
                    <div
                      key={cat.id}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2"
                    >
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          required
                          value={cat.name}
                          onChange={(e) =>
                            setDraftCategories((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, name: e.target.value } : c
                              )
                            )
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#00205B] focus:outline-none"
                        />
                        {assignedCount > 0 && (
                          <p className="text-[10px] text-slate-400 mt-0.5 pl-1">
                            {assignedCount} assignment
                            {assignedCount === 1 ? "" : "s"} linked
                          </p>
                        )}
                      </div>

                      <div className="relative w-24 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={cat.weight}
                          onChange={(e) =>
                            setDraftCategories((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? { ...c, weight: Number(e.target.value) }
                                  : c
                              )
                            )
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 pr-6 text-right text-xs font-bold text-slate-900 focus:border-[#00205B] focus:outline-none"
                        />
                        <span className="absolute right-2 top-1.5 text-xs text-slate-400">
                          %
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={draftCategories.length <= 1}
                        onClick={() =>
                          setDraftCategories((prev) =>
                            prev.filter((c) => c.id !== cat.id)
                          )
                        }
                        className="p-1 text-slate-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                        title={
                          draftCategories.length <= 1
                            ? "At least one category is required"
                            : "Delete category (assignments move to first category)"
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-400">
                Tip: Deleting a category automatically moves its assignments to your first remaining category so no grades are lost.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWeightsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                  Save Weights
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: MARK COURSE AS COMPLETED */}
      {isCompleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setIsCompleteModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Archive className="w-5 h-5 text-[#00205B]" />
                <h3 className="text-base font-semibold text-slate-900">
                  Complete &amp; Archive {course.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCompleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Moves <strong>{course.code}</strong> to your <strong>Past &amp; Completed Courses</strong> history on the dashboard with its final grade recorded. You can restore it anytime.
            </p>

            <form onSubmit={handleConfirmComplete} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Academic Term
                </label>
                <input
                  type="text"
                  required
                  value={completeTerm}
                  onChange={(e) => setCompleteTerm(e.target.value)}
                  placeholder="e.g., Fall 2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Final Letter Grade
                  </label>
                  <select
                    value={completeLetter}
                    onChange={(e) => setCompleteLetter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-[#00205B] focus:outline-none"
                  >
                    {gradeScale.map((g) => (
                      <option key={g.letter} value={g.letter}>
                        {g.letter} ({g.qpr.toFixed(1)} QPR)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Final % (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={110}
                    value={completePercent}
                    onChange={(e) => setCompletePercent(e.target.value)}
                    placeholder="e.g. 94.5"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCompleteModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                  Mark Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: PERMANENT DELETE CONFIRMATION POPUP */}
      {isDeleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setIsDeleteModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-red-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Permanently Delete {course.code}?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  This will permanently remove <strong>{course.name}</strong> along with all{" "}
                  <strong>{course.assignments.length}</strong> assignment
                  {course.assignments.length === 1 ? "" : "s"}, category weights, and private notes. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCourse}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Gradebook Screenshot / Text Scanner Modal */}
      <GradebookImportModal
        isOpen={isGradebookModalOpen}
        onClose={() => setIsGradebookModalOpen(false)}
        course={course}
      />
    </main>
  );
}