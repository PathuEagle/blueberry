import Link from "next/link";
import { fetchCourseDetails } from "@/lib/mockBlackboard";

export default async function CoursePage({ params }: { params: { code: string } }) {
  const course = await fetchCourseDetails(params.code);

  if (!course) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold">Course Not Found</h1>
        <Link href="/dashboard" className="text-blue-600 hover:underline mt-4">Return to Dashboard</Link>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        
        {/* Navigation Breadcrumb */}
        <Link href="/dashboard" className="text-sm font-semibold text-[#00205B] hover:underline mb-6 inline-block">
          &larr; Back to Dashboard
        </Link>

        {/* Course Header */}
        <header className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-8 flex justify-between items-center">
          <div>
            <span className="bg-blue-100 text-blue-800 text-sm font-bold px-3 py-1 rounded mb-2 inline-block">
              {params.code}
            </span>
            <h1 className="text-3xl font-bold text-slate-900">{course.name}</h1>
            <p className="text-slate-500 mt-1">{course.instructor}</p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Syllabus Section */}
          <section className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm h-fit">
            <h2 className="text-xl font-semibold text-slate-800 border-b pb-2 mb-4">Course Overview</h2>
            <p className="text-slate-600 leading-relaxed">{course.syllabus}</p>
          </section>

          {/* Assignments Section */}
          <aside className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 border-b pb-2 mb-4">Assignments</h2>
            <ul className="space-y-4">
              {course.assignments.map((assignment: any) => (
                <li key={assignment.id} className="p-3 border rounded-lg bg-slate-50">
                  <p className="font-semibold text-sm text-slate-800">{assignment.title}</p>
                  <div className="flex justify-between items-center mt-2">
                    <span className="text-xs text-slate-500">{assignment.dueDate}</span>
                    <span className={`text-xs font-bold px-2 py-1 rounded ${
                      assignment.status === 'Graded' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {assignment.score ? assignment.score : assignment.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </main>
  );
}