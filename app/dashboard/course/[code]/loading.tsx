export default function CourseLoading() {
  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50/60 p-6 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 rounded-lg"></div>
        <div className="h-48 rounded-2xl bg-slate-200"></div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 h-64 bg-slate-200 rounded-xl"></div>
          <div className="lg:col-span-8 h-64 bg-slate-200 rounded-xl"></div>
        </div>
      </div>
    </main>
  );
}