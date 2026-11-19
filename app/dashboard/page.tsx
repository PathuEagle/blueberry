"use client";

import { useState } from "react";
import Link from "next/link";
import { useBlueberry } from "@/lib/store";
import {
  Course,
  DEFAULT_GRADE_SCALE,
  calculateCourseGrade,
} from "@/lib/types";
import { syncBrigadeClassroomData } from "@/lib/classroom-sync";
import {
  Clock,
  BookOpen,
  AlertCircle,
  AlertTriangle,
  Archive,
  Calendar,
  Plus,
  Sparkles,
  Loader2,
  CheckCircle2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import ImportCourseModal from "@/components/course/ImportCourseModal";
import ConnectCalendarModal from "@/components/course/ConnectCalendarModal";
import SemesterQprSimulator from "@/components/dashboard/SemesterQprSimulator";
import WeeklyCalendar from "@/components/schedule/WeeklyCalendar";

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

function getResolvedCompletedGrade(course: Course) {
  const computed = calculateCourseGrade(course);
  const scale =
    course.gradeScale && course.gradeScale.length > 0
      ? course.gradeScale
      : DEFAULT_GRADE_SCALE;

  const letter = course.finalLetter || computed.letter;
  const percentage =
    course.finalPercent !== undefined && course.finalPercent !== null
      ? course.finalPercent
      : computed.percentage;

  const scaleEntry = letter
    ? scale.find((s) => s.letter.toUpperCase() === letter.toUpperCase())
    : null;
  const qprPoints =
    scaleEntry !== undefined && scaleEntry !== null
      ? scaleEntry.qpr
      : computed.qprPoints;

  return { letter, percentage, qprPoints };
}

export default function Dashboard() {
  const { user, courses, username, addNewCourse, setCourseStatus, deleteCourse } =
    useBlueberry();

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isSyncingClassroom, setIsSyncingClassroom] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Add Past Course modal state
  const [isAddPastOpen, setIsAddPastOpen] = useState(false);
  const [pastCode, setPastCode] = useState("");
  const [pastName, setPastName] = useState("");
  const [pastTerm, setPastTerm] = useState("Spring 2026");
  const [pastCredits, setPastCredits] = useState("3");
  const [pastLetter, setPastLetter] = useState("A");
  const [pastPercent, setPastPercent] = useState("");

  // Delete confirmation modal target
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);

  const handleSyncGoogleClassroom = async () => {
    if (!user) return;
    setIsSyncingClassroom(true);
    setSyncNotice(null);

    try {
      const result = await syncBrigadeClassroomData(user.alpha);
      if (result.success) {
        setSyncNotice(
          `Synced ${result.coursesAdded} courses and ${result.assignmentsSynced} deliverables from Google Classroom & Blackboard!`
        );
        window.location.reload();
      } else {
        setSyncNotice("Sync failed. Please try again.");
      }
    } catch {
      setSyncNotice("Error connecting to USNA course servers.");
    } finally {
      setIsSyncingClassroom(false);
    }
  };

  const handleAddPastCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastCode.trim() || !pastName.trim()) return;
    const pct =
      pastPercent.trim() !== "" && !Number.isNaN(Number(pastPercent))
        ? Number(pastPercent)
        : null;

    addNewCourse({
      code: pastCode.trim().toUpperCase(),
      name: pastName.trim(),
      section: "Completed",
      instructor: "Faculty",
      schedule: "Completed",
      room: "USNA",
      credits: Number(pastCredits) > 0 ? Number(pastCredits) : 3,
      accentColor: "#00205B",
      status: "completed",
      term: pastTerm.trim() || "Past Term",
      finalLetter: pastLetter,
      finalPercent: pct,
      gradeScale: DEFAULT_GRADE_SCALE,
      categories: [{ id: `cat-past-${Date.now()}`, name: "Coursework", weight: 100 }],
      assignments: [],
      announcements: [],
    });

    setPastCode("");
    setPastName("");
    setPastPercent("");
    setIsAddPastOpen(false);
  };

  const activeCourses = courses.filter((c) => c.status !== "completed");
  const completedCourses = courses.filter((c) => c.status === "completed");

  // Active Term Credit-Weighted QPR
  let totalQualityPoints = 0;
  let totalCredits = 0;

  const activeCoursesWithGrades = activeCourses.map((course) => {
    const grade = calculateCourseGrade(course);
    if (grade.qprPoints !== null && course.credits > 0) {
      totalQualityPoints += grade.qprPoints * course.credits;
      totalCredits += course.credits;
    }
    return { ...course, grade };
  });

  const currentQPR =
    totalCredits > 0 ? (totalQualityPoints / totalCredits).toFixed(3) : "N/A";

  // Completed / Past Courses QPR Summary
  let completedQP = 0;
  let completedCredits = 0;
  const completedWithGrades = completedCourses.map((course) => {
    const resolved = getResolvedCompletedGrade(course);
    if (resolved.qprPoints !== null && course.credits > 0) {
      completedQP += resolved.qprPoints * course.credits;
      completedCredits += course.credits;
    }
    return { ...course, resolved };
  });
  const completedQPR =
    completedCredits > 0 ? (completedQP / completedCredits).toFixed(3) : "N/A";

  const upcomingAssignments = activeCourses
    .flatMap((c) =>
      c.assignments
        .filter((a) => a.status === "Pending" && a.dueDate && a.dueDate !== "TBA")
        .map((a) => ({ ...a, courseCode: c.code, courseColor: c.accentColor }))
    )
    .sort((a, b) => getDateSortTime(a.dueDate) - getDateSortTime(b.dueDate))
    .slice(0, 5);

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50/50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header & QPR Overview */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back, {username}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Fall 2026 Academic Term • USNA (
              {user?.alpha ? `Alpha: ${user.alpha}` : "Brigade Portal"})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setIsCalendarModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-3 bg-white text-[#00205B] border border-slate-200 text-xs font-semibold rounded-xl hover:bg-slate-50 transition shadow-sm cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-[#00205B]" />
              Connect LMS (.ics)
            </button>
            <button
              type="button"
              onClick={handleSyncGoogleClassroom}
              disabled={isSyncingClassroom}
              className="inline-flex items-center gap-2 px-4 py-3 bg-white text-[#00205B] border border-slate-200 text-xs font-semibold rounded-xl hover:bg-slate-50 transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSyncingClassroom ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Syncing Classroom...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#C5A922]" />
                  Sync Google Classroom
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-3 bg-[#00205B] text-white text-xs font-semibold rounded-xl hover:bg-[#001845] transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Import Course via Syllabus
            </button>
            <div className="bg-white px-5 py-2.5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div>
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  Credit-Weighted QPR
                </p>
                <p className="text-xl font-bold text-[#00205B]">{currentQPR}</p>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div>
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  Credits
                </p>
                <p className="text-xl font-bold text-slate-700">{totalCredits}</p>
              </div>
            </div>
          </div>
        </header>

        {syncNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncNotice}</span>
          </div>
        )}

        {/* Active Courses Grid & Deadlines */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          <section className="xl:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-800">
                Your Enrolled Courses
              </h2>
            </div>

            {activeCoursesWithGrades.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {activeCoursesWithGrades.map((course) => (
                  <div
                    key={course.id}
                    className="group relative flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md hover:border-slate-300 transition-all"
                  >
                    <Link
                      href={`/dashboard/course/${encodeURIComponent(course.code)}`}
                      className="flex-1 flex flex-col"
                    >
                      <div
                        className="h-28 p-5 relative overflow-hidden text-white"
                        style={{ backgroundColor: course.accentColor }}
                      >
                        <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:scale-110 group-hover:opacity-30 transition-all duration-500">
                          <BookOpen className="w-16 h-16" />
                        </div>
                        <div className="relative z-10 flex justify-between items-start pr-8">
                          <div className="min-w-0">
                            <h3 className="text-xl font-bold tracking-tight mb-1 truncate">
                              {course.name}
                            </h3>
                            <p className="text-sm font-medium text-white/90">
                              {course.section} • {course.credits} Credits
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between bg-white">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {course.code}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {course.instructor}
                            </p>
                            {course.syncSource && (
                              <span className="inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                Source: {course.syncSource}
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            {course.grade.percentage !== null ? (
                              <>
                                <p className="text-lg font-bold text-slate-900">
                                  {course.grade.percentage}%
                                </p>
                                <p
                                  className={`text-xs font-bold px-1.5 py-0.5 rounded inline-block mt-1 ${
                                    course.grade.letter?.startsWith("A")
                                      ? "bg-green-100 text-green-800"
                                      : course.grade.letter?.startsWith("B")
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  Grade: {course.grade.letter}
                                </p>
                              </>
                            ) : (
                              <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-1 rounded">
                                No Grades
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {course.schedule}
                          </span>
                          <span className="font-medium text-slate-600">
                            {course.room}
                          </span>
                        </div>
                      </div>
                    </Link>

                    {/* Subtle Permanent Delete Button on Card */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setCourseToDelete(course);
                      }}
                      className="absolute top-3 right-3 z-20 p-1.5 rounded-lg bg-black/20 text-white/80 hover:bg-red-600 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      title={`Delete ${course.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-semibold text-slate-800">
                  No active courses yet
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Click{" "}
                  <strong className="text-slate-700">
                    Import Course via Syllabus
                  </strong>{" "}
                  or{" "}
                  <strong className="text-slate-700">Connect LMS (.ics)</strong>{" "}
                  above to populate your classes and deadlines.
                </p>
              </div>
            )}
          </section>

          {/* Right Column: Deadlines */}
          <aside>
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sticky top-20">
              <div className="flex items-center gap-2 mb-6">
                <AlertCircle className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg font-semibold text-slate-800">
                  Upcoming Deadlines
                </h2>
              </div>

              {upcomingAssignments.length > 0 ? (
                <div className="space-y-5">
                  {upcomingAssignments.map((assignment) => (
                    <div key={assignment.id} className="group flex gap-3">
                      <div className="mt-1 flex-shrink-0">
                        <div
                          className="w-3 h-3 rounded-full shadow-sm"
                          style={{ backgroundColor: assignment.courseColor }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-[#00205B] transition-colors">
                          {assignment.title}
                        </p>
                        <div className="flex items-center justify-between mt-1">
                          <p className="text-xs font-medium text-slate-500">
                            {assignment.courseCode}
                          </p>
                          <div className="flex items-center gap-1 text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded">
                            <Calendar className="w-3 h-3" />
                            {formatShortDate(assignment.dueDate)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-slate-500">
                    You&apos;re all caught up!
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Semester QPR What-If Simulator */}
        <SemesterQprSimulator />

        {/* Weekly Schedule Grid + Pinned Deadlines + View Source Drawer */}
        <section>
          <WeeklyCalendar />
        </section>

        {/* Past & Completed Courses Archive */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center">
                <Archive className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Past &amp; Completed Courses ({completedWithGrades.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Archive finished courses from any course page, or log prior semesters here.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {completedCredits > 0 && (
                <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs">
                  <span className="text-slate-500">Completed QPR: </span>
                  <strong className="text-[#00205B]">{completedQPR}</strong>
                  <span className="text-slate-400"> ({completedCredits} cr)</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsAddPastOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00205B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#001845] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Past Course
              </button>
            </div>
          </div>

          {completedWithGrades.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {completedWithGrades.map((course) => (
                <div
                  key={course.id}
                  className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                >
                  <Link
                    href={`/dashboard/course/${encodeURIComponent(course.code)}`}
                    className="flex-1 min-w-[200px] group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-[#00205B]">
                        {course.code}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 group-hover:text-[#00205B] transition">
                        {course.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {course.term || "Past Term"} • {course.credits} Credits
                      {course.instructor && course.instructor !== "Faculty"
                        ? ` • ${course.instructor}`
                        : ""}
                    </p>
                  </Link>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      {course.resolved.letter ? (
                        <div className="flex items-center gap-2">
                          {course.resolved.percentage !== null && (
                            <span className="text-xs font-semibold text-slate-600">
                              {course.resolved.percentage}%
                            </span>
                          )}
                          <span
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                              course.resolved.letter.startsWith("A")
                                ? "bg-emerald-100 text-emerald-800"
                                : course.resolved.letter.startsWith("B")
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {course.resolved.letter}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No grade</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCourseStatus(course.code, "active")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                      title="Move back to active courses"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore
                    </button>

                    <button
                      type="button"
                      onClick={() => setCourseToDelete(course)}
                      className="p-1.5 text-slate-300 hover:text-red-500 transition cursor-pointer"
                      title={`Permanently delete ${course.code}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              No completed courses archived yet. Open any course and click{" "}
              <strong>Complete</strong> at the end of a term, or click{" "}
              <strong>Add Past Course</strong> to record prior grades.
            </div>
          )}
        </section>
      </div>

      {/* Add Past Course Modal */}
      {isAddPastOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setIsAddPastOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Add Completed / Past Course
              </h3>
              <button
                type="button"
                onClick={() => setIsAddPastOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddPastCourse} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Code
                  </label>
                  <input
                    type="text"
                    required
                    value={pastCode}
                    onChange={(e) => setPastCode(e.target.value)}
                    placeholder="SM121"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase font-bold focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Course Title
                  </label>
                  <input
                    type="text"
                    required
                    value={pastName}
                    onChange={(e) => setPastName(e.target.value)}
                    placeholder="Calculus I"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Term
                  </label>
                  <input
                    type="text"
                    required
                    value={pastTerm}
                    onChange={(e) => setPastTerm(e.target.value)}
                    placeholder="Spring 2026"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    step="0.5"
                    value={pastCredits}
                    onChange={(e) => setPastCredits(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Final Letter Grade
                  </label>
                  <select
                    value={pastLetter}
                    onChange={(e) => setPastLetter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-[#00205B] focus:outline-none"
                  >
                    {DEFAULT_GRADE_SCALE.map((g) => (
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
                    value={pastPercent}
                    onChange={(e) => setPastPercent(e.target.value)}
                    placeholder="94.0"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddPastOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                  Save to Past Courses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Course Confirmation Popup */}
      {courseToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setCourseToDelete(null)}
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
                  Permanently Delete {courseToDelete.code}?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  This will permanently remove{" "}
                  <strong>{courseToDelete.name}</strong> and all{" "}
                  <strong>{courseToDelete.assignments.length}</strong> saved
                  assignment{courseToDelete.assignments.length === 1 ? "" : "s"}.
                  This cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCourseToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCourse(courseToDelete.id);
                  setCourseToDelete(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ImportCourseModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />
      <ConnectCalendarModal
        isOpen={isCalendarModalOpen}
        onClose={() => setIsCalendarModalOpen(false)}
      />
    </main>
  );
}