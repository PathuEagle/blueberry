"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import {
  Course,
  Assignment,
  GradeCategory,
  GradeScaleEntry,
  DEFAULT_GRADE_SCALE,
  UserProfile,
  CoursePolicy,
} from "./types";
import {
  supabase,
  isSupabaseConfigured,
  extractAlphaFromUsnaEmail,
} from "./supabase";

export function normalizeAssignmentTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/#/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeSharedCourseCode(code: string): string {
  try {
    return decodeURIComponent(code).replace(/\s+/g, "").toUpperCase();
  } catch {
    return code.replace(/\s+/g, "").toUpperCase();
  }
}

export interface CourseMetadataUpdate {
  name?: string;
  credits?: number;
  gradeScale?: GradeScaleEntry[];
  section?: string;
  instructor?: string;
  instructorEmail?: string;
  officeLocation?: string;
  officeHours?: string;
  schedule?: string;
  room?: string;
  accentColor?: string;
  policies?: CoursePolicy;
  syllabusFileName?: string;
  summary?: string;
  status?: "active" | "completed";
  term?: string;
  finalLetter?: string;
  finalPercent?: number | null;
}

export interface CalendarEventImport {
  courseCode: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  description?: string;
  source: "Blackboard" | "Google Classroom";
}

export interface ProfileUpdatePayload {
  name?: string;
  company?: string;
  major?: string;
  classYear?: string;
  avatarUrl?: string;
}

interface BlueberryContextType {
  user: UserProfile | null;
  authLoading: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string }>;
  signUp: (params: {
    email: string;
    password: string;
    name: string;
    company?: string;
    major?: string;
    classYear?: string;
  }) => Promise<{ success: boolean; message?: string; error?: string }>;
  logout: () => Promise<void>;
  updateUserProfile: (
    updates: ProfileUpdatePayload
  ) => Promise<{ success: boolean; error?: string }>;
  uploadAvatar: (
    file: File
  ) => Promise<{ success: boolean; url?: string; error?: string }>;
  username: string;
  setUsername: (name: string) => void;
  courses: Course[];
  updateAssignment: (
    courseCode: string,
    assignmentId: string,
    updates: Partial<Assignment>
  ) => void;
  addAssignment: (courseCode: string, assignment: Omit<Assignment, "id">) => void;
  deleteAssignment: (courseCode: string, assignmentId: string) => void;
  addAnnouncement: (courseIdOrCode: string, content: string) => void;
  deleteAnnouncement: (courseIdOrCode: string, announcementId: string) => void;
  importSyllabusData: (
    courseCode: string,
    categories: GradeCategory[],
    assignments: Omit<Assignment, "id">[],
    gradeScale?: GradeScaleEntry[],
    newCourseName?: string,
    credits?: number,
    metadata?: CourseMetadataUpdate
  ) => void;
  importCalendarEvents: (
    items: CalendarEventImport[]
  ) => { added: number; updated: number };
  mergeGradebookAssignments: (
    courseCode: string,
    items: Omit<Assignment, "id">[],
    options?: { fillMissingGrades?: boolean }
  ) => { added: number; skipped: number; updated: number };
  addNewCourse: (course: Omit<Course, "id">) => void;
  updateCourseMetadata: (courseCode: string, updates: CourseMetadataUpdate) => void;
  updateCourseCategories: (courseCode: string, categories: GradeCategory[]) => void;
  setCourseStatus: (
    courseCode: string,
    status: "active" | "completed",
    details?: { term?: string; finalLetter?: string; finalPercent?: number | null }
  ) => void;
  deleteCourse: (courseIdOrCode: string) => void;
}

const INITIAL_COURSES: Course[] = [];

const BlueberryContext = createContext<BlueberryContextType | undefined>(undefined);

function normalizeCode(code: string): string {
  try {
    return decodeURIComponent(code).trim().toUpperCase();
  } catch {
    return code.trim().toUpperCase();
  }
}

function stripEmpty<T extends Record<string, unknown>>(obj?: T): Partial<T> {
  if (!obj) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== "") {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<T>;
}

function deriveAlpha(email: string, fallback?: string): string {
  const strict = extractAlphaFromUsnaEmail(email);
  if (strict) return strict;
  const match = email.trim().toLowerCase().match(/^m([^@]+)@usna\.edu$/);
  if (match) return match[1];
  return fallback || "";
}

async function hydrateProfile(authUser: SupabaseAuthUser): Promise<UserProfile> {
  const email = (authUser.email || "").trim().toLowerCase();
  const meta = (authUser.user_metadata || {}) as Record<string, string | undefined>;
  const alphaFromEmail = deriveAlpha(email, meta.alpha);

  const { data: row } = await supabase
    .from("profiles")
    .select("full_name, alpha, company, major, class_year, avatar_url")
    .eq("id", authUser.id)
    .maybeSingle();

  const alpha = alphaFromEmail || row?.alpha || "";
  const name =
    row?.full_name || meta.full_name || (alpha ? `MIDN ${alpha}` : email);

  return {
    id: authUser.id,
    email,
    alpha,
    name,
    company: row?.company || meta.company || "",
    major: row?.major || meta.major || "",
    classYear: row?.class_year || meta.class_year || "",
    avatarUrl: row?.avatar_url || meta.avatar_url || "",
  };
}

function mergeCalendarEventsIntoCourses(
  prev: Course[],
  items: CalendarEventImport[],
  stamp: number
): { nextCourses: Course[]; added: number; updated: number } {
  let added = 0;
  let updated = 0;

  const nextCourses = prev.map((c) => ({ ...c, assignments: [...c.assignments] }));

  items.forEach((item, idx) => {
    const code = normalizeCode(item.courseCode);
    if (!code || !item.title.trim()) return;

    let targetCourse = nextCourses.find((c) => normalizeCode(c.code) === code);
    if (!targetCourse) {
      targetCourse = {
        id: `course-ics-${stamp}-${idx}`,
        code,
        name: code,
        section: "Sec 01",
        instructor: "Faculty",
        schedule: "TBA",
        room: "TBA",
        credits: 3,
        accentColor: "#00205B",
        status: "active",
        term: "Fall 2026",
        gradeScale: DEFAULT_GRADE_SCALE,
        categories: [
          { id: `cat-ics-${stamp}-${idx}`, name: "Coursework", weight: 100 },
        ],
        assignments: [],
        announcements: [],
        syncSource: item.source,
      };
      nextCourses.unshift(targetCourse);
    }

    const normalizedTitle = normalizeAssignmentTitle(item.title);
    const existingIdx = targetCourse.assignments.findIndex(
      (a) => normalizeAssignmentTitle(a.title) === normalizedTitle
    );

    if (existingIdx >= 0) {
      const existing = targetCourse.assignments[existingIdx];
      const nextDueTime = item.dueTime || existing.dueTime;
      if (existing.dueDate !== item.dueDate || existing.dueTime !== nextDueTime) {
        targetCourse.assignments[existingIdx] = {
          ...existing,
          dueDate: item.dueDate,
          dueTime: nextDueTime,
        };
        updated++;
      }
    } else {
      targetCourse.assignments.unshift({
        id: `asg-ics-${stamp}-${idx}`,
        title: item.title.trim(),
        categoryId: targetCourse.categories[0]?.id || "",
        dueDate: item.dueDate,
        dueTime: item.dueTime || "23:59",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        description: item.description,
        source: item.source,
      });
      added++;
    }
  });

  return { nextCourses, added, updated };
}

export function BlueberryProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [coursesLoadedFor, setCoursesLoadedFor] = useState<string | null>(null);

  // Sync with Supabase Auth session on mount and across auth changes
  useEffect(() => {
    let mounted = true;

    const loadInitialSession = async () => {
      if (!isSupabaseConfigured) {
        if (mounted) setAuthLoading(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user && mounted) {
          const profile = await hydrateProfile(session.user);
          if (mounted) setUser(profile);
        } else if (mounted) {
          setUser(null);
        }
      } catch (err) {
        console.error("[BlueberryProvider] initial session error:", err);
      } finally {
        if (mounted) setAuthLoading(false);
      }
    };

    loadInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        hydrateProfile(session.user)
          .then((profile) => {
            if (mounted) setUser(profile);
          })
          .catch((err) =>
            console.error("[BlueberryProvider] profile hydrate error:", err)
          );
      } else {
        setUser(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load user-specific courses when session changes
  useEffect(() => {
    if (user) {
      setUsername(user.name);
      const saved = localStorage.getItem(`blueberry_courses_v2_${user.alpha}`);
      if (saved) {
        try {
          setCourses(JSON.parse(saved));
        } catch (e) {
          console.error("Failed to parse saved courses", e);
          setCourses(INITIAL_COURSES);
        }
      } else {
        setCourses(INITIAL_COURSES);
      }
      setCoursesLoadedFor(user.alpha);
    } else {
      setUsername("");
      setCourses([]);
      setCoursesLoadedFor(null);
    }
  }, [user]);

  // Save courses per user Alpha only after their courses have loaded
  useEffect(() => {
    if (user && coursesLoadedFor === user.alpha) {
      localStorage.setItem(
        `blueberry_courses_v2_${user.alpha}`,
        JSON.stringify(courses)
      );
    }
  }, [courses, user, coursesLoadedFor]);

  const signUp = async (params: {
    email: string;
    password: string;
    name: string;
    company?: string;
    major?: string;
    classYear?: string;
  }): Promise<{ success: boolean; message?: string; error?: string }> => {
    if (!isSupabaseConfigured) {
      return {
        success: false,
        error:
          "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      };
    }

    const cleanEmail = params.email.trim().toLowerCase();
    const alpha = extractAlphaFromUsnaEmail(cleanEmail);
    if (!alpha) {
      return {
        success: false,
        error:
          "Email must be in the format mXXXXXX@usna.edu (e.g. m300438@usna.edu).",
      };
    }

    if (params.password.length < 6) {
      return {
        success: false,
        error: "Password must be at least 6 characters long.",
      };
    }

    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/auth/callback`
        : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          full_name: params.name.trim() || `MIDN ${alpha}`,
          alpha,
          company: (params.company || "").trim(),
          major: (params.major || "").trim(),
          class_year: (params.classYear || "").trim(),
        },
      },
    });

    if (error) {
      return { success: false, error: error.message };
    }

    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        success: false,
        error:
          "An account with this USNA email already exists. Sign in instead.",
      };
    }

    return {
      success: true,
      message: `Confirmation email sent to ${cleanEmail}. Check your USNA inbox and click the link to activate your account.`,
    };
  };

  const login = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured) {
      return {
        success: false,
        error:
          "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      };
    }

    const cleanEmail = email.trim().toLowerCase();
    const alpha = extractAlphaFromUsnaEmail(cleanEmail);
    if (!alpha) {
      return {
        success: false,
        error:
          "Please enter your USNA email in the format mXXXXXX@usna.edu.",
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        return {
          success: false,
          error:
            "Account not confirmed yet. Click the confirmation link sent to your @usna.edu email first.",
        };
      }
      return { success: false, error: error.message };
    }

    if (data.user) {
      const profile = await hydrateProfile(data.user);
      setUser(profile);
    }

    return { success: true };
  };

  const logout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem("blueberry_user");
    setUser(null);
  };

  const updateUserProfile = async (
    updates: ProfileUpdatePayload
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user?.id) {
      return {
        success: false,
        error: "You must be signed in to update your profile.",
      };
    }

    const dbPayload = {
      id: user.id,
      email: user.email,
      alpha: deriveAlpha(user.email, user.alpha),
      full_name: updates.name !== undefined ? updates.name.trim() : user.name,
      company:
        updates.company !== undefined
          ? updates.company.trim()
          : user.company || "",
      major:
        updates.major !== undefined ? updates.major.trim() : user.major || "",
      class_year:
        updates.classYear !== undefined
          ? updates.classYear.trim()
          : user.classYear || "",
      avatar_url:
        updates.avatarUrl !== undefined
          ? updates.avatarUrl
          : user.avatarUrl || "",
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("profiles").upsert(dbPayload);
    if (error) {
      return { success: false, error: error.message };
    }

    setUser((prev) =>
      prev
        ? {
            ...prev,
            alpha: dbPayload.alpha,
            name: dbPayload.full_name,
            company: dbPayload.company,
            major: dbPayload.major,
            classYear: dbPayload.class_year,
            avatarUrl: dbPayload.avatar_url,
          }
        : prev
    );
    setUsername(dbPayload.full_name);

    return { success: true };
  };

  const uploadAvatar = async (
    file: File
  ): Promise<{ success: boolean; url?: string; error?: string }> => {
    if (!user?.id) {
      return {
        success: false,
        error: "Sign in first to upload a profile picture.",
      };
    }
    if (!file.type.startsWith("image/")) {
      return {
        success: false,
        error: "Please select an image file (PNG, JPG, or WebP).",
      };
    }
    if (file.size > 3 * 1024 * 1024) {
      return { success: false, error: "Profile picture must be under 3 MB." };
    }

    const ext = (file.name.split(".").pop() || "png")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const filePath = `${user.id}/avatar.${ext || "png"}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      return { success: false, error: uploadError.message };
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const cacheBustedUrl = `${data.publicUrl}?t=${Date.now()}`;

    const saveResult = await updateUserProfile({ avatarUrl: cacheBustedUrl });
    if (!saveResult.success) {
      return { success: false, error: saveResult.error };
    }

    return { success: true, url: cacheBustedUrl };
  };

  const updateAssignment = (
    courseCode: string,
    assignmentId: string,
    updates: Partial<Assignment>
  ) => {
    const target = normalizeCode(courseCode);
    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) === target) {
          return {
            ...c,
            assignments: c.assignments.map((a) =>
              a.id === assignmentId ? { ...a, ...updates } : a
            ),
          };
        }
        return c;
      })
    );
  };

  const addAssignment = (
    courseCode: string,
    assignmentData: Omit<Assignment, "id">
  ) => {
    const target = normalizeCode(courseCode);
    const newId = `asg-custom-${Date.now()}`;
    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) === target) {
          return {
            ...c,
            assignments: [{ ...assignmentData, id: newId }, ...c.assignments],
          };
        }
        return c;
      })
    );
  };

  const deleteAssignment = (courseCode: string, assignmentId: string) => {
    const target = normalizeCode(courseCode);
    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) === target) {
          return {
            ...c,
            assignments: c.assignments.filter((a) => a.id !== assignmentId),
          };
        }
        return c;
      })
    );
  };

  // Strictly scoped by exact course ID (falling back to code) so notes never bleed across classes
  const addAnnouncement = (courseIdOrCode: string, content: string) => {
    const newAnn = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: username || user?.name || "You",
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      content,
    };

    setCourses((prev) => {
      const exactIdMatch = prev.some((c) => c.id === courseIdOrCode);
      const targetCode = normalizeCode(courseIdOrCode);
      return prev.map((c) => {
        const isMatch = exactIdMatch
          ? c.id === courseIdOrCode
          : normalizeCode(c.code) === targetCode;
        return isMatch ? { ...c, announcements: [newAnn, ...c.announcements] } : c;
      });
    });
  };

  const deleteAnnouncement = (courseIdOrCode: string, announcementId: string) => {
    setCourses((prev) => {
      const exactIdMatch = prev.some((c) => c.id === courseIdOrCode);
      const targetCode = normalizeCode(courseIdOrCode);
      return prev.map((c) => {
        const isMatch = exactIdMatch
          ? c.id === courseIdOrCode
          : normalizeCode(c.code) === targetCode;
        return isMatch
          ? {
              ...c,
              announcements: c.announcements.filter((a) => a.id !== announcementId),
            }
          : c;
      });
    });
  };

  const importSyllabusData = (
    courseCode: string,
    categories: GradeCategory[],
    assignments: Omit<Assignment, "id">[],
    gradeScale?: GradeScaleEntry[],
    newCourseName?: string,
    credits?: number,
    metadata?: CourseMetadataUpdate
  ) => {
    const targetCode = normalizeCode(courseCode);
    const stamp = Date.now();
    const mappedAssignments: Assignment[] = assignments.map((a, idx) => ({
      ...a,
      id: `sy-imported-${stamp}-${idx}`,
    }));
    const cleanMeta = stripEmpty(
      metadata as Record<string, unknown> | undefined
    ) as CourseMetadataUpdate;

    setCourses((prev) => {
      const existingIdx = prev.findIndex(
        (c) => normalizeCode(c.code) === targetCode
      );
      if (existingIdx >= 0) {
        const target = prev[existingIdx];
        const updatedCourse: Course = {
          ...target,
          ...cleanMeta,
          name: newCourseName || cleanMeta.name || target.name,
          credits:
            credits !== undefined
              ? credits
              : cleanMeta.credits ?? target.credits,
          categories: categories.length > 0 ? categories : target.categories,
          gradeScale:
            gradeScale && gradeScale.length > 0
              ? gradeScale
              : target.gradeScale,
          assignments: [
            ...mappedAssignments,
            ...target.assignments.filter((a) => a.source !== "Syllabus AI"),
          ],
          syncSource: "Syllabus AI",
        };
        const copy = [...prev];
        copy[existingIdx] = updatedCourse;
        return copy;
      } else {
        const newCourse: Course = {
          id: `course-${stamp}`,
          code: targetCode,
          name: newCourseName || cleanMeta.name || targetCode,
          section: cleanMeta.section || "Sec 01",
          instructor: cleanMeta.instructor || "Faculty",
          instructorEmail: cleanMeta.instructorEmail,
          officeLocation: cleanMeta.officeLocation,
          officeHours: cleanMeta.officeHours,
          schedule: cleanMeta.schedule || "TBA",
          room: cleanMeta.room || "TBA",
          credits: credits || cleanMeta.credits || 3,
          accentColor: cleanMeta.accentColor || "#00205B",
          status: "active",
          term: cleanMeta.term || "Fall 2026",
          gradeScale:
            gradeScale && gradeScale.length > 0
              ? gradeScale
              : DEFAULT_GRADE_SCALE,
          categories:
            categories.length > 0
              ? categories
              : [{ id: `cat-${stamp}-1`, name: "Coursework", weight: 100 }],
          assignments: mappedAssignments,
          announcements: [],
          policies: cleanMeta.policies,
          syllabusFileName: cleanMeta.syllabusFileName,
          summary: cleanMeta.summary,
          syncSource: "Syllabus AI",
        };
        return [newCourse, ...prev];
      }
    });
  };

  const importCalendarEvents = (items: CalendarEventImport[]) => {
    const stamp = Date.now();
    const preview = mergeCalendarEventsIntoCourses(courses, items, stamp);
    setCourses(
      (prev) => mergeCalendarEventsIntoCourses(prev, items, stamp).nextCourses
    );
    return { added: preview.added, updated: preview.updated };
  };

  const mergeGradebookAssignments = (
    courseCode: string,
    items: Omit<Assignment, "id">[],
    options?: { fillMissingGrades?: boolean }
  ) => {
    const target = normalizeCode(courseCode);
    const fillMissing = Boolean(options?.fillMissingGrades);
    const stamp = Date.now();

    const applyMerge = (list: Course[]) => {
      let added = 0;
      let skipped = 0;
      let updated = 0;

      const nextCourses = list.map((course) => {
        if (normalizeCode(course.code) !== target) return course;

        const existingAssignments = [...course.assignments];
        const existingIndexByKey = new Map<string, number>();
        existingAssignments.forEach((a, idx) => {
          existingIndexByKey.set(normalizeAssignmentTitle(a.title), idx);
        });

        const toAppend: Assignment[] = [];

        items.forEach((item, idx) => {
          const key = normalizeAssignmentTitle(item.title);
          if (!key) return;

          const existingIdx = existingIndexByKey.get(key);
          if (existingIdx !== undefined) {
            if (existingIdx >= 0) {
              const current = existingAssignments[existingIdx];
              if (
                fillMissing &&
                current.pointsEarned === null &&
                item.pointsEarned !== null
              ) {
                existingAssignments[existingIdx] = {
                  ...current,
                  pointsEarned: item.pointsEarned,
                  pointsPossible: item.pointsPossible || current.pointsPossible,
                  status: "Graded",
                };
                updated++;
              } else {
                skipped++;
              }
            } else {
              skipped++;
            }
          } else {
            existingIndexByKey.set(key, -1);
            toAppend.push({
              ...item,
              id: `asg-gb-${stamp}-${idx}`,
            });
            added++;
          }
        });

        return {
          ...course,
          assignments: [...existingAssignments, ...toAppend],
        };
      });

      return { nextCourses, added, skipped, updated };
    };

    const preview = applyMerge(courses);
    setCourses((prev) => applyMerge(prev).nextCourses);
    return {
      added: preview.added,
      skipped: preview.skipped,
      updated: preview.updated,
    };
  };

  const addNewCourse = (courseData: Omit<Course, "id">) => {
    const newCourse: Course = {
      ...courseData,
      code: normalizeCode(courseData.code),
      status: courseData.status || "active",
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setCourses((prev) => [newCourse, ...prev]);
  };

  const updateCourseMetadata = (
    courseCode: string,
    updates: CourseMetadataUpdate
  ) => {
    const target = normalizeCode(courseCode);
    const definedUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    ) as CourseMetadataUpdate;

    setCourses((prev) =>
      prev.map((c) =>
        normalizeCode(c.code) === target ? { ...c, ...definedUpdates } : c
      )
    );
  };

  // Post-import category & weight editing — reassigns orphaned assignments safely
  const updateCourseCategories = (
    courseCode: string,
    categories: GradeCategory[]
  ) => {
    const target = normalizeCode(courseCode);
    const sanitized: GradeCategory[] =
      categories.length > 0
        ? categories.map((cat, idx) => ({
            id: cat.id || `cat-${Date.now()}-${idx}`,
            name: cat.name.trim() || `Category ${idx + 1}`,
            weight: Math.max(0, Math.round((Number(cat.weight) || 0) * 10) / 10),
          }))
        : [{ id: `cat-${Date.now()}-default`, name: "Coursework", weight: 100 }];

    const validIds = new Set(sanitized.map((c) => c.id));
    const fallbackId = sanitized[0].id;

    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) !== target) return c;
        return {
          ...c,
          categories: sanitized,
          assignments: c.assignments.map((a) =>
            validIds.has(a.categoryId) ? a : { ...a, categoryId: fallbackId }
          ),
        };
      })
    );
  };

  const setCourseStatus = (
    courseCode: string,
    status: "active" | "completed",
    details?: { term?: string; finalLetter?: string; finalPercent?: number | null }
  ) => {
    const target = normalizeCode(courseCode);
    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) !== target) return c;
        if (status === "completed") {
          return {
            ...c,
            status: "completed",
            term: details?.term?.trim() || c.term || "Fall 2026",
            finalLetter:
              details?.finalLetter !== undefined
                ? details.finalLetter
                : c.finalLetter,
            finalPercent:
              details?.finalPercent !== undefined
                ? details.finalPercent
                : c.finalPercent,
          };
        }
        return {
          ...c,
          status: "active",
          finalLetter: undefined,
          finalPercent: undefined,
        };
      })
    );
  };

  const deleteCourse = (courseIdOrCode: string) => {
    setCourses((prev) => {
      const exactIdMatch = prev.some((c) => c.id === courseIdOrCode);
      if (exactIdMatch) {
        return prev.filter((c) => c.id !== courseIdOrCode);
      }
      const target = normalizeCode(courseIdOrCode);
      return prev.filter((c) => normalizeCode(c.code) !== target);
    });
  };

  return (
    <BlueberryContext.Provider
      value={{
        user,
        authLoading,
        login,
        signUp,
        logout,
        updateUserProfile,
        uploadAvatar,
        username,
        setUsername,
        courses,
        updateAssignment,
        addAssignment,
        deleteAssignment,
        addAnnouncement,
        deleteAnnouncement,
        importSyllabusData,
        importCalendarEvents,
        mergeGradebookAssignments,
        addNewCourse,
        updateCourseMetadata,
        updateCourseCategories,
        setCourseStatus,
        deleteCourse,
      }}
    >
      {children}
    </BlueberryContext.Provider>
  );
}

export function useBlueberry() {
  const context = useContext(BlueberryContext);
  if (!context)
    throw new Error("useBlueberry must be used within a BlueberryProvider");
  return context;
}