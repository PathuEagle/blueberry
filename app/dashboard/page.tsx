"use client";

import { useState } from "react";
import Link from "next/link";
import { useBlueberry } from "@/lib/store";
import { calculateCourseGrade } from "@/lib/types";
import { syncBrigadeClassroomData } from "@/lib/classroom-sync";
import {
  Clock,
  BookOpen,
  AlertCircle,
  Calendar,
  Plus,
  Sparkles,
  Loader2,
  CheckCircle2,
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

export default function Dashboard() {
  const { user, courses, username } = useBlueberry();
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isSyncingClassroom, setIsSyncingClassroom] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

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

  // Calculate Credit-Weighted Semester QPR
  let totalQualityPoints = 0;
  let totalCredits = 0;

  const coursesWithGrades = courses.map((course) => {
    const grade = calculateCourseGrade(course);
    if (grade.qprPoints !== null && course.credits > 0) {
      totalQualityPoints += grade.qprPoints * course.credits;
      totalCredits += course.credits;
    }
    return { ...course, grade };
  });

  const currentQPR =
    totalCredits > 0 ? (totalQualityPoints / totalCredits).toFixed(3) : "N/A";

  const upcomingAssignments = courses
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

        {/* Courses Grid & Deadlines */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          <section className="xl:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-800">
                Your Enrolled Courses
              </h2>
            </div>

            {coursesWithGrades.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {coursesWithGrades.map((course) => (
                  <Link
                    key={course.id}
                    href={`/dashboard/course/${encodeURIComponent(course.code)}`}
                    className="group flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md hover:border-slate-300 transition-all"
                  >
                    <div
                      className="h-28 p-5 relative overflow-hidden text-white"
                      style={{ backgroundColor: course.accentColor }}
                    >
                      <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:scale-110 group-hover:opacity-30 transition-all duration-500">
                        <BookOpen className="w-16 h-16" />
                      </div>
                      <div className="relative z-10 flex justify-between items-start">
                        <div>
                          <h3 className="text-xl font-bold tracking-tight mb-1 truncate pr-4">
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
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-semibold text-slate-800">
                  No courses added yet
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
      </div>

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