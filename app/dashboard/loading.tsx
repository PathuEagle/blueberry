export default function DashboardLoading() {
  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto animate-pulse">
        
        {/* Skeleton Header */}
        <header className="mb-8 flex justify-between items-end">
          <div>
            <div className="h-8 w-64 bg-slate-200 rounded mb-2"></div>
            <div className="h-4 w-40 bg-slate-200 rounded"></div>
          </div>
          <div className="text-right space-y-2">
            <div className="h-4 w-32 bg-slate-200 rounded ml-auto"></div>
            <div className="h-3 w-24 bg-slate-200 rounded ml-auto"></div>
          </div>
        </header>

        {/* Skeleton Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Skeleton Course Cards */}
          <section className="lg:col-span-2 space-y-6">
            <div className="h-6 w-32 bg-slate-200 rounded border-b pb-2 mb-4"></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm h-32">
                  <div className="flex justify-between mb-4">
                    <div className="h-5 w-12 bg-slate-200 rounded"></div>
                    <div className="h-5 w-16 bg-slate-200 rounded"></div>
                  </div>
                  <div className="h-6 w-3/4 bg-slate-200 rounded mb-2"></div>
                  <div className="h-4 w-1/2 bg-slate-200 rounded"></div>
                </div>
              ))}
            </div>
          </section>

          {/* Right Column: Skeleton Action Items */}
          <aside className="space-y-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm h-48">
              <div className="h-6 w-32 bg-slate-200 rounded mb-6"></div>
              <div className="space-y-4">
                <div className="h-4 w-full bg-slate-200 rounded"></div>
                <div className="h-4 w-5/6 bg-slate-200 rounded"></div>
              </div>
            </div>
            
            <div className="bg-slate-200 rounded-xl p-6 h-32"></div>
          </aside>
        </div>
      </div>
    </main>
  );
}