"use client";

import { Course } from "@/lib/types";
import { Calendar, Clock, MapPin } from "lucide-react";

interface MasterScheduleProps {
  courses: Course[];
}

export default function MasterSchedule({ courses }: MasterScheduleProps) {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Master Academic Schedule</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Weekly meeting times and room assignments for your enrolled courses.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {days.map((day) => {
          // Filter courses meeting on this day based on schedule string
          const dayCourses = courses.filter((c) => {
            if (!c.schedule) return false;
            const sched = c.schedule.toUpperCase();
            if (day === "Monday" && (sched.includes("MWF") || sched.includes("M"))) return true;
            if (day === "Tuesday" && (sched.includes("TR") || sched.includes("T"))) return true;
            if (day === "Wednesday" && (sched.includes("MWF") || sched.includes("W"))) return true;
            if (day === "Thursday" && (sched.includes("TR") || sched.includes("R"))) return true;
            if (day === "Friday" && (sched.includes("MWF") || sched.includes("F"))) return true;
            return false;
          });

          return (
            <div key={day} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="border-b border-slate-100 pb-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#00205B]">{day}</h3>
              </div>

              {dayCourses.length > 0 ? (
                <div className="space-y-3">
                  {dayCourses.map((course) => (
                    <div
                      key={course.id}
                      className="rounded-xl p-3 border-l-4 bg-slate-50 text-left transition hover:bg-slate-100/80"
                      style={{ borderLeftColor: course.accentColor || "#00205B" }}
                    >
                      <p className="text-xs font-bold text-slate-900">{course.code}</p>
                      <p className="text-[11px] font-medium text-slate-600 truncate">{course.name}</p>
                      <div className="mt-2 space-y-1 text-[10px] text-slate-500">
                        <p className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {course.schedule}
                        </p>
                        <p className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {course.room}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center">
                  <p className="text-xs text-slate-400">No classes scheduled</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}