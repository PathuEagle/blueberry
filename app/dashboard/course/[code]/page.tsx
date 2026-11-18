"use client";

import { useState } from "react";
import Link from "next/link";
import AssignmentsToolbar from "@/components/course/AssignmentsToolbar";
import { useParams } from "next/navigation";
import { useBlueberry } from "@/lib/store";
import { Assignment, calculateCourseGrade } from "@/lib/types";
import GradesTab from "@/components/course/GradesTab";
import SyllabusTab from "@/components/course/SyllabusTab";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit2,
  FileText,
  GraduationCap,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";

type TabId = "stream" | "classwork" | "grades" | "syllabus";

export default function CourseWorkspacePage() {
  const params = useParams();
  const code = decodeURIComponent(String(params.code || "")).toUpperCase();
  const {
    courses,
    addAssignment,
    updateAssignment,
    deleteAssignment,
    addAnnouncement,
    updateCourseMetadata,
  } = useBlueberry();

  const course = courses.find((c) => c.code.toUpperCase() === code);

  const [activeTab, setActiveTab] = useState<TabId>("stream");
  const [announcementText, setAnnouncementText] = useState("");

  // Filtering & Sorting State for Classwork
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("dueDate");

  // Edit Course Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState(course?.name || "");
  const [editCode, setEditCode] = useState(course?.code || "");
  const [editCredits, setEditCredits] = useState(course?.credits || 3);
  const [editInstructor, setEditInstructor] = useState(course?.instructor || "");
  const [editSchedule, setEditSchedule] = useState(course?.schedule || "");
  const [editRoom, setEditRoom] = useState(course?.room || "");
  const [editSection, setEditSection] = useState(course?.section || "");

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
          Select one of your active courses from the dashboard.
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
  const pendingAssignments = course.assignments
    .filter((a) => a.status === "Pending")
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

  const handlePostAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim()) return;
    addAnnouncement(course.code, announcementText.trim());
    setAnnouncementText("");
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
    updateCourseMetadata(course.code, {
      name: editName,
      credits: Number(editCredits) || 3,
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
                  href={`/dashboard/course/${c.code}`}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    c.code === course.code
                      ? "bg-[#00205B] text-white"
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
        {/* Course Banner */}
        <section
          className="relative overflow-hidden rounded-2xl p-6 sm:p-8 text-white shadow-sm"
          style={{ backgroundColor: course.accentColor }}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(197,169,34,0.22),transparent_55%)]" />
          <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold tracking-wider backdrop-blur-xs">
                  {course.code}
                </span>
                <span className="text-xs font-medium text-white/80">
                  {course.section} • {course.credits} Credits
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditName(course.name);
                    setEditCode(course.code);
                    setEditCredits(course.credits);
                    setEditInstructor(course.instructor);
                    setEditSchedule(course.schedule);
                    setEditRoom(course.room);
                    setEditSection(course.section);
                    setIsEditModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/25 transition cursor-pointer backdrop-blur-xs"
                >
                  <Edit2 className="h-3 w-3" />
                  Edit Course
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

            {/* Live Grade Pill */}
            <button
              type="button"
              onClick={() => setActiveTab("grades")}
              className="rounded-xl bg-white/12 px-4 py-3 text-left backdrop-blur-xs ring-1 ring-white/20 hover:bg-white/20 transition cursor-pointer"
            >
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/75">
                Current Average
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold">
                  {grade.percentage !== null ? `${grade.percentage}%` : "N/A"}
                </span>
                {grade.letter && (
                  <span className="rounded bg-[#C5A922] px-1.5 py-0.5 text-xs font-bold text-[#00205B]">
                    {grade.letter}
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
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-slate-900">Upcoming</h2>
                {pendingAssignments.length > 0 ? (
                  <ul className="mt-3.5 space-y-3">
                    {pendingAssignments.slice(0, 4).map((a) => (
                      <li key={a.id} className="text-sm">
                        <p className="font-medium text-slate-800">{a.title}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3 w-3" />
                          Due{" "}
                          {new Date(a.dueDate + "T00:00:00").toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric" }
                          )}
                          {a.dueTime && ` at ${a.dueTime}`}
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

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-slate-900">
                  Course Overview
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {course.syllabusSummary}
                </p>
              </div>
            </aside>

            {/* Right Main Feed */}
            <div className="lg:col-span-8 space-y-4">
              {/* Post Note / Announcement */}
              <form
                onSubmit={handlePostAnnouncement}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <textarea
                  rows={2}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder={`Post a study note or reminder for ${course.code}...`}
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:bg-white focus:outline-none transition"
                />
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="submit"
                    disabled={!announcementText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#001845] disabled:opacity-40 transition cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Post
                  </button>
                </div>
              </form>

              {/* Announcements Feed */}
              {course.announcements.length > 0 ? (
                course.announcements.map((ann) => (
                  <article
                    key={ann.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#00205B]/10 text-xs font-bold text-[#00205B]">
                        {ann.author
                          .split(" ")
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {ann.author}
                        </p>
                        <p className="text-xs text-slate-500">{ann.date}</p>
                      </div>
                    </div>
                    <p className="mt-3.5 text-sm leading-relaxed text-slate-700">
                      {ann.content}
                    </p>
                  </article>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    No announcements yet
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Course updates and study notes will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CLASSWORK */}
        {activeTab === "classwork" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Classwork by Weighted Category
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {course.assignments.length} total assignments across{" "}
                  {course.categories.length} categories
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#001845] transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Assignment
              </button>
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
            <div className="space-y-6">
              {course.categories.map((category) => {
                let items = course.assignments.filter(
                  (a) => a.categoryId === category.id
                );

                if (searchQuery.trim()) {
                  items = items.filter((a) =>
                    a.title.toLowerCase().includes(searchQuery.toLowerCase())
                  );
                }

                if (statusFilter !== "ALL") {
                  items = items.filter((a) => a.status === statusFilter);
                }

                items.sort((a, b) => {
                  if (sortBy === "dueDate") {
                    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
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
                      <span className="rounded-md bg-[#00205B]/10 px-2 py-0.5 text-xs font-semibold text-[#00205B]">
                        Weight: {category.weight}%
                      </span>
                    </div>

                    {items.length > 0 ? (
                      <ul className="divide-y divide-slate-100">
                        {items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/60 transition"
                          >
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
                                    Due{" "}
                                    {new Date(
                                      item.dueDate + "T00:00:00"
                                    ).toLocaleDateString("en-US", {
                                      month: "short",
                                      day: "numeric",
                                    })}
                                    {item.dueTime && ` • ${item.dueTime}`}
                                  </span>
                                  {item.source === "Syllabus AI" && (
                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                      Syllabus AI
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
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
                                  {item.status} • {item.pointsPossible} pts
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
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="px-5 py-4 text-xs text-slate-400">
                        No assignments match your filter.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: GRADES & WHAT-IF */}
        {activeTab === "grades" && <GradesTab course={course} />}

        {/* TAB 4: SYLLABUS AI */}
        {activeTab === "syllabus" && (
          <SyllabusTab
            course={course}
            onImportComplete={() => setActiveTab("grades")}
          />
        )}
      </div>

      {/* Edit Course Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Edit Course ({course.code})
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCourseMetadata} className="space-y-4">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Course Code
                  </label>
                  <input
                    type="text"
                    value={editCode}
                    disabled
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Credits (for QPR)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={editCredits}
                    onChange={(e) => setEditCredits(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold focus:border-[#00205B] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Instructor
                </label>
                <input
                  type="text"
                  value={editInstructor}
                  onChange={(e) => setEditInstructor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                />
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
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
            </form>
          </div>
        </div>
      )}
    </main>
  );
}