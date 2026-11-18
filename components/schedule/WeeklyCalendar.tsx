"use client";

import React, { useMemo, useState } from "react";
import { useBlueberry } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Eye,
  X,
  CheckCircle2,
  ShieldAlert,
  FileText,
  Calendar,
} from "lucide-react";

const START_HOUR = 7; // 0700
const END_HOUR = 20;  // 2000
const HOUR_HEIGHT = 56; // px per hour
const DAYS = [
  { label: "Mon", idx: 0 },
  { label: "Tue", idx: 1 },
  { label: "Wed", idx: 2 },
  { label: "Thu", idx: 3 },
  { label: "Fri", idx: 4 },
];

interface ClassBlock {
  id: string;
  course: Course;
  dayIdx: number; // 0=Mon ... 4=Fri
  startMinutes: number;
  endMinutes: number;
}

interface SelectedDeadline {
  course: Course;
  assignment: Assignment;
  categoryName: string;
  categoryWeight: number;
}

function getMonday(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseClockToMinutes(raw: string, fallbackMeridiem?: string): number | null {
  const cleaned = raw.trim().toUpperCase();

  // Standard HH:MM (AM/PM optional)
  const colonMatch = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (colonMatch) {
    let h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    const mer = colonMatch[3] || fallbackMeridiem;
    if (mer === "PM" && h < 12) h += 12;
    if (mer === "AM" && h === 12) h = 0;
    return h * 60 + m;
  }

  // USNA military 4-digit time e.g. 0755, 0955, 1330
  const milMatch = cleaned.match(/^(\d{2})(\d{2})$/);
  if (milMatch) {
    const h = Number(milMatch[1]);
    const m = Number(milMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
  }

  return null;
}

function parseScheduleDays(schedule: string): number[] {
  const upper = schedule.toUpperCase();
  const days = new Set<number>();

  if (/MWF/.test(upper)) {
    days.add(0);
    days.add(2);
    days.add(4);
  }
  if (/TTH|\bTR\b/.test(upper)) {
    days.add(1);
    days.add(3);
  }
  if (/\bMW\b/.test(upper)) {
    days.add(0);
    days.add(2);
  }
  if (/MON|\bM\b/.test(upper)) days.add(0);
  if (/TUE|\bTU\b|\bT\b/.test(upper)) days.add(1);
  if (/WED|\bW\b/.test(upper)) days.add(2);
  if (/THU|\bTH\b|\bR\b/.test(upper)) days.add(3);
  if (/FRI|\bF\b/.test(upper)) days.add(4);

  return Array.from(days);
}

function parseScheduleBlocks(course: Course): ClassBlock[] {
  if (!course.schedule || course.schedule === "TBA") return [];
  const days = parseScheduleDays(course.schedule);
  if (days.length === 0) return [];

  // Match time ranges like "0955-1045", "10:00 - 10:50 AM", "1:30 PM - 2:45 PM"
  const rangeMatch = course.schedule.match(
    /(\d{1,2}:\d{2}\s*(?:AM|PM)?|\b\d{4}\b)\s*[-–—to]+\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?|\b\d{4}\b)/i
  );
  if (!rangeMatch) return [];

  const endMeridiemMatch = rangeMatch[2].match(/(AM|PM)/i);
  const startMin = parseClockToMinutes(rangeMatch[1], endMeridiemMatch?.[1]?.toUpperCase());
  const endMin = parseClockToMinutes(rangeMatch[2]);

  if (startMin === null || endMin === null || endMin <= startMin) return [];

  return days.map((dayIdx) => ({
    id: `${course.id}-${dayIdx}`,
    course,
    dayIdx,
    startMinutes: startMin,
    endMinutes: endMin,
  }));
}

export default function WeeklyCalendar() {
  const { courses, updateAssignment } = useBlueberry();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState<SelectedDeadline | null>(null);

  const monday = useMemo(() => {
    const base = getMonday(new Date());
    base.setDate(base.getDate() + weekOffset * 7);
    return base;
  }, [weekOffset]);

  const weekDates = useMemo(
    () =>
      DAYS.map((d) => {
        const dt = new Date(monday);
        dt.setDate(monday.getDate() + d.idx);
        return {
          ...d,
          date: dt,
          iso: toIsoDate(dt),
          dayNum: dt.getDate(),
          isToday: toIsoDate(dt) === toIsoDate(new Date()),
        };
      }),
    [monday]
  );

  const classBlocks = useMemo(
    () => courses.flatMap((c) => parseScheduleBlocks(c)),
    [courses]
  );

  const deadlinesByIso = useMemo(() => {
    const map = new Map<string, SelectedDeadline[]>();
    const validIsos = new Set(weekDates.map((d) => d.iso));

    for (const course of courses) {
      const catMap = new Map(
        course.categories.map((c) => [c.id, { name: c.name, weight: c.weight }])
      );

      for (const asg of course.assignments) {
        if (!asg.dueDate || !validIsos.has(asg.dueDate)) continue;
        const cat = catMap.get(asg.categoryId) || { name: "Coursework", weight: 0 };
        const list = map.get(asg.dueDate) || [];
        list.push({
          course,
          assignment: asg,
          categoryName: cat.name,
          categoryWeight: cat.weight,
        });
        map.set(asg.dueDate, list);
      }
    }
    return map;
  }, [courses, weekDates]);

  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
  const weekRangeLabel = `${weekDates[0].date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} – ${weekDates[4].date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;

  const totalWeekDeadlines = Array.from(deadlinesByIso.values()).reduce(
    (sum, list) => sum + list.length,
    0
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#00205B]" />
            <h2 className="text-sm font-bold text-slate-900">Week of {weekRangeLabel}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {courses.length} classes • {totalWeekDeadlines} deadline
            {totalWeekDeadlines === 1 ? "" : "s"} this week • Click any deadline to view syllabus source
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button
            onClick={() => setWeekOffset((w) => w - 1)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            title="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setWeekOffset(0)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            This Week
          </button>
          <button
            onClick={() => setWeekOffset((w) => w + 1)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            title="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Day Headers + Pinned Deadlines Strip */}
      <div className="grid grid-cols-[56px_repeat(5,minmax(0,1fr))] border-b border-slate-200 bg-slate-50/50">
        <div className="p-2 text-[10px] font-bold uppercase text-slate-400 flex items-end justify-center">
          Due
        </div>
        {weekDates.map((d) => {
          const dayDeadlines = deadlinesByIso.get(d.iso) || [];
          return (
            <div
              key={d.iso}
              className={`p-2.5 border-l border-slate-200 space-y-1.5 ${
                d.isToday ? "bg-blue-50/50" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  {d.label}
                </span>
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                    d.isToday
                      ? "bg-[#00205B] text-white"
                      : "text-slate-700"
                  }`}
                >
                  {d.dayNum}
                </span>
              </div>

              {/* Pinned Deadlines */}
              <div className="space-y-1">
                {dayDeadlines.map((item) => {
                  const isDone = item.assignment.status !== "Pending";
                  return (
                    <button
                      key={item.assignment.id}
                      type="button"
                      onClick={() => setSelected(item)}
                      className={`w-full text-left rounded-lg px-2 py-1 text-[11px] transition border flex items-center justify-between gap-1 ${
                        isDone
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800 line-through opacity-75"
                          : "bg-white border-slate-200 hover:border-[#00205B] text-slate-800 shadow-2xs"
                      }`}
                    >
                      <span className="truncate font-semibold">
                        <span
                          className="inline-block w-1.5 h-1.5 rounded-full mr-1.5"
                          style={{ backgroundColor: item.course.accentColor || "#00205B" }}
                        />
                        {item.course.code} · {item.assignment.title}
                      </span>
                      {item.assignment.sourceQuote && (
                        <Eye className="w-3 h-3 shrink-0 text-[#00205B]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Hourly Class Schedule Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[680px] grid grid-cols-[56px_repeat(5,minmax(0,1fr))] relative">
          {/* Hour Labels Column */}
          <div>
            {hours.map((h) => (
              <div
                key={h}
                style={{ height: HOUR_HEIGHT }}
                className="pr-2 pt-1 text-right text-[10px] font-mono text-slate-400 border-b border-slate-100"
              >
                {String(h).padStart(2, "0")}00
              </div>
            ))}
          </div>

          {/* 5 Day Columns */}
          {weekDates.map((d) => {
            const blocks = classBlocks.filter((b) => b.dayIdx === d.idx);
            return (
              <div
                key={d.iso}
                className={`relative border-l border-slate-200 ${
                  d.isToday ? "bg-blue-50/20" : ""
                }`}
              >
                {hours.map((h) => (
                  <div
                    key={h}
                    style={{ height: HOUR_HEIGHT }}
                    className="border-b border-slate-100"
                  />
                ))}

                {/* Class Meeting Blocks */}
                {blocks.map((block) => {
                  const topPx =
                    ((block.startMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                  const heightPx = Math.max(
                    32,
                    ((block.endMinutes - block.startMinutes) / 60) * HOUR_HEIGHT
                  );
                  if (topPx < 0) return null;

                  return (
                    <div
                      key={block.id}
                      style={{
                        top: topPx,
                        height: heightPx,
                        borderLeftColor: block.course.accentColor || "#00205B",
                      }}
                      className="absolute left-1 right-1 rounded-lg bg-slate-900/5 border border-slate-200 border-l-4 px-2 py-1 overflow-hidden hover:bg-blue-50/70 transition"
                    >
                      <p className="text-[11px] font-bold text-slate-900 truncate">
                        {block.course.code}
                      </p>
                      <p className="text-[10px] text-slate-600 truncate">
                        {block.course.room || "TBA"}
                      </p>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* DormWay-Style "View Source" Inspector Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white"
                    style={{ backgroundColor: selected.course.accentColor || "#00205B" }}
                  >
                    {selected.course.code}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {selected.categoryName}
                    {selected.categoryWeight > 0 ? ` (${selected.categoryWeight}%)` : ""}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {selected.assignment.title}
                </h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#00205B]" />
                  Due {selected.assignment.dueDate}
                  {selected.assignment.dueTime ? ` at ${selected.assignment.dueTime}` : ""}
                </span>
                {selected.course.room && selected.course.room !== "TBA" && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#00205B]" />
                    {selected.course.room}
                  </span>
                )}
              </div>

              {/* Exact Syllabus Quote */}
              {selected.assignment.sourceQuote ? (
                <div className="rounded-xl bg-slate-900 text-slate-100 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#C5A922]">
                      <FileText className="w-3 h-3" />
                      Verified Syllabus Source
                    </span>
                    <span>
                      {selected.course.syllabusFileName || "Uploaded Syllabus"} • Page{" "}
                      {selected.assignment.sourcePage || 1}
                    </span>
                  </div>
                  <p className="font-mono text-xs leading-relaxed text-slate-100">
                    &ldquo;{selected.assignment.sourceQuote}&rdquo;
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
                  Source: <strong>{selected.assignment.source || "Manual"}</strong>
                  {selected.assignment.description && (
                    <p className="mt-1 text-slate-700">{selected.assignment.description}</p>
                  )}
                </div>
              )}

              {/* Course Late / Drop Policies (if extracted from syllabus) */}
              {(selected.course.policies?.latePolicy ||
                selected.course.policies?.dropPolicy) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-amber-800">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Course Policies
                  </p>
                  {selected.course.policies.latePolicy && (
                    <p>
                      <strong>Late work:</strong> {selected.course.policies.latePolicy}
                    </p>
                  )}
                  {selected.course.policies.dropPolicy && (
                    <p>
                      <strong>Dropped grades:</strong> {selected.course.policies.dropPolicy}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Status: <strong>{selected.assignment.status}</strong>
              </span>
              <button
                onClick={() => {
                  const nextStatus =
                    selected.assignment.status === "Pending" ? "Submitted" : "Pending";
                  updateAssignment(selected.course.code, selected.assignment.id, {
                    status: nextStatus,
                  });
                  setSelected({
                    ...selected,
                    assignment: { ...selected.assignment, status: nextStatus },
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00205B] px-4 py-2 text-xs font-bold text-white hover:bg-[#001845]"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A922]" />
                {selected.assignment.status === "Pending"
                  ? "Mark Submitted"
                  : "Mark Pending"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}