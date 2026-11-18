"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Announcement, Assignment, Course, GradeCategory } from "./types";

const STORAGE_KEY = "blueberry_workspace_v1";

export const INITIAL_COURSES: Course[] = [
  {
    id: "course-he111",
    code: "HE111",
    name: "Naval History",
    section: "Sec 1002",
    instructor: "Prof. J. Smith",
    room: "Sampson 204",
    schedule: "MWF 0755–0845",
    credits: 3,
    accentColor: "#00205B",
    syllabusSummary:
      "Examines American naval heritage from the Age of Sail through early expeditionary operations, including the First Barbary War and the Derna campaign.",
    categories: [
      { id: "he-exams", name: "Exams", weight: 40 },
      { id: "he-papers", name: "Research Papers", weight: 35 },
      { id: "he-quizzes", name: "Reading Quizzes", weight: 15 },
      { id: "he-part", name: "Participation", weight: 10 },
    ],
    assignments: [
      {
        id: "he-a1",
        title: "First Barbary War Source Quiz",
        categoryId: "he-quizzes",
        dueDate: "2026-10-05",
        dueTime: "07:55",
        pointsEarned: 19,
        pointsPossible: 20,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "he-a2",
        title: "Midterm Examination",
        categoryId: "he-exams",
        dueDate: "2026-10-21",
        dueTime: "07:55",
        pointsEarned: 33,
        pointsPossible: 40,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "he-a3",
        title: "Primary Source Analysis Memo",
        categoryId: "he-papers",
        dueDate: "2026-11-04",
        dueTime: "23:59",
        pointsEarned: 96,
        pointsPossible: 100,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "he-a4",
        title: "William Eaton & Derna Expedition Paper (Final)",
        categoryId: "he-papers",
        dueDate: "2026-11-23",
        dueTime: "23:59",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        description: "15-page research paper with primary and secondary source citations.",
        source: "Blackboard",
      },
      {
        id: "he-a5",
        title: "Final Examination",
        categoryId: "he-exams",
        dueDate: "2026-12-14",
        dueTime: "08:00",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        source: "Blackboard",
      },
    ],
    announcements: [
      {
        id: "he-ann-1",
        author: "Prof. J. Smith",
        date: "Nov 16, 2026",
        content:
          "Office hours are extended Thursday 1330–1530 in Sampson 204 for anyone reviewing final Derna paper drafts.",
      },
    ],
  },
  {
    id: "course-sy110",
    code: "SY110",
    name: "Cyber Security I",
    section: "Sec 3004",
    instructor: "CDR T. Hayes",
    room: "Hopper 312",
    schedule: "MWF 1330–1420",
    credits: 3,
    accentColor: "#0F4C81",
    syllabusSummary:
      "Foundations of computing systems, Linux administration, network reconnaissance, vulnerability analysis, and defensive security.",
    categories: [
      { id: "sy-labs", name: "Labs", weight: 40 },
      { id: "sy-exams", name: "Exams", weight: 40 },
      { id: "sy-hw", name: "Homework", weight: 20 },
    ],
    assignments: [
      {
        id: "sy-a1",
        title: "Lab 10: Packet Capture & Wireshark",
        categoryId: "sy-labs",
        dueDate: "2026-11-05",
        dueTime: "23:59",
        pointsEarned: 48,
        pointsPossible: 50,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "sy-a2",
        title: "Lab 11: Linux Exploitation & Persistence",
        categoryId: "sy-labs",
        dueDate: "2026-11-12",
        dueTime: "23:59",
        pointsEarned: 47,
        pointsPossible: 50,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "sy-a3",
        title: "6-Week Practicum Exam",
        categoryId: "sy-exams",
        dueDate: "2026-10-16",
        dueTime: "13:30",
        pointsEarned: 84,
        pointsPossible: 100,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "sy-a4",
        title: "Lab 12: Firewall Rules & Hardening",
        categoryId: "sy-labs",
        dueDate: "2026-11-20",
        dueTime: "23:59",
        pointsEarned: null,
        pointsPossible: 50,
        status: "Pending",
        source: "Blackboard",
      },
    ],
    announcements: [
      {
        id: "sy-ann-1",
        author: "CDR T. Hayes",
        date: "Nov 17, 2026",
        content:
          "VM snapshots for Lab 12 are live on the Hopper cyber range. Test your SSH keys before Friday.",
      },
    ],
  },
  {
    id: "course-nl310",
    code: "NL310",
    name: "Leadership & Ethics",
    section: "Sec 2001",
    instructor: "CAPT R. Vance",
    room: "Luce 108",
    schedule: "TR 0955–1110",
    credits: 3,
    accentColor: "#1E3A5F",
    syllabusSummary:
      "Case-study examination of command responsibility, moral reasoning, and organizational leadership in naval operations.",
    categories: [
      { id: "nl-cases", name: "Case Analyses", weight: 45 },
      { id: "nl-exams", name: "Exams", weight: 35 },
      { id: "nl-briefs", name: "Oral Briefs", weight: 20 },
    ],
    assignments: [
      {
        id: "nl-a1",
        title: "Case Study 1: Command Decision Making",
        categoryId: "nl-cases",
        dueDate: "2026-10-14",
        dueTime: "09:55",
        pointsEarned: 91,
        pointsPossible: 100,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "nl-a2",
        title: "Module 4 Ethical Reflection",
        categoryId: "nl-cases",
        dueDate: "2026-11-24",
        dueTime: "09:55",
        pointsEarned: null,
        pointsPossible: 100,
        status: "Pending",
        source: "Blackboard",
      },
      {
        id: "nl-a3",
        title: "Company Leadership Oral Brief",
        categoryId: "nl-briefs",
        dueDate: "2026-12-03",
        dueTime: "09:55",
        pointsEarned: null,
        pointsPossible: 50,
        status: "Pending",
        source: "Blackboard",
      },
    ],
    announcements: [
      {
        id: "nl-ann-1",
        author: "CAPT R. Vance",
        date: "Nov 15, 2026",
        content:
          "Bring hard copies of your Module 4 case brief outline to Tuesday's seminar.",
      },
    ],
  },
  {
    id: "course-sm221",
    code: "SM221",
    name: "Calculus III",
    section: "Sec 4001",
    instructor: "Prof. M. Alvarez",
    room: "Chauvenet 115",
    schedule: "MTWF 1055–1145",
    credits: 4,
    accentColor: "#334155",
    syllabusSummary:
      "Multivariable calculus including vector-valued functions, partial derivatives, multiple integrals, and vector fields.",
    categories: [
      { id: "sm-exams", name: "Unit Exams", weight: 50 },
      { id: "sm-final", name: "Final Exam", weight: 30 },
      { id: "sm-webassign", name: "WebAssign HW", weight: 20 },
    ],
    assignments: [
      {
        id: "sm-a1",
        title: "Unit 1 Exam: Vectors & Geometry",
        categoryId: "sm-exams",
        dueDate: "2026-09-25",
        dueTime: "10:55",
        pointsEarned: 88,
        pointsPossible: 100,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "sm-a2",
        title: "Unit 2 Exam: Partial Derivatives",
        categoryId: "sm-exams",
        dueDate: "2026-10-30",
        dueTime: "10:55",
        pointsEarned: 94,
        pointsPossible: 100,
        status: "Graded",
        source: "Blackboard",
      },
      {
        id: "sm-a3",
        title: "WebAssign Set 11: Triple Integrals",
        categoryId: "sm-webassign",
        dueDate: "2026-11-20",
        dueTime: "23:59",
        pointsEarned: null,
        pointsPossible: 25,
        status: "Pending",
        source: "Blackboard",
      },
    ],
    announcements: [],
  },
];

interface BlueberryContextType {
  courses: Course[];
  username: string;
  setUsername: (name: string) => void;
  addAssignment: (courseCode: string, assignment: Omit<Assignment, "id">) => void;
  updateAssignment: (
    courseCode: string,
    assignmentId: string,
    updates: Partial<Assignment>
  ) => void;
  deleteAssignment: (courseCode: string, assignmentId: string) => void;
  importSyllabusData: (
    courseCode: string,
    categories: GradeCategory[],
    assignments: Omit<Assignment, "id">[]
  ) => void;
  addAnnouncement: (courseCode: string, content: string, author?: string) => void;
  resetData: () => void;
}

const BlueberryContext = createContext<BlueberryContextType | null>(null);

export function BlueberryProvider({ children }: { children: React.ReactNode }) {
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [username, setUsername] = useState<string>("m300438");
  const isHydrated = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.courses) && parsed.courses.length > 0) {
          setCourses(parsed.courses);
        }
        if (typeof parsed.username === "string" && parsed.username) {
          setUsername(parsed.username);
        }
      }
    } catch {
      // Ignore malformed storage
    } finally {
      isHydrated.current = true;
    }
  }, []);

  useEffect(() => {
    if (!isHydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses, username }));
    } catch {
      // Ignore storage quota errors
    }
  }, [courses, username]);

  const addAssignment = (courseCode: string, assignment: Omit<Assignment, "id">) => {
    setCourses((prev) =>
      prev.map((c) =>
        c.code === courseCode
          ? {
              ...c,
              assignments: [
                ...c.assignments,
                { ...assignment, id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
              ],
            }
          : c
      )
    );
  };

  const updateAssignment = (
    courseCode: string,
    assignmentId: string,
    updates: Partial<Assignment>
  ) => {
    setCourses((prev) =>
      prev.map((c) =>
        c.code === courseCode
          ? {
              ...c,
              assignments: c.assignments.map((a) =>
                a.id === assignmentId ? { ...a, ...updates } : a
              ),
            }
          : c
      )
    );
  };

  const deleteAssignment = (courseCode: string, assignmentId: string) => {
    setCourses((prev) =>
      prev.map((c) =>
        c.code === courseCode
          ? { ...c, assignments: c.assignments.filter((a) => a.id !== assignmentId) }
          : c
      )
    );
  };

  const importSyllabusData = (
    courseCode: string,
    categories: GradeCategory[],
    assignments: Omit<Assignment, "id">[]
  ) => {
    setCourses((prev) =>
      prev.map((c) => {
        if (c.code !== courseCode) return c;
        const newAssignments: Assignment[] = assignments.map((a, idx) => ({
          ...a,
          id: `syl-${Date.now()}-${idx}`,
          source: "Syllabus AI",
        }));
        return {
          ...c,
          categories: categories.length > 0 ? categories : c.categories,
          assignments: [...c.assignments, ...newAssignments],
        };
      })
    );
  };

  const addAnnouncement = (
    courseCode: string,
    content: string,
    author = "MIDN P. Bengeri"
  ) => {
    const newPost: Announcement = {
      id: `ann-${Date.now()}`,
      author,
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      content,
    };
    setCourses((prev) =>
      prev.map((c) =>
        c.code === courseCode
          ? { ...c, announcements: [newPost, ...c.announcements] }
          : c
      )
    );
  };

  const resetData = () => {
    setCourses(INITIAL_COURSES);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <BlueberryContext.Provider
      value={{
        courses,
        username,
        setUsername,
        addAssignment,
        updateAssignment,
        deleteAssignment,
        importSyllabusData,
        addAnnouncement,
        resetData,
      }}
    >
      {children}
    </BlueberryContext.Provider>
  );
}

export function useBlueberry() {
  const ctx = useContext(BlueberryContext);
  if (!ctx) {
    throw new Error("useBlueberry must be used inside a BlueberryProvider");
  }
  return ctx;
}