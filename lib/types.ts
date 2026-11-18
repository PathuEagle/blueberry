export interface GradeCategory {
  id: string;
  name: string;
  weight: number; // Percentage, e.g. 30 for 30%
}

export interface Assignment {
  id: string;
  title: string;
  categoryId: string;
  dueDate: string; // ISO date string: "2026-11-22"
  dueTime?: string; // e.g. "23:59"
  pointsEarned: number | null;
  pointsPossible: number;
  status: "Pending" | "Submitted" | "Graded";
  description?: string;
  source?: "Blackboard" | "Syllabus AI" | "Manual";
}

export interface Announcement {
  id: string;
  author: string;
  date: string;
  content: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  section: string;
  instructor: string;
  room: string;
  schedule: string;
  credits: number;
  accentColor: string;
  syllabusSummary: string;
  categories: GradeCategory[];
  assignments: Assignment[];
  announcements: Announcement[];
}

export interface CalculatedGrade {
  percentage: number | null;
  letter: string | null;
  qprPoints: number | null;
  categoryBreakdown: {
    category: GradeCategory;
    earned: number;
    possible: number;
    percentage: number | null;
    gradedCount: number;
  }[];
}

export function percentageToLetter(pct: number): { letter: string; qpr: number } {
  if (pct >= 90) return { letter: "A", qpr: 4.0 };
  if (pct >= 80) return { letter: "B", qpr: 3.0 };
  if (pct >= 70) return { letter: "C", qpr: 2.0 };
  if (pct >= 60) return { letter: "D", qpr: 1.0 };
  return { letter: "F", qpr: 0.0 };
}

export function calculateCourseGrade(course: Course): CalculatedGrade {
  let weightedSum = 0;
  let activeWeightTotal = 0;

  const categoryBreakdown = course.categories.map((category) => {
    const graded = course.assignments.filter(
      (a) =>
        a.categoryId === category.id &&
        a.pointsEarned !== null &&
        a.pointsPossible > 0
    );

    const earned = graded.reduce((sum, a) => sum + (a.pointsEarned ?? 0), 0);
    const possible = graded.reduce((sum, a) => sum + a.pointsPossible, 0);

    if (possible > 0) {
      const pct = (earned / possible) * 100;
      weightedSum += pct * category.weight;
      activeWeightTotal += category.weight;
      return {
        category,
        earned,
        possible,
        percentage: Number(pct.toFixed(1)),
        gradedCount: graded.length,
      };
    }

    return {
      category,
      earned: 0,
      possible: 0,
      percentage: null,
      gradedCount: 0,
    };
  });

  if (activeWeightTotal === 0) {
    return {
      percentage: null,
      letter: null,
      qprPoints: null,
      categoryBreakdown,
    };
  }

  const finalPct = Number((weightedSum / activeWeightTotal).toFixed(1));
  const { letter, qpr } = percentageToLetter(finalPct);

  return {
    percentage: finalPct,
    letter,
    qprPoints: qpr,
    categoryBreakdown,
  };
}