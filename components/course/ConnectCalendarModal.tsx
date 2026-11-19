"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBlueberry } from "@/lib/store";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Link2,
  Loader2,
  Upload,
  X,
} from "lucide-react";

interface ConnectCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ReviewEvent {
  rowKey: string;
  uid: string;
  title: string;
  dueDate: string;
  dueTime: string;
  description: string;
  courseCode: string;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ConnectCalendarModal({
  isOpen,
  onClose,
}: ConnectCalendarModalProps) {
  const { courses, importCalendarEvents } = useBlueberry();

  const [step, setStep] = useState<"input" | "review">("input");
  const [inputMode, setInputMode] = useState<"url" | "file">("url");
  const [sourceLabel, setSourceLabel] = useState<
    "Blackboard" | "Google Classroom"
  >("Blackboard");
  const [feedUrl, setFeedUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mergeResult, setMergeResult] = useState<string | null>(null);

  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [upcomingOnly, setUpcomingOnly] = useState(false);

  const selectAllRef = useRef<HTMLInputElement>(null);
  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const visibleEvents = useMemo(() => {
    if (!upcomingOnly) return events;
    return events.filter((e) => e.dueDate >= todayIso);
  }, [events, upcomingOnly, todayIso]);

  const allVisibleSelected =
    visibleEvents.length > 0 &&
    visibleEvents.every((e) => selectedKeys.has(e.rowKey));

  const someVisibleSelected =
    visibleEvents.some((e) => selectedKeys.has(e.rowKey)) &&
    !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const resetModal = () => {
    setStep("input");
    setError(null);
    setMergeResult(null);
    setEvents([]);
    setSelectedKeys(new Set());
    setUpcomingOnly(false);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  if (!isOpen) return null;

  const handleFetchEvents = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMergeResult(null);

    if (inputMode === "url" && !feedUrl.trim()) {
      setError("Paste a calendar feed URL first.");
      return;
    }
    if (inputMode === "file" && !file) {
      setError("Choose an .ics file to upload.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      if (inputMode === "url") {
        formData.append("feedUrl", feedUrl.trim());
      } else if (file) {
        formData.append("file", file);
      }
      formData.append(
        "knownCodes",
        JSON.stringify(courses.map((c) => c.code))
      );

      const res = await fetch("/api/import-ics", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch calendar events.");
      }

      const parsed: ReviewEvent[] = (data.events || []).map(
        (
          evt: {
            uid: string;
            title: string;
            dueDate: string;
            dueTime: string;
            description: string;
            matchedCourseCode: string;
          },
          idx: number
        ) => ({
          rowKey: `${evt.uid || "evt"}-${idx}`,
          uid: evt.uid,
          title: evt.title,
          dueDate: evt.dueDate,
          dueTime: evt.dueTime || "23:59",
          description: evt.description || "",
          courseCode: (evt.matchedCourseCode || "GENERAL").toUpperCase(),
        })
      );

      if (parsed.length === 0) {
        setError("No calendar events were found in that .ics feed.");
        return;
      }

      // Pre-select upcoming events by default
      const initialSelected = new Set(
        parsed.filter((evt) => evt.dueDate >= todayIso).map((evt) => evt.rowKey)
      );

      setEvents(parsed);
      setSelectedKeys(initialSelected);
      setStep("review");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch calendar events."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleRow = (rowKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleEvents.forEach((evt) => next.delete(evt.rowKey));
      } else {
        visibleEvents.forEach((evt) => next.add(evt.rowKey));
      }
      return next;
    });
  };

  const updateRowCourseCode = (rowKey: string, value: string) => {
    const cleaned = value.toUpperCase();
    setEvents((prev) =>
      prev.map((evt) =>
        evt.rowKey === rowKey ? { ...evt, courseCode: cleaned } : evt
      )
    );
  };

  const handleMerge = () => {
    const toImport = events
      .filter((evt) => selectedKeys.has(evt.rowKey))
      .map((evt) => ({
        courseCode: evt.courseCode.trim() || "GENERAL",
        title: evt.title,
        dueDate: evt.dueDate,
        dueTime: evt.dueTime,
        description: evt.description,
        source: sourceLabel,
      }));

    if (toImport.length === 0) return;

    const { added, updated } = importCalendarEvents(toImport);
    setMergeResult(
      `Merged ${added} new deadline${added === 1 ? "" : "s"}${
        updated > 0 ? ` and updated ${updated} existing` : ""
      }.`
    );

    setTimeout(() => {
      handleClose();
    }, 900);
  };

  const selectedCount = selectedKeys.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#00205B] text-[#C5A922] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Connect LMS Calendar Feed (.ics)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sync deadlines from Blackboard, Google Classroom, or Google Calendar — no IT admin required.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: INPUT */}
        {step === "input" && (
          <form onSubmit={handleFetchEvents} className="flex flex-col">
            <div className="p-6 space-y-5">
              {/* Tabs + Source Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode("url");
                      setError(null);
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      inputMode === "url"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Paste Calendar URL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode("file");
                      setError(null);
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      inputMode === "file"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Upload .ics File
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Label as:</span>
                  <select
                    value={sourceLabel}
                    onChange={(e) =>
                      setSourceLabel(
                        e.target.value as "Blackboard" | "Google Classroom"
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#00205B] focus:outline-none"
                  >
                    <option value="Blackboard">Blackboard</option>
                    <option value="Google Classroom">Google Classroom</option>
                  </select>
                </div>
              </div>

              {inputMode === "url" ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    External Calendar Feed URL
                  </label>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={feedUrl}
                      onChange={(e) => setFeedUrl(e.target.value)}
                      placeholder="https://usna.blackboard.com/webapps/calendar/calendarFeed/..."
                      className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    <strong>Blackboard:</strong> Calendar → Settings gear → Share Calendar → Copy link.{" "}
                    <strong>Google Classroom:</strong> Calendar → Settings → Secret address in iCal format.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Upload Exported Calendar File (.ics)
                  </label>
                  <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center hover:border-[#00205B] hover:bg-slate-50 transition cursor-pointer">
                    <Upload className="w-6 h-6 text-[#00205B] mb-2" />
                    <span className="text-xs font-semibold text-slate-800">
                      {file ? file.name : "Click to select a .ics calendar file"}
                    </span>
                    <span className="text-[11px] text-slate-400 mt-1">
                      Works offline even when Blackboard blocks direct server fetches
                    </span>
                    <input
                      type="file"
                      accept=".ics,text/calendar"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between gap-4">
              <p className="text-xs text-slate-400">
                Read-only sync • Existing syllabus weights stay intact
              </p>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50 transition cursor-pointer shadow-xs"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {loading ? "Fetching Events..." : "Fetch Calendar Events"}
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: REVIEW & SELECT */}
        {step === "review" && (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-bold text-slate-800">
                Found {events.length} event{events.length === 1 ? "" : "s"} •{" "}
                {selectedCount} selected to merge
              </p>

              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#00205B] cursor-pointer select-none">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="h-4 w-4 rounded border-slate-300 accent-[#00205B] cursor-pointer"
                  />
                  <span>
                    {allVisibleSelected
                      ? "Deselect all"
                      : `Select all (${visibleEvents.length})`}
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={upcomingOnly}
                    onChange={(e) => setUpcomingOnly(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#00205B] cursor-pointer"
                  />
                  <span>Show upcoming only</span>
                </label>
              </div>
            </div>

            {mergeResult && (
              <div className="mx-6 mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{mergeResult}</span>
              </div>
            )}

            {/* Existing Course Code Autocomplete Options */}
            <datalist id="blueberry-course-codes">
              {courses.map((c) => (
                <option key={c.id} value={c.code} />
              ))}
              <option value="GENERAL" />
            </datalist>

            {/* Scrollable Events List */}
            <div className="px-6 pb-4 flex-1 min-h-0">
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {visibleEvents.length > 0 ? (
                  visibleEvents.map((evt) => {
                    const checked = selectedKeys.has(evt.rowKey);
                    return (
                      <div
                        key={evt.rowKey}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition ${
                          checked ? "bg-blue-50/35" : "bg-white hover:bg-slate-50/70"
                        }`}
                      >
                        <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(evt.rowKey)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#00205B] shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {evt.title}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Due {evt.dueDate} at {evt.dueTime}
                            </p>
                          </div>
                        </label>

                        <input
                          type="text"
                          list="blueberry-course-codes"
                          value={evt.courseCode}
                          onChange={(e) =>
                            updateRowCourseCode(evt.rowKey, e.target.value)
                          }
                          aria-label={`Course code for ${evt.title}`}
                          className="w-28 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-center text-xs font-bold uppercase text-[#00205B] focus:border-[#00205B] focus:outline-none"
                        />
                      </div>
                    );
                  })
                ) : (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No upcoming events found. Uncheck{" "}
                    <strong>Show upcoming only</strong> to view past events.
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  setStep("input");
                  setMergeResult(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <button
                type="button"
                onClick={handleMerge}
                disabled={selectedCount === 0 || Boolean(mergeResult)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-40 transition cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A922]" />
                Merge {selectedCount} Deadline{selectedCount === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}