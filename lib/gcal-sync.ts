import { Assignment, Course } from "@/lib/types";

export interface SyncResult {
  success: number;
  failed: number;
}

export async function syncCourseAssignmentsToCalendar(
  course: Course,
  assignmentsToSync: Assignment[]
): Promise<SyncResult> {
  let success = 0;
  let failed = 0;

  for (const assignment of assignmentsToSync) {
    try {
      const startDateTime = `${assignment.dueDate}T${assignment.dueTime || "23:59"}:00`;
      // Default duration: 30 minutes before due time
      const [hours, minutes] = (assignment.dueTime || "23:59").split(":").map(Number);
      const endHour = String(Math.max(0, hours - 1)).padStart(2, "0");
      const endDateTime = `${assignment.dueDate}T${endHour}:${String(minutes).padStart(2, "0")}:00`;

      const response = await fetch("/api/calendar/sync-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: `[${course.code}] ${assignment.title}`,
          description: `Due for ${course.name} (${course.code}). Points: ${assignment.pointsPossible}. Source: ${assignment.source || "Syllabus AI"}`,
          start_time: startDateTime,
          end_time: endDateTime,
          time_zone: "America/New_York",
        }),
      });

      if (response.ok) {
        success++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  return { success, failed };
}