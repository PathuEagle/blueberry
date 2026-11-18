"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Course, Assignment, GradeCategory, GradeScaleEntry, DEFAULT_GRADE_SCALE, UserProfile } from "./types";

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
    credits?: number
  ) => void;
  addNewCourse: (course: Omit<Course, "id">) => void;
  updateCourseMetadata: (courseCode: string, updates: { name?: string; credits?: number; gradeScale?: GradeScaleEntry[] }) => void;
}

const INITIAL_COURSES: Course[] = [];

const BlueberryContext = createContext<BlueberryContextType | undefined>(undefined);

export function BlueberryProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => {
    if (typeof window !== "undefined") {
      const savedUser = localStorage.getItem("blueberry_user");
      if (savedUser) {
        try { return JSON.parse(savedUser); } catch { return null; }
      }
    }
    // Default active session for Pavan Bengeri
    return {
      email: "m300438@usna.edu",
      name: "Pavan Bengeri",
      alpha: "300438",
      company: "21rd Company",
    };
  });

  const [username, setUsername] = useState("Pavan Bengeri");
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);

  // Load user-specific courses when session changes
  useEffect(() => {
    if (user) {
      localStorage.setItem("blueberry_user", JSON.stringify(user));
      setUsername(user.name);
      const saved = localStorage.getItem(`blueberry_courses_v2_${user.alpha}`);
      if (saved) {
        try {
          setCourses(JSON.parse(saved));
        } catch (e) {
          console.error("Failed to parse saved courses", e);
        }
      } else {
        setCourses(INITIAL_COURSES);
      }
    } else {
      localStorage.removeItem("blueberry_user");
      setCourses([]);
    }
  }, [user]);

  // Save courses per user Alpha
  useEffect(() => {
    if (user) {
      localStorage.setItem(`blueberry_courses_v2_${user.alpha}`, JSON.stringify(courses));
    }
  }, [courses, user]);

  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith("@usna.edu") && !cleanEmail.endsWith("@midn.usna.edu")) {
      return { success: false, error: "Please enter a valid USNA email address (e.g. mXXXXXX@usna.edu)." };
    }
    if (!password || password.length < 4) {
      return { success: false, error: "Invalid password." };
    }

    const match = cleanEmail.match(/m?(\d{6})/);
    const alpha = match ? match[1] : "300438";
    const name = cleanEmail.includes("pavan") ? "Pavan Bengeri" : "Midshipman";

    const profile: UserProfile = {
      email: cleanEmail,
      name,
      alpha,
      token: `usna-auth-${Date.now()}`,
    };

    setUser(profile);
    return { success: true };
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("blueberry_user");
  };

  const updateAssignment = (courseCode: string, assignmentId: string, updates: Partial<Assignment>) => {
    setCourses((prev) =>
      prev.map((c) => {
        if (c.code.toUpperCase() === courseCode.toUpperCase()) {
          return {
            ...c,
            assignments: c.assignments.map((a) => (a.id === assignmentId ? { ...a, ...updates } : a)),
          };
        }
        return c;
      })
    );
  };

  const addAssignment = (courseCode: string, assignmentData: Omit<Assignment, "id">) => {
    const newId = `asg-custom-${Date.now()}`;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.code.toUpperCase() === courseCode.toUpperCase()) {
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
    setCourses((prev) =>
      prev.map((c) => {
        if (c.code.toUpperCase() === courseCode.toUpperCase()) {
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
    const newAnn = {
      id: `ann-${Date.now()}`,
      author: username,
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      content,
    };
    setCourses((prev) =>
      prev.map((c) => {
        if (c.code.toUpperCase() === courseCode.toUpperCase()) {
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
    credits?: number
  ) => {
    const stamp = Date.now();
    const mappedAssignments: Assignment[] = assignments.map((a, idx) => ({
      ...a,
      id: `sy-imported-${stamp}-${idx}`,
    }));

    setCourses((prev) => {
      const existingIdx = prev.findIndex((c) => c.code.toUpperCase() === courseCode.toUpperCase());
      if (existingIdx >= 0) {
        const target = prev[existingIdx];
        const updatedCourse: Course = {
          ...target,
          name: newCourseName || target.name,
          credits: credits !== undefined ? credits : target.credits,
          categories: categories.length > 0 ? categories : target.categories,
          gradeScale: gradeScale && gradeScale.length > 0 ? gradeScale : target.gradeScale,
          assignments: [...mappedAssignments, ...target.assignments.filter((a) => a.source !== "Syllabus AI")],
          syncSource: "Syllabus AI",
        };
        const copy = [...prev];
        copy[existingIdx] = updatedCourse;
        return copy;
      } else {
        const newCourse: Course = {
          id: `course-${stamp}`,
          code: courseCode.toUpperCase(),
          name: newCourseName || courseCode.toUpperCase(),
          section: "Sec 01",
          instructor: "Faculty",
          schedule: "TBA",
          room: "TBA",
          credits: credits || 3,
          accentColor: "#00205B",
          gradeScale: gradeScale && gradeScale.length > 0 ? gradeScale : DEFAULT_GRADE_SCALE,
          categories: categories.length > 0 ? categories : [{ id: `cat-${stamp}-1`, name: "Coursework", weight: 100 }],
          assignments: mappedAssignments,
          announcements: [],
          syncSource: "Syllabus AI",
        };
        return [newCourse, ...prev];
      }
    });
  };

  const addNewCourse = (courseData: Omit<Course, "id">) => {
    const newCourse: Course = {
      ...courseData,
      id: `course-${Date.now()}`,
    };
    setCourses((prev) => [newCourse, ...prev]);
  };

  const updateCourseMetadata = (
    courseCode: string,
    updates: { name?: string; credits?: number; gradeScale?: GradeScaleEntry[] }
  ) => {
    setCourses((prev) =>
      prev.map((c) => (c.code.toUpperCase() === courseCode.toUpperCase() ? { ...c, ...updates } : c))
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