"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Course,
  Assignment,
  GradeCategory,
  GradeScaleEntry,
  DEFAULT_GRADE_SCALE,
  UserProfile,
  CoursePolicy,
} from "./types";

export function normalizeAssignmentTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/#/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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
}

export interface CalendarEventImport {
  courseCode: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  description?: string;
  source: "Blackboard" | "Google Classroom";
}

interface BlueberryContextType {
  user: UserProfile | null;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  username: string;
  setUsername: (name: string) => void;
  courses: Course[];
  updateAssignment: (courseCode: string, assignmentId: string, updates: Partial<Assignment>) => void;
  addAssignment: (courseCode: string, assignment: Omit<Assignment, "id">) => void;
  deleteAssignment: (courseCode: string, assignmentId: string) => void;
  addAnnouncement: (courseCode: string, content: string) => void;
  importSyllabusData: (
    courseCode: string,
    categories: GradeCategory[],
    assignments: Omit<Assignment, "id">[],
    gradeScale?: GradeScaleEntry[],
    newCourseName?: string,
    credits?: number,
    metadata?: CourseMetadataUpdate
  ) => void;
  importCalendarEvents: (items: CalendarEventImport[]) => { added: number; updated: number };
  mergeGradebookAssignments: (
    courseCode: string,
    items: Omit<Assignment, "id">[],
    options?: { fillMissingGrades?: boolean }
  ) => { added: number; skipped: number; updated: number };
  addNewCourse: (course: Omit<Course, "id">) => void;
  updateCourseMetadata: (courseCode: string, updates: CourseMetadataUpdate) => void;
}

const INITIAL_COURSES: Course[] = [];

const AUTHORIZED_USERS: Record<
  string,
  { password: string; name: string; alpha: string; company?: string }
> = {
  "m300438@usna.edu": {
    password: "password123",
    name: "Pavan Bengeri",
    alpha: "300438",
    company: "21st Company",
  },
  "faculty@usna.edu": {
    password: "password123",
    name: "Faculty Member",
    alpha: "fac-001",
  },
};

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
        gradeScale: DEFAULT_GRADE_SCALE,
        categories: [{ id: `cat-ics-${stamp}-${idx}`, name: "Coursework", weight: 100 }],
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
  const [username, setUsername] = useState("");
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [coursesLoadedFor, setCoursesLoadedFor] = useState<string | null>(null);

  // Restore saved session on client mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const savedUser = localStorage.getItem("blueberry_user");
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem("blueberry_user");
      }
    }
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
      localStorage.setItem(`blueberry_courses_v2_${user.alpha}`, JSON.stringify(courses));
    }
  }, [courses, user, coursesLoadedFor]);

  const login = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail.endsWith("@usna.edu") && !cleanEmail.endsWith("@midn.usna.edu")) {
      return {
        success: false,
        error: "Please enter a valid USNA email address (e.g. mXXXXXX@usna.edu).",
      };
    }

    const account = AUTHORIZED_USERS[cleanEmail];
    if (!account || account.password !== password) {
      return { success: false, error: "Invalid email or password." };
    }

    const profile: UserProfile = {
      email: cleanEmail,
      name: account.name,
      alpha: account.alpha,
      company: account.company,
      token: `usna-auth-${Date.now()}`,
    };

    localStorage.setItem("blueberry_user", JSON.stringify(profile));
    setUser(profile);
    return { success: true };
  };

  const logout = () => {
    localStorage.removeItem("blueberry_user");
    setUser(null);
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

  const addAssignment = (courseCode: string, assignmentData: Omit<Assignment, "id">) => {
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

  const addAnnouncement = (courseCode: string, content: string) => {
    const target = normalizeCode(courseCode);
    const newAnn = {
      id: `ann-${Date.now()}`,
      author: username,
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      content,
    };
    setCourses((prev) =>
      prev.map((c) => {
        if (normalizeCode(c.code) === target) {
          return { ...c, announcements: [newAnn, ...c.announcements] };
        }
        return c;
      })
    );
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
      const existingIdx = prev.findIndex((c) => normalizeCode(c.code) === targetCode);
      if (existingIdx >= 0) {
        const target = prev[existingIdx];
        const updatedCourse: Course = {
          ...target,
          ...cleanMeta,
          name: newCourseName || cleanMeta.name || target.name,
          credits: credits !== undefined ? credits : cleanMeta.credits ?? target.credits,
          categories: categories.length > 0 ? categories : target.categories,
          gradeScale: gradeScale && gradeScale.length > 0 ? gradeScale : target.gradeScale,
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
          gradeScale: gradeScale && gradeScale.length > 0 ? gradeScale : DEFAULT_GRADE_SCALE,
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
    setCourses((prev) => mergeCalendarEventsIntoCourses(prev, items, stamp).nextCourses);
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
              if (fillMissing && current.pointsEarned === null && item.pointsEarned !== null) {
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
    return { added: preview.added, skipped: preview.skipped, updated: preview.updated };
  };

  const addNewCourse = (courseData: Omit<Course, "id">) => {
    const newCourse: Course = {
      ...courseData,
      code: normalizeCode(courseData.code),
      id: `course-${Date.now()}`,
    };
    setCourses((prev) => [newCourse, ...prev]);
  };

  const updateCourseMetadata = (courseCode: string, updates: CourseMetadataUpdate) => {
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

  return (
    <BlueberryContext.Provider
      value={{
        user,
        login,
        logout,
        username,
        setUsername,
        courses,
        updateAssignment,
        addAssignment,
        deleteAssignment,
        addAnnouncement,
        importSyllabusData,
        importCalendarEvents,
        mergeGradebookAssignments,
        addNewCourse,
        updateCourseMetadata,
      }}
    >
      {children}
    </BlueberryContext.Provider>
  );
}

export function useBlueberry() {
  const context = useContext(BlueberryContext);
  if (!context) throw new Error("useBlueberry must be used within a BlueberryProvider");
  return context;
}