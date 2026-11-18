"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Course, Assignment, GradeCategory, GradeScaleEntry, DEFAULT_GRADE_SCALE } from "./types";

interface BlueberryContextType {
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

const INITIAL_COURSES: Course[] = [
  {
    id: "c-1",
    code: "HE111",
    name: "Naval History",
    section: "Sec 1002",
    instructor: "Prof. J. Smith",
    schedule: "MWF 0755–0845",
    room: "Sampson 204",
    credits: 3,
    accentColor: "#00205B",
    syllabusSummary: "Comprehensive study of naval warfare history from ancient maritime empires to modern carrier strike groups.",
    gradeScale: DEFAULT_GRADE_SCALE,
    syncSource: "Manual",
    categories: [
      { id: "cat-1", name: "Exams", weight: 40 },
      { id: "cat-2", name: "Papers", weight: 35 },
      { id: "cat-3", name: "Quizzes", weight: 15 },
      { id: "cat-4", name: "Participation", weight: 10 },
    ],
    assignments: [
      {
        id: "asg-1",
        title: "Derna Expedition Research Paper",
        categoryId: "cat-2",
        dueDate: "2026-11-20",
        dueTime: "23:59",
        pointsEarned: 92,
        pointsPossible: 100,
        status: "Graded",
        source: "Manual",
      },
      {
        id: "asg-2",
        title: "Midshipman Tactical Brief",
        categoryId: "cat-1",
        dueDate: "2026-11-28",
        dueTime: "17:00",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        source: "Manual",
      },
    ],
    announcements: [
      {
        id: "ann-1",
        author: "Prof. J. Smith",
        date: "Nov 15, 2026",
        content: "Review chapters 8 through 12 for the upcoming tactical brief exam.",
      },
    ],
  },
  {
    id: "c-2",
    code: "SY110",
    name: "Cybersecurity I",
    section: "Sec 204",
    instructor: "CDR M. Davis",
    schedule: "TR 0900–1015",
    room: "Hopper Hall 312",
    credits: 3,
    accentColor: "#1E3A8A",
    syllabusSummary: "Foundational networking, packet analysis, Linux command-line defense, and exploit mitigation.",
    gradeScale: DEFAULT_GRADE_SCALE,
    syncSource: "Google Classroom",
    categories: [
      { id: "sy-1", name: "Labs", weight: 50 },
      { id: "sy-2", name: "CTF Challenges", weight: 30 },
      { id: "sy-3", name: "Final Exam", weight: 20 },
    ],
    assignments: [
      {
        id: "sy-asg-1",
        title: "Lab 11: Network Recon & Nmap",
        categoryId: "sy-1",
        dueDate: "2026-11-22",
        dueTime: "23:59",
        pointsEarned: 95,
        pointsPossible: 100,
        status: "Graded",
        source: "Google Classroom",
      },
      {
        id: "sy-asg-2",
        title: "CTF Capture: Buffer Overflow",
        categoryId: "sy-2",
        dueDate: "2026-12-02",
        dueTime: "23:59",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        source: "Google Classroom",
      },
    ],
    announcements: [],
  },
  {
    id: "c-3",
    code: "NL310",
    name: "Naval Leadership",
    section: "Sec 03",
    instructor: "CAPT R. Vance",
    schedule: "MWF 1100–1150",
    room: "Bancroft Hall 1420",
    credits: 2,
    accentColor: "#0F172A",
    syllabusSummary: "Ethics, character development, and junior officer command responsibilities in the Fleet.",
    gradeScale: DEFAULT_GRADE_SCALE,
    syncSource: "Blackboard",
    categories: [
      { id: "nl-1", name: "Case Studies", weight: 50 },
      { id: "nl-2", name: "Command Essay", weight: 30 },
      { id: "nl-3", name: "Class Standing", weight: 20 },
    ],
    assignments: [
      {
        id: "nl-asg-1",
        title: "Ethical Dilemma Memo",
        categoryId: "nl-1",
        dueDate: "2026-11-25",
        dueTime: "16:00",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        source: "Blackboard",
      },
    ],
    announcements: [],
  },
  {
    id: "c-4",
    code: "SM221",
    name: "Calculus III",
    section: "Sec 41",
    instructor: "Dr. A. Turing",
    schedule: "TR 1300–1415",
    room: "Chauvenet Hall 208",
    credits: 4,
    accentColor: "#334155",
    syllabusSummary: "Multivariable calculus, vector-valued functions, partial derivatives, and multiple integrals.",
    gradeScale: DEFAULT_GRADE_SCALE,
    syncSource: "Google Classroom",
    categories: [
      { id: "sm-1", name: "Problem Sets", weight: 30 },
      { id: "sm-2", name: "Midterms", weight: 40 },
      { id: "sm-3", name: "Final Exam", weight: 30 },
    ],
    assignments: [
      {
        id: "sm-asg-1",
        title: "Problem Set 8: Stokes Theorem",
        categoryId: "sm-1",
        dueDate: "2026-11-19",
        dueTime: "23:59",
        pointsEarned: 88,
        pointsPossible: 100,
        status: "Graded",
        source: "Google Classroom",
      },
    ],
    announcements: [],
  },
];

const BlueberryContext = createContext<BlueberryContextType | undefined>(undefined);

export function BlueberryProvider({ children }: { children: React.ReactNode }) {
  const [username, setUsername] = useState("Pavan Bengeri");
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);

  useEffect(() => {
    const saved = localStorage.getItem("blueberry_courses_v2");
    if (saved) {
      try {
        setCourses(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved courses", e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("blueberry_courses_v2", JSON.stringify(courses));
  }, [courses]);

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
        // Update existing course with new categories, scale, assignments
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
        // Create new course from syllabus upload!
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