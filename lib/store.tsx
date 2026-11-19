"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import {
  Course,
  Assignment,
  UnassignedAssignment,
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
  unassignedAssignments: UnassignedAssignment[];
  updateUnassignedAssignment: (
    id: string,
    updates: Partial<UnassignedAssignment>
  ) => void;
  deleteUnassignedAssignment: (id: string) => void;
  attributeUnassignedAssignment: (
    id: string,
    targetCourseCode: string
  ) => boolean;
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
  importCalendarEvents: (items: CalendarEventImport[]) => {
    added: number;
    updated: number;
    attributedAdded: number;
    unassignedAdded: number;
  };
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

function mergeUnassignedIntoAssignments(
  existing: Assignment[],
  incoming: UnassignedAssignment[],
  defaultCategoryId: string
): Assignment[] {
  const merged: Assignment[] = [...existing];
  const indexByTitle = new Map<string, number>();
  merged.forEach((a, idx) => {
    indexByTitle.set(normalizeAssignmentTitle(a.title), idx);
  });

  for (const item of incoming) {
    const key = normalizeAssignmentTitle(item.title);
    const existingIdx = indexByTitle.get(key);

    if (existingIdx !== undefined) {
      const current = merged[existingIdx];
      merged[existingIdx] = {
        ...current,
        dueDate:
          (!current.dueDate || current.dueDate === "TBA") && item.dueDate
            ? item.dueDate
            : current.dueDate,
        dueTime: current.dueTime || item.dueTime,
        pointsEarned:
          current.pointsEarned === null && item.pointsEarned !== null
            ? item.pointsEarned
            : current.pointsEarned,
        status:
          current.pointsEarned === null && item.pointsEarned !== null
            ? "Graded"
            : current.status,
      };
    } else {
      indexByTitle.set(key, merged.length);
      merged.push({
        id: item.id,
        title: item.title,
        categoryId: defaultCategoryId,
        dueDate: item.dueDate,
        dueTime: item.dueTime,
        pointsEarned: item.pointsEarned,
        pointsPossible: item.pointsPossible,
        status: item.status,
        description: item.description,
        source: item.source,
        type: item.type,
        sourceQuote: item.sourceQuote,
        sourcePage: item.sourcePage,
        confidence: item.confidence,
      });
    }
  }

  return merged;
}

function mergeCalendarEventsIntoState(
  prevCourses: Course[],
  prevUnassigned: UnassignedAssignment[],
  items: CalendarEventImport[],
  stamp: number
): {
  nextCourses: Course[];
  nextUnassigned: UnassignedAssignment[];
  attributedAdded: number;
  unassignedAdded: number;
  updated: number;
} {
  let attributedAdded = 0;
  let unassignedAdded = 0;
  let updated = 0;

  const nextCourses = prevCourses.map((c) => ({
    ...c,
    assignments: [...c.assignments],
  }));
  const nextUnassigned: UnassignedAssignment[] = [...prevUnassigned];

  items.forEach((item, idx) => {
    const rawCode = (item.courseCode || "GENERAL").trim().toUpperCase();
    const sharedCode = normalizeSharedCourseCode(rawCode);
    if (!item.title.trim()) return;

    const normalizedTitle = normalizeAssignmentTitle(item.title);
    const targetCourse = nextCourses.find(
      (c) => normalizeSharedCourseCode(c.code) === sharedCode
    );

    if (targetCourse) {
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
        attributedAdded++;
      }
    } else {
      const existingIdx = nextUnassigned.findIndex(
        (u) =>
          normalizeSharedCourseCode(u.courseCode) === sharedCode &&
          normalizeAssignmentTitle(u.title) === normalizedTitle
      );

      if (existingIdx >= 0) {
        const existing = nextUnassigned[existingIdx];
        const nextDueTime = item.dueTime || existing.dueTime;
        if (existing.dueDate !== item.dueDate || existing.dueTime !== nextDueTime) {
          nextUnassigned[existingIdx] = {
            ...existing,
            dueDate: item.dueDate,
            dueTime: nextDueTime,
          };
          updated++;
        }
      } else {
        nextUnassigned.unshift({
          id: `unassigned-ics-${stamp}-${idx}`,
          courseCode: rawCode || "GENERAL",
          title: item.title.trim(),
          categoryId: "",
          dueDate: item.dueDate,
          dueTime: item.dueTime || "23:59",
          pointsEarned: null,
          pointsPossible: 100,
          status: "Pending",
          description: item.description,
          source: item.source,
        });
        unassignedAdded++;
      }
    }
  });

  return {
    nextCourses,
    nextUnassigned,
    attributedAdded,
    unassignedAdded,
    updated,
  };
}

export function BlueberryProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [unassignedAssignments, setUnassignedAssignments] = useState<
    UnassignedAssignment[]
  >([]);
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

  // Load user-specific courses & unassigned assignments when session changes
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

      const savedUnassigned = localStorage.getItem(
        `blueberry_unassigned_v1_${user.alpha}`
      );
      if (savedUnassigned) {
        try {
          setUnassignedAssignments(JSON.parse(savedUnassigned));
        } catch (e) {
          console.error("Failed to parse unassigned assignments", e);
          setUnassignedAssignments([]);
        }
      } else {
        setUnassignedAssignments([]);
      }

      setCoursesLoadedFor(user.alpha);
    } else {
      setUsername("");
      setCourses([]);
      setUnassignedAssignments([]);
      setCoursesLoadedFor(null);
    }
  }, [user]);

  // Save courses & unassigned assignments per user Alpha only after loading
  useEffect(() => {
    if (user && coursesLoadedFor === user.alpha) {
      localStorage.setItem(
        `blueberry_courses_v2_${user.alpha}`,
        JSON.stringify(courses)
      );
      localStorage.setItem(
        `blueberry_unassigned_v1_${user.alpha}`,
        JSON.stringify(unassignedAssignments)
      );
    }
  }, [courses, unassignedAssignments, user, coursesLoadedFor]);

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

  const updateUnassignedAssignment = (
    id: string,
    updates: Partial<UnassignedAssignment>
  ) => {
    setUnassignedAssignments((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              courseCode:
                updates.courseCode !== undefined
                  ? updates.courseCode.toUpperCase()
                  : item.courseCode,
            }
          : item
      )
    );
  };

  const deleteUnassignedAssignment = (id: string) => {
    setUnassignedAssignments((prev) => prev.filter((item) => item.id !== id));
  };

  const attributeUnassignedAssignment = (
    id: string,
    targetCourseCode: string
  ): boolean => {
    const sharedTarget = normalizeSharedCourseCode(targetCourseCode);
    const item = unassignedAssignments.find((u) => u.id === id);
    const courseExists = courses.some(
      (c) => normalizeSharedCourseCode(c.code) === sharedTarget
    );
    if (!item || !courseExists) return false;

    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeSharedCourseCode(c.code) !== sharedTarget) return c;
        return {
          ...c,
          assignments: mergeUnassignedIntoAssignments(
            c.assignments,
            [item],
            c.categories[0]?.id || ""
          ),
        };
      })
    );
    setUnassignedAssignments((prev) => prev.filter((u) => u.id !== id));
    return true;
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
    const sharedTarget = normalizeSharedCourseCode(courseCode);
    const stamp = Date.now();
    const mappedAssignments: Assignment[] = assignments.map((a, idx) => ({
      ...a,
      id: `sy-imported-${stamp}-${idx}`,
    }));
    const cleanMeta = stripEmpty(
      metadata as Record<string, unknown> | undefined
    ) as CourseMetadataUpdate;

    const matchingUnassigned = unassignedAssignments.filter(
      (u) => normalizeSharedCourseCode(u.courseCode) === sharedTarget
    );

    setCourses((prev) => {
      const existingIdx = prev.findIndex(
        (c) => normalizeSharedCourseCode(c.code) === sharedTarget
      );
      if (existingIdx >= 0) {
        const target = prev[existingIdx];
        const nextCategories =
          categories.length > 0 ? categories : target.categories;
        const baseAssignments = [
          ...mappedAssignments,
          ...target.assignments.filter((a) => a.source !== "Syllabus AI"),
        ];
        const finalAssignments =
          matchingUnassigned.length > 0
            ? mergeUnassignedIntoAssignments(
                baseAssignments,
                matchingUnassigned,
                nextCategories[0]?.id || ""
              )
            : baseAssignments;

        const updatedCourse: Course = {
          ...target,
          ...cleanMeta,
          name: newCourseName || cleanMeta.name || target.name,
          credits:
            credits !== undefined
              ? credits
              : cleanMeta.credits ?? target.credits,
          categories: nextCategories,
          gradeScale:
            gradeScale && gradeScale.length > 0
              ? gradeScale
              : target.gradeScale,
          assignments: finalAssignments,
          syncSource: "Syllabus AI",
        };
        const copy = [...prev];
        copy[existingIdx] = updatedCourse;
        return copy;
      } else {
        const nextCategories =
          categories.length > 0
            ? categories
            : [{ id: `cat-${stamp}-1`, name: "Coursework", weight: 100 }];
        const finalAssignments =
          matchingUnassigned.length > 0
            ? mergeUnassignedIntoAssignments(
                mappedAssignments,
                matchingUnassigned,
                nextCategories[0]?.id || ""
              )
            : mappedAssignments;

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
          categories: nextCategories,
          assignments: finalAssignments,
          announcements: [],
          policies: cleanMeta.policies,
          syllabusFileName: cleanMeta.syllabusFileName,
          summary: cleanMeta.summary,
          syncSource: "Syllabus AI",
        };
        return [newCourse, ...prev];
      }
    });

    if (matchingUnassigned.length > 0) {
      setUnassignedAssignments((prev) =>
        prev.filter((u) => normalizeSharedCourseCode(u.courseCode) !== sharedTarget)
      );
    }
  };

  const importCalendarEvents = (items: CalendarEventImport[]) => {
    const stamp = Date.now();
    const result = mergeCalendarEventsIntoState(
      courses,
      unassignedAssignments,
      items,
      stamp
    );
    setCourses(result.nextCourses);
    setUnassignedAssignments(result.nextUnassigned);
    return {
      added: result.attributedAdded + result.unassignedAdded,
      updated: result.updated,
      attributedAdded: result.attributedAdded,
      unassignedAdded: result.unassignedAdded,
    };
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
    const normalizedCourseCode = normalizeCode(courseData.code);
    const sharedTarget = normalizeSharedCourseCode(normalizedCourseCode);
    const isCompletedCourse = courseData.status === "completed";

    const matchingUnassigned = isCompletedCourse
      ? []
      : unassignedAssignments.filter(
          (u) => normalizeSharedCourseCode(u.courseCode) === sharedTarget
        );

    const mergedAssignments =
      matchingUnassigned.length > 0
        ? mergeUnassignedIntoAssignments(
            courseData.assignments || [],
            matchingUnassigned,
            courseData.categories[0]?.id || ""
          )
        : courseData.assignments || [];

    const newCourse: Course = {
      ...courseData,
      code: normalizedCourseCode,
      status: courseData.status || "active",
      assignments: mergedAssignments,
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setCourses((prev) => [newCourse, ...prev]);

    if (matchingUnassigned.length > 0) {
      setUnassignedAssignments((prev) =>
        prev.filter((u) => normalizeSharedCourseCode(u.courseCode) !== sharedTarget)
      );
    }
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
        unassignedAssignments,
        updateUnassignedAssignment,
        deleteUnassignedAssignment,
        attributeUnassignedAssignment,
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