"use client";

import React, { useState, useRef } from "react";
import { useBlueberry } from "@/lib/store";
import {
  Calendar,
  Link2,
  Upload,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

interface PreviewEvent {
  uid: string;
  selected: boolean;
  title: string;
  dueDate: string;
  dueTime: string;
  description: string;
  courseCode: string;
}

interface ConnectCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ConnectCalendarModal({
  isOpen,
  onClose,
}: ConnectCalendarModalProps) {
  const { courses, importCalendarEvents } = useBlueberry();

  const [mode, setMode] = useState<"url" | "file">("url");
  const [source, setSource] = useState<"Blackboard" | "Google Classroom">("Blackboard");
  const [feedUrl, setFeedUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<PreviewEvent[] | null>(null);
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setError(null);
    setEvents(null);
    setFeedUrl("");
    setFile(null);
    onClose();
  };

  const handleFetchFeed = async () => {
    setError(null);
    setLoading(true);
    try {
      const formData = new FormData();
      if (mode === "url") {
        formData.append("feedUrl", feedUrl);
      } else if (file) {
        formData.append("file", file);
      }
      formData.append("knownCodes", JSON.stringify(courses.map((c) => c.code)));

      const res = await fetch("/api/import-ics", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to read calendar feed.");

      const todayIso = new Date().toISOString().slice(0, 10);
      const fallbackCourse = courses[0]?.code || "GENERAL";

      const mapped: PreviewEvent[] = (data.events || []).map(
        (e: {
          uid: string;
          title: string;
          dueDate: string;
          dueTime: string;
          description: string;
          matchedCourseCode: string;
        }) => ({
          uid: e.uid,
          selected: e.dueDate >= todayIso,
          title: e.title,
          dueDate: e.dueDate,
          dueTime: e.dueTime || "23:59",
          description: e.description || "",
          courseCode: e.matchedCourseCode || fallbackCourse,
        })
      );

      if (mapped.length === 0) {
        throw new Error("No calendar events were found in that feed.");
      }

      setEvents(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse calendar feed.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    if (!events) return;
    const toImport = events
      .filter((e) => e.selected)
      .map((e) => ({
        courseCode: e.courseCode,
        title: e.title,
        dueDate: e.dueDate,
        dueTime: e.dueTime,
        description: e.description,
        source,
      }));

    importCalendarEvents(toImport);
    handleClose();
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const visibleEvents = events
    ? upcomingOnly
      ? events.filter((e) => e.dueDate >= todayIso)
      : events
    : [];
  const selectedCount = events ? events.filter((e) => e.selected).length : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Connect LMS Calendar Feed (.ics)
              </h2>
              <p className="text-xs text-slate-500">
                Sync deadlines from Blackboard, Google Classroom, or Google Calendar — no IT admin required.
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!events ? (
            <>
              {/* Source & Mode */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    onClick={() => setMode("url")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      mode === "url" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                    }`}
                  >
                    Paste Calendar URL
                  </button>
                  <button
                    onClick={() => setMode("file")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      mode === "file" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                    }`}
                  >
                    Upload .ics File
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Label as:</span>
                  <select
                    value={source}
                    onChange={(e) =>
                      setSource(e.target.value as "Blackboard" | "Google Classroom")
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    <option value="Blackboard">Blackboard</option>
                    <option value="Google Classroom">Google Classroom</option>
                  </select>
                </div>
              </div>

              {mode === "url" ? (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700">
                    External Calendar Feed URL
                  </label>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="url"
                      value={feedUrl}
                      onChange={(e) => setFeedUrl(e.target.value)}
                      placeholder="https://usna.blackboard.com/webapps/calendar/calendarFeed/.../learn.ics"
                      className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-[#00205B] focus:ring-2 focus:ring-[#00205B]/15 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    <strong>Blackboard:</strong> Calendar → Settings gear → Share Calendar → Copy link.{" "}
                    <strong>Google Classroom:</strong> Calendar → Settings → Secret address in iCal format.
                  </p>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#00205B] p-8 text-center transition"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".ics,.ical,text/calendar"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  <Upload className="w-7 h-7 text-[#00205B] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-800">
                    {file ? file.name : "Click to choose an exported .ics calendar file"}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Works offline even if your LMS blocks direct feed URLs.
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  Found {events.length} events • {selectedCount} selected to merge
                </p>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upcomingOnly}
                    onChange={(e) => setUpcomingOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Show upcoming only
                </label>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {visibleEvents.map((ev) => (
                  <div
                    key={ev.uid}
                    className="px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={ev.selected}
                      onChange={(e) =>
                        setEvents((prev) =>
                          prev
                            ? prev.map((item) =>
                                item.uid === ev.uid
                                  ? { ...item, selected: e.target.checked }
                                  : item
                              )
                            : prev
                        )
                      }
                      className="rounded border-slate-300"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Due {ev.dueDate} at {ev.dueTime}
                      </p>
                    </div>
                    <input
                      value={ev.courseCode}
                      onChange={(e) =>
                        setEvents((prev) =>
                          prev
                            ? prev.map((item) =>
                                item.uid === ev.uid
                                  ? { ...item, courseCode: e.target.value.toUpperCase() }
                                  : item
                              )
                            : prev
                        )
                      }
                      placeholder="COURSE"
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-center text-[#00205B]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          {events ? (
            <>
              <button
                onClick={() => setEvents(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                ← Back
              </button>
              <button
                onClick={handleConfirm}
                disabled={selectedCount === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                Merge {selectedCount} Deadlines
              </button>
            </>
          ) : (
            <>
              <span className="text-[11px] text-slate-400">
                Read-only sync • Existing syllabus weights stay intact
              </span>
              <button
                onClick={handleFetchFeed}
                disabled={loading || (mode === "url" ? !feedUrl.trim() : !file)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reading Feed...
                  </>
                ) : (
                  "Fetch Calendar Events"
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}