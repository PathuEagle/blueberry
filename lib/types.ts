export interface GradeScaleEntry {
  letter: string;
  minPercent: number;
  qpr: number;
}

export interface UserProfile {
  id?: string;
  email: string;
  name: string;
  alpha: string; // e.g., "300438"
  company?: string;
  major?: string;
  classYear?: string;
  avatarUrl?: string;
  token?: string;
}

export interface CoursePolicy {
  latePolicy?: string;
  attendancePolicy?: string;
  dropPolicy?: string;
  sourceQuote?: string;
}

export const DEFAULT_GRADE_SCALE: GradeScaleEntry[] = [
  { letter: "A", minPercent: 93, qpr: 4.0 },
  { letter: "A-", minPercent: 90, qpr: 3.7 },
  { letter: "B+", minPercent: 87, qpr: 3.4 },
  { letter: "B", minPercent: 83, qpr: 3.0 },
  { letter: "B-", minPercent: 80, qpr: 2.7 },
  { letter: "C+", minPercent: 77, qpr: 2.4 },
  { letter: "C", minPercent: 73, qpr: 2.0 },
  { letter: "C-", minPercent: 70, qpr: 1.7 },
  { letter: "D+", minPercent: 67, qpr: 1.4 },
  { letter: "D", minPercent: 63, qpr: 1.0 },
  { letter: "D-", minPercent: 60, qpr: 0.7 },
  { letter: "F", minPercent: 0, qpr: 0.0 },
];

export interface GradeCategory {
  id: string;
  name: string;
  weight: number; // percentage, e.g. 30 for 30%
}

export interface Assignment {
  id: string;
  title: string;
  categoryId: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM
  pointsEarned: number | null;
  pointsPossible: number;
  status: "Pending" | "Submitted" | "Graded";
  description?: string;
  source?: "Manual" | "Syllabus AI" | "Blackboard" | "Google Classroom";
  type?: "exam" | "quiz" | "lab" | "paper" | "homework" | "project" | "reading";
  sourceQuote?: string;
  sourcePage?: number;
  confidence?: "high" | "medium" | "low";
}

export interface UnassignedAssignment extends Assignment {
  courseCode: string; // Tag e.g. "SY110" or "GENERAL" — auto-attributed when course is created
}

export interface Announcement {
  id: string;
  author: string;
  date: string;
  content: string;
}

export interface Course {
  id: string;
  code: string; // e.g. "HE111"
  name: string; // e.g. "Naval History"
  section: string;
  instructor: string;
  instructorEmail?: string;
  officeLocation?: string;
  officeHours?: string;
  schedule: string;
  room: string;
  credits: number;
  accentColor: string; // hex color for card header
  status?: "active" | "completed";
  term?: string;
  finalLetter?: string;
  finalPercent?: number | null;
  syllabusSummary?: string;
  summary?: string;
  syllabusFileName?: string;
  policies?: CoursePolicy;
  categories: GradeCategory[];
  assignments: Assignment[];
  announcements: Announcement[];
  gradeScale: GradeScaleEntry[];
  syncSource?: "Manual" | "Blackboard" | "Google Classroom" | "Syllabus AI";
}

export interface CourseGradeResult {
  percentage: number | null;
  letter: string | null;
  qprPoints: number | null;
  categoryBreakdown: {
    category: GradeCategory;
    earned: number;
    possible: number;
    percentage: number | null;
  }[];
}

export function calculateCourseGrade(course: Course): CourseGradeResult {
  let totalWeightedScore = 0;
  let totalActiveWeight = 0;

  const categoryBreakdown = course.categories.map((cat) => {
    const catAssignments = course.assignments.filter(
      (a) => a.categoryId === cat.id && a.pointsEarned !== null
    );

    let earned = 0;
    let possible = 0;

    catAssignments.forEach((a) => {
      earned += a.pointsEarned ?? 0;
      possible += a.pointsPossible;
    });

    const percentage =
      possible > 0 ? Number(((earned / possible) * 100).toFixed(1)) : null;

    if (percentage !== null) {
      totalWeightedScore += percentage * (cat.weight / 100);
      totalActiveWeight += cat.weight;
    }

    return { category: cat, earned, possible, percentage };
  });

  if (totalActiveWeight === 0) {
    return { percentage: null, letter: null, qprPoints: null, categoryBreakdown };
  }

  // Normalize if active categories don't add up to 100%
  const finalPercentage = Number(
    ((totalWeightedScore / totalActiveWeight) * 100).toFixed(1)
  );

  const scale = [
    ...(course.gradeScale && course.gradeScale.length > 0
      ? course.gradeScale
      : DEFAULT_GRADE_SCALE),
  ].sort((a, b) => b.minPercent - a.minPercent);

  let matchedLetter = "F";
  let matchedQpr = 0.0;

  for (const entry of scale) {
    if (finalPercentage >= entry.minPercent) {
      matchedLetter = entry.letter;
      matchedQpr = entry.qpr;
      break;
    }
  }

  return {
    percentage: finalPercentage,
    letter: matchedLetter,
    qprPoints: matchedQpr,
    categoryBreakdown,
  };
}