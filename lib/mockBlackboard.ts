export interface Course {
  id: string;
  code: string;
  name: string;
  instructor: string;
  schedule: string;
  grade: string | null;
  letterGrade: string | null;
}

// Simulates a GET request to Blackboard's external API
export async function fetchMockCourses(): Promise<Course[]> {
  // 800ms artificial delay to simulate network latency
  await new Promise((resolve) => setTimeout(resolve, 800));

  return [
    {
      id: "bb-course-1",
      code: "HE111",
      name: "Naval History",
      instructor: "Prof. J. Smith",
      schedule: "MWF 0800",
      grade: "92%",
      letterGrade: "A",
    },
    {
      id: "bb-course-2",
      code: "NL310",
      name: "Leadership & Ethics",
      instructor: "Capt. R. Vance",
      schedule: "TTh 1000",
      grade: null,
      letterGrade: null,
    },
    {
      id: "bb-course-3",
      code: "SY110",
      name: "Cyber Security I",
      instructor: "Cmdr. T. Hayes",
      schedule: "MWF 1300",
      grade: "88%",
      letterGrade: "B+",
    }
  ];
}

export interface Assignment {
  id: string;
  title: string;
  dueDate: string;
  status: "Pending" | "Submitted" | "Graded";
  score?: string;
}

export async function fetchCourseDetails(code: string) {
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 600));

  // Mock database lookup
  const courseDb: Record<string, any> = {
    "HE111": {
      name: "Naval History",
      instructor: "Prof. J. Smith",
      syllabus: "Focus on the First Barbary War, Derna expedition, and early naval doctrine.",
      assignments: [
        { id: "a1", title: "Derna Expedition Paper Draft", dueDate: "In 2 days", status: "Pending" },
        { id: "a2", title: "Midterm Exam", dueDate: "Past", status: "Graded", score: "33/40" }
      ]
    },
    "NL310": {
      name: "Leadership & Ethics",
      instructor: "Capt. R. Vance",
      syllabus: "Ethical decision making in combat and garrison environments.",
      assignments: [
        { id: "a3", title: "Reading Module 4 Reflection", dueDate: "In 4 days", status: "Pending" }
      ]
    }
  };

  return courseDb[code] || null;
}