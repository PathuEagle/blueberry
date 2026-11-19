"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBlueberry, normalizeAssignmentTitle } from "@/lib/store";
import { calculateCourseGrade } from "@/lib/types";
import {
  X,
  Send,
  Loader2,
  CheckCircle2,
  FileText,
  RotateCcw,
  AlertTriangle,
  Wand2,
} from "lucide-react";

interface Citation {
  courseCode: string;
  label: string;
  quote?: string;
}

interface ProposedAction {
  type:
    | "add_assignment"
    | "update_assignment_status"
    | "update_assignment_date"
    | "update_assignment_grade";
  summary: string;
  courseCode: string;
  assignmentId?: string;
  title: string;
  categoryName?: string;
  dueDate?: string;
  dueTime?: string;
  pointsEarned?: number;
  pointsPossible?: number;
  status?: "Pending" | "Submitted" | "Graded";
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  proposedAction?: ProposedAction | null;
  actionState?: "pending" | "applied" | "dismissed" | "error";
  actionError?: string;
}

const STARTER_PROMPTS = [
  "What do I have due in the next 7 days?",
  "Summarize the late & drop policies across my classes",
  "Which upcoming assignment has the biggest impact on my grades?",
  "List all my instructors, office locations, and EI hours",
];

function getLocalTodayInfo() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const dayOfWeek = now.toLocaleDateString("en-US", { weekday: "long" });
  return { todayIso: `${y}-${m}-${d}`, dayOfWeek };
}

function BlueberryIcon({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Calyx / crown */}
      <path
        d="M9.1 6.6L8 3.2L10.6 4.8L12 2.5L13.4 4.8L16 3.2L14.9 6.6Z"
        fill="currentColor"
      />
      {/* Berry body */}
      <path
        d="M12 5.8C7.4 5.8 4.2 9.1 4.2 13.5C4.2 18 7.5 21.2 12 21.2C16.5 21.2 19.8 18 19.8 13.5C19.8 9.1 16.6 5.8 12 5.8Z"
        fill="currentColor"
      />
      {/* Crown divider & subtle highlight */}
      <path
        d="M9.3 6.5Q12 7.8 14.7 6.5"
        stroke="#00205B"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M7.4 13.2Q7.5 10.2 9.8 8.8"
        stroke="#00205B"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function AskBlueberryDrawer() {
  const { user, courses, addAssignment, updateAssignment } = useBlueberry();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Ctrl+K / Cmd+K to toggle, Esc to close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Precompute grades & pack lean grounded context for Gemini
  const coursesContext = useMemo(() => {
    return courses.map((course) => {
      const grade = calculateCourseGrade(course);
      const catById = new Map(course.categories.map((c) => [c.id, c]));

      return {
        code: course.code,
        name: course.name,
        credits: course.credits,
        section: course.section,
        instructor: course.instructor,
        instructorEmail: course.instructorEmail || "",
        officeLocation: course.officeLocation || "",
        officeHours: course.officeHours || "",
        schedule: course.schedule,
        room: course.room,
        currentAveragePercent: grade.percentage,
        currentLetter: grade.letter,
        currentQprPoints: grade.qprPoints,
        policies: course.policies || {},
        categories: course.categories.map((c) => ({
          id: c.id,
          name: c.name,
          weightPercent: c.weight,
        })),
        assignments: course.assignments.map((a) => {
          const cat = catById.get(a.categoryId);
          return {
            id: a.id,
            title: a.title,
            category: cat?.name || "Coursework",
            categoryWeightPercent: cat?.weight ?? 0,
            dueDate: a.dueDate,
            dueTime: a.dueTime || "23:59",
            status: a.status,
            pointsEarned: a.pointsEarned,
            pointsPossible: a.pointsPossible,
            sourceQuote: a.sourceQuote || undefined,
            sourcePage: a.sourcePage || undefined,
          };
        }),
      };
    });
  }, [courses]);

  // Hide on login screen
  if (!user) return null;

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const { todayIso, dayOfWeek } = getLocalTodayInfo();
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          coursesContext,
          todayIso,
          dayOfWeek,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reach Ask Blueberry.");
      }

      const assistantMsg: Message = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        citations: data.citations || [],
        proposedAction: data.proposedAction || null,
        actionState: data.proposedAction ? "pending" : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? `Error: ${err.message}`
              : "Something went wrong contacting the assistant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const applyProposedAction = (messageId: string, action: ProposedAction) => {
    const targetCourse = courses.find(
      (c) => c.code.trim().toUpperCase() === action.courseCode.trim().toUpperCase()
    );

    const markError = (msg: string) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, actionState: "error", actionError: msg } : m
        )
      );
    };

    if (!targetCourse) {
      markError(`Course "${action.courseCode}" was not found in your dashboard.`);
      return;
    }

    if (action.type === "add_assignment") {
      const targetCat =
        targetCourse.categories.find(
          (c) =>
            c.name.trim().toLowerCase() ===
            (action.categoryName || "").trim().toLowerCase()
        ) || targetCourse.categories[0];

      addAssignment(targetCourse.code, {
        title: action.title.trim() || "New Assignment",
        categoryId: targetCat?.id || "",
        dueDate: action.dueDate || "TBA",
        dueTime: action.dueTime || "23:59",
        pointsEarned:
          typeof action.pointsEarned === "number" ? action.pointsEarned : null,
        pointsPossible:
          typeof action.pointsPossible === "number" && action.pointsPossible > 0
            ? action.pointsPossible
            : 100,
        status:
          typeof action.pointsEarned === "number"
            ? "Graded"
            : action.status || "Pending",
        source: "Manual",
      });
    } else {
      const targetAsg =
        targetCourse.assignments.find((a) => a.id === action.assignmentId) ||
        targetCourse.assignments.find(
          (a) =>
            normalizeAssignmentTitle(a.title) ===
            normalizeAssignmentTitle(action.title)
        );

      if (!targetAsg) {
        markError(
          `Could not find "${action.title}" inside ${targetCourse.code}.`
        );
        return;
      }

      if (action.type === "update_assignment_status") {
        updateAssignment(targetCourse.code, targetAsg.id, {
          status: action.status || "Submitted",
        });
      } else if (action.type === "update_assignment_date") {
        updateAssignment(targetCourse.code, targetAsg.id, {
          dueDate: action.dueDate || targetAsg.dueDate,
          dueTime: action.dueTime || targetAsg.dueTime,
        });
      } else if (action.type === "update_assignment_grade") {
        updateAssignment(targetCourse.code, targetAsg.id, {
          pointsEarned:
            typeof action.pointsEarned === "number"
              ? action.pointsEarned
              : targetAsg.pointsEarned,
          pointsPossible:
            typeof action.pointsPossible === "number" && action.pointsPossible > 0
              ? action.pointsPossible
              : targetAsg.pointsPossible,
          status: "Graded",
        });
      }
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, actionState: "applied", actionError: undefined } : m
      )
    );
  };

  const dismissProposedAction = (messageId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, actionState: "dismissed" } : m
      )
    );
  };

  return (
    <>
      {/* Floating White Blueberry in Blue Circle Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Ask Blueberry (Ctrl+K)"
          title="Ask Blueberry (Ctrl+K)"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#00205B] text-white shadow-lg ring-2 ring-white/20 hover:bg-[#001845] hover:scale-105 active:scale-95 transition cursor-pointer"
        >
          <BlueberryIcon className="w-8 h-8" />
        </button>
      )}

      {/* Slide-Over Assistant Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
          <div className="flex-1" onClick={() => setIsOpen(false)} />
          <aside className="w-full max-w-md h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-[#00205B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-white">
                  <BlueberryIcon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold leading-tight">Ask Blueberry</h2>
                  <p className="text-[11px] text-white/75">
                    Grounded in {courses.length} active course
                    {courses.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer"
                    title="Clear conversation"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/60">
              {messages.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-1.5">
                    <p className="text-xs font-bold text-slate-900">
                      Ask about deadlines, policies, EI hours, or grades
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      You can also ask me to update your schedule — like{" "}
                      <span className="font-medium text-slate-700">
                        &ldquo;Add a 50-pt quiz to SY110 next Friday&rdquo;
                      </span>{" "}
                      or{" "}
                      <span className="font-medium text-slate-700">
                        &ldquo;Mark Exam #2 submitted&rdquo;
                      </span>
                      . I&apos;ll always ask you to confirm first.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Quick Questions
                    </p>
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        disabled={courses.length === 0}
                        className="w-full text-left rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:border-[#00205B] hover:text-[#00205B] transition cursor-pointer disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  {courses.length === 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                      Import a syllabus or `.ics` calendar on the dashboard first so I have your classes to search.
                    </div>
                  )}
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === "user"
                          ? "bg-[#00205B] text-white rounded-br-sm"
                          : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-2xs"
                      }`}
                    >
                      {msg.content}
                    </div>

                    {/* Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-1.5 max-w-[90%] space-y-1">
                        {msg.citations.map((cit, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg bg-slate-900/95 text-slate-100 px-2.5 py-1.5 text-[11px]"
                          >
                            <span className="inline-flex items-center gap-1 font-bold text-[#C5A922]">
                              <FileText className="w-3 h-3" />
                              {cit.courseCode} • {cit.label}
                            </span>
                            {cit.quote && (
                              <p className="mt-0.5 font-mono text-[10px] text-slate-300">
                                &ldquo;{cit.quote}&rdquo;
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Confirm-Before-Apply Action Card */}
                    {msg.proposedAction && (
                      <div className="mt-2 w-full max-w-[90%] rounded-xl border border-[#00205B]/25 bg-blue-50/70 p-3 space-y-2.5">
                        <div className="flex items-start gap-2">
                          <Wand2 className="w-4 h-4 text-[#00205B] shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-bold text-[#00205B]">
                              Proposed Change ({msg.proposedAction.courseCode})
                            </p>
                            <p className="text-slate-700 mt-0.5">
                              {msg.proposedAction.summary}
                            </p>
                          </div>
                        </div>

                        {msg.actionState === "pending" && (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => dismissProposedAction(msg.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyProposedAction(msg.id, msg.proposedAction!)
                              }
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#00205B] text-[11px] font-bold text-white hover:bg-[#001845] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A922]" />
                              Confirm &amp; Apply
                            </button>
                          </div>
                        )}

                        {msg.actionState === "applied" && (
                          <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Applied to {msg.proposedAction.courseCode}
                          </p>
                        )}

                        {msg.actionState === "dismissed" && (
                          <p className="text-[11px] text-slate-500">Cancelled</p>
                        )}

                        {msg.actionState === "error" && (
                          <p className="text-[11px] text-red-700 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {msg.actionError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00205B]" />
                  Checking your syllabi and schedule...
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about deadlines, policies, or say 'Add quiz...'"
                disabled={loading}
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#00205B] focus:outline-none disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center justify-center rounded-xl bg-[#00205B] p-2.5 text-white hover:bg-[#001845] disabled:opacity-40 transition cursor-pointer"
                title="Send"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}