import Link from "next/link";

export default function ProfilePage() {
  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Midshipman Profile</h1>
          <p className="text-slate-500 mt-1">Manage your account and system access</p>
        </header>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden mb-8">
          {/* Cover Photo Area */}
          <div className="h-32 bg-[#00205B]"></div>
          
          <div className="px-6 pb-6 relative">
            {/* Avatar Placeholder */}
            <div className="w-24 h-24 bg-slate-200 border-4 border-white rounded-full absolute -top-12 flex items-center justify-center text-3xl text-slate-400 font-bold shadow-sm">
              PB
            </div>
            
            <div className="mt-14 flex justify-between items-start">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Pavan S. Bengeri</h2>
                <p className="text-[#00205B] font-medium">MIDN 3/C</p>
              </div>
              <span className="bg-green-100 text-green-800 text-xs font-bold px-3 py-1 rounded-full border border-green-200">
                Active Status
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Institutional Data Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 border-b pb-2 mb-4">Institutional Details</h3>
            <ul className="space-y-4 text-sm">
              <li className="flex justify-between">
                <span className="text-slate-500">Alpha</span>
                <span className="font-semibold text-slate-800">26XXXX</span>
              </li>
              <li className="flex justify-between">
                <span className="text-slate-500">Company</span>
                <span className="font-semibold text-slate-800">TBD</span>
              </li>
              <li className="flex justify-between">
                <span className="text-slate-500">Major</span>
                <span className="font-semibold text-slate-800">Cyber Operations</span>
              </li>
              <li className="flex justify-between">
                <span className="text-slate-500">Email</span>
                <span className="font-semibold text-slate-800">m300438@usna.edu</span>
              </li>
            </ul>
          </div>

          {/* IT / Security Roles Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between border-b pb-2 mb-4">
              <h3 className="text-lg font-bold text-slate-900">System Permissions</h3>
              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-mono border">SSO Verified</span>
            </div>
            <ul className="space-y-3">
              <li className="flex items-center gap-3">
                <div className="w-4 h-4 rounded-sm bg-[#00205B] flex items-center justify-center">
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                </div>
                <span className="text-sm font-medium text-slate-700">Role: Midshipman_Read</span>
              </li>
              <li className="flex items-center gap-3">
                <div className="w-4 h-4 rounded-sm bg-slate-200 border border-slate-300"></div>
                <span className="text-sm text-slate-500 line-through">Role: Faculty_Write</span>
              </li>
              <li className="flex items-center gap-3">
                <div className="w-4 h-4 rounded-sm bg-slate-200 border border-slate-300"></div>
                <span className="text-sm text-slate-500 line-through">Role: System_Admin</span>
              </li>
            </ul>
            <div className="mt-6 p-3 bg-blue-50 border border-blue-100 rounded-lg">
              <p className="text-xs text-blue-800 text-center">
                RBAC enforces strict data isolation. You may only view data associated with your Alpha.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}