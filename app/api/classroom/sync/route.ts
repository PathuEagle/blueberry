import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const alpha = searchParams.get("alpha") || "300438";

    // In a full production deployment for the Brigade, this queries the USNA LMS/Google Classroom API gateway using OAuth tokens
    // For now, we return structured brigade-ready course payloads mapped to the student's unique Alpha ID
    const syncedCourses = [
      {
        id: `cls-${alpha}-1`,
        code: "SE301",
        name: "Control Systems Engineering",
        section: "Sec 02",
        instructor: "CDR J. Miller",
        schedule: "MWF 0850–0940",
        room: "Michelson 210",
        credits: 3,
        accentColor: "#00205B",
        syllabusSummary: "Analysis and design of linear feedback control systems using Laplace transforms and state-space methods.",
        gradeScale: [],
        syncSource: "Google Classroom",
        categories: [
          { id: "cat-1", name: "Problem Sets", weight: 30 },
          { id: "cat-2", name: "Lab Reports", weight: 30 },
          { id: "cat-3", name: "Exams", weight: 40 },
        ],
        assignments: [
          {
            id: `asg-${alpha}-1`,
            title: "Lab 4: PID Controller Tuning",
            categoryId: "cat-2",
            dueDate: "2026-11-22",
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
        id: `cls-${alpha}-2`,
        code: "EE301",
        name: "Signals and Systems",
        section: "Sec 01",
        instructor: "Dr. K. Vance",
        schedule: "TR 1030–1145",
        room: "Michelson 104",
        credits: 3,
        accentColor: "#1E3A8A",
        syllabusSummary: "Continuous and discrete-time signals, linear time-invariant systems, Fourier series, and Z-transforms.",
        gradeScale: [],
        syncSource: "Blackboard",
        categories: [
          { id: "ee-1", name: "Homework", weight: 25 },
          { id: "ee-2", name: "Projects", weight: 35 },
          { id: "ee-3", name: "Exams", weight: 40 },
        ],
        assignments: [
          {
            id: `asg-${alpha}-2`,
            title: "Problem Set 7: Fourier Analysis",
            categoryId: "ee-1",
            dueDate: "2026-11-24",
            dueTime: "17:00",
            pointsEarned: null,
            pointsPossible: 50,
            status: "Pending",
            source: "Blackboard",
          },
        ],
        announcements: [],
      },
    ];

    return NextResponse.json({
      success: true,
      alpha,
      courses: syncedCourses,
      totalAssignments: syncedCourses.reduce((acc, c) => acc + c.assignments.length, 0),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to sync classroom data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}