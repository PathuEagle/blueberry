"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useBlueberry, normalizeSharedCourseCode } from "@/lib/store";
import { supabase, isSupabaseConfigured, getInitials } from "@/lib/supabase";
import type { Course } from "@/lib/types";
import {
  Users,
  Lock,
  Send,
  Loader2,
  Trash2,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

interface SharedStreamPost {
  id: string;
  course_code: string;
  user_id: string;
  author_name: string;
  author_alpha: string;
  author_avatar_url?: string | null;
  content: string;
  created_at: string;
}

interface CourseStreamPanelProps {
  course: Course;
}

export default function CourseStreamPanel({ course }: CourseStreamPanelProps) {
  const { user, addAnnouncement, deleteAnnouncement } = useBlueberry();

  const [streamMode, setStreamMode] = useState<"shared" | "personal">("shared");
  const [sharedDraft, setSharedDraft] = useState("");
  const [personalDraft, setPersonalDraft] = useState("");

  const [sharedPosts, setSharedPosts] = useState<SharedStreamPost[]>([]);
  const [loadingShared, setLoadingShared] = useState(false);
  const [postingShared, setPostingShared] = useState(false);
  const [sharedError, setSharedError] = useState<string | null>(null);

  const sharedCode = normalizeSharedCourseCode(course.code);

  // Reset drafts cleanly whenever switching between courses
  useEffect(() => {
    setSharedDraft("");
    setPersonalDraft("");
    setSharedError(null);
  }, [course.id, sharedCode]);

  const fetchSharedPosts = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setSharedPosts([]);
      return;
    }
    setLoadingShared(true);
    setSharedError(null);
    try {
      const { data, error } = await supabase
        .from("course_stream_posts")
        .select("*")
        .eq("course_code", sharedCode)
        .order("created_at", { ascending: false })
        .limit(60);

      if (error) {
        if (/does not exist|relation/i.test(error.message)) {
          setSharedError(
            "Shared class stream table isn't created yet. Run the course_stream_posts SQL in Supabase SQL Editor."
          );
        } else {
          setSharedError(error.message);
        }
        return;
      }
      setSharedPosts((data || []) as SharedStreamPost[]);
    } finally {
      setLoadingShared(false);
    }
  }, [sharedCode, user?.id]);

  useEffect(() => {
    fetchSharedPosts();
  }, [fetchSharedPosts]);

  const handlePostShared = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = sharedDraft.trim();
    if (!content || !user?.id || postingShared) return;

    setPostingShared(true);
    setSharedError(null);
    try {
      const { data, error } = await supabase
        .from("course_stream_posts")
        .insert({
          course_code: sharedCode,
          user_id: user.id,
          author_name: user.name,
          author_alpha: user.alpha,
          author_avatar_url: user.avatarUrl || "",
          content,
        })
        .select()
        .single();

      if (error) {
        setSharedError(error.message);
        return;
      }

      if (data) {
        setSharedPosts((prev) => [data as SharedStreamPost, ...prev]);
      }
      setSharedDraft("");
    } finally {
      setPostingShared(false);
    }
  };

  const handleDeleteShared = async (postId: string) => {
    const { error } = await supabase
      .from("course_stream_posts")
      .delete()
      .eq("id", postId);
    if (!error) {
      setSharedPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  };

  const handlePostPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const content = personalDraft.trim();
    if (!content) return;
    addAnnouncement(course.id, content);
    setPersonalDraft("");
  };

  return (
    <div className="space-y-4">
      {/* Stream Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setStreamMode("shared")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              streamMode === "shared"
                ? "bg-[#00205B] text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Class Stream ({sharedCode})
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                streamMode === "shared"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {sharedPosts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStreamMode("personal")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              streamMode === "personal"
                ? "bg-[#00205B] text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Personal Notes (Only You)
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                streamMode === "personal"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {course.announcements.length}
            </span>
          </button>
        </div>

        {streamMode === "shared" && (
          <button
            type="button"
            onClick={fetchSharedPosts}
            disabled={loadingShared}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-[#00205B] transition cursor-pointer"
            title="Refresh class stream"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingShared ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        )}
      </div>

      {/* SHARED CLASS STREAM (Everyone with the same course code) */}
      {streamMode === "shared" ? (
        <div className="space-y-4">
          <form
            onSubmit={handlePostShared}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#00205B]">
                <Users className="w-3.5 h-3.5" />
                Visible to all Midshipmen in {sharedCode}
              </span>
            </div>
            <textarea
              rows={2}
              value={sharedDraft}
              onChange={(e) => setSharedDraft(e.target.value)}
              placeholder={`Share an update, study group time, or question with everyone in ${sharedCode}...`}
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:bg-white focus:outline-none transition"
            />
            <div className="mt-2.5 flex justify-end">
              <button
                type="submit"
                disabled={!sharedDraft.trim() || postingShared || !user?.id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#001845] disabled:opacity-40 transition cursor-pointer"
              >
                {postingShared ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Post to {sharedCode}
              </button>
            </div>
          </form>

          {sharedError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{sharedError}</span>
            </div>
          )}

          {loadingShared && sharedPosts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#00205B]" />
              Loading {sharedCode} class stream...
            </div>
          ) : sharedPosts.length > 0 ? (
            sharedPosts.map((post) => {
              const isMine = user?.id === post.user_id;
              const formattedDate = new Date(post.created_at).toLocaleString(
                "en-US",
                {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                }
              );

              return (
                <article
                  key={post.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {post.author_avatar_url ? (
                        <img
                          src={post.author_avatar_url}
                          alt={post.author_name}
                          className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-200"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#00205B]/10 text-xs font-bold text-[#00205B]">
                          {getInitials(post.author_name)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {post.author_name}
                          </p>
                          {post.author_alpha && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500">
                              {post.author_alpha}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {formattedDate} • {post.course_code}
                        </p>
                      </div>
                    </div>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleDeleteShared(post.id)}
                        className="text-slate-300 hover:text-red-500 transition cursor-pointer"
                        title="Delete your post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="mt-3.5 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                    {post.content}
                  </p>
                </article>
              );
            })
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
              <Users className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                No {sharedCode} class posts yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Posts here are shared only with Midshipmen enrolled in {sharedCode}.
              </p>
            </div>
          )}
        </div>
      ) : (
        /* PERSONAL PRIVATE STREAM (Only yours, strictly scoped to this course) */
        <div className="space-y-4">
          <form
            onSubmit={handlePostPersonal}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Lock className="w-3.5 h-3.5 text-[#00205B]" />
              Private to you — saved only inside {course.code}
            </div>
            <textarea
              rows={2}
              value={personalDraft}
              onChange={(e) => setPersonalDraft(e.target.value)}
              placeholder={`Write a private study note, EI reminder, or exam checklist for ${course.code}...`}
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:bg-white focus:outline-none transition"
            />
            <div className="mt-2.5 flex justify-end">
              <button
                type="submit"
                disabled={!personalDraft.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00205B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#001845] disabled:opacity-40 transition cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Save Private Note
              </button>
            </div>
          </form>

          {course.announcements.length > 0 ? (
            course.announcements.map((ann) => (
              <article
                key={ann.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {ann.author}{" "}
                        <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                          Private • {course.code}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{ann.date}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAnnouncement(course.id, ann.id)}
                    className="text-slate-300 hover:text-red-500 transition cursor-pointer"
                    title="Delete private note"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-3.5 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {ann.content}
                </p>
              </article>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
              <Lock className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                No personal notes for {course.code} yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Your private reminders for {course.code} stay completely separate from other courses.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}