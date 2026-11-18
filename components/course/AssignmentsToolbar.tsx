"use client";

import { useState } from "react";
import { Search, Filter, ArrowUpDown } from "lucide-react";

interface AssignmentsToolbarProps {
  onSearchChange: (query: string) => void;
  onStatusFilterChange: (status: string) => void;
  onSortChange: (sort: string) => void;
}

export default function AssignmentsToolbar({
  onSearchChange,
  onStatusFilterChange,
  onSortChange,
}: AssignmentsToolbarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
      {/* Search Input */}
      <div className="relative flex-1">
        <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400" />
        <input
          type="text"
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search deliverables, labs, or exams..."
          className="w-full rounded-lg border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#00205B] focus:bg-white focus:outline-none transition"
        />
      </div>

      {/* Filters & Sorting */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-600">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Submitted">Submitted</option>
            <option value="Graded">Graded</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-600">
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          <select
            onChange={(e) => onSortChange(e.target.value)}
            className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="dueDate">Due Date (Soonest)</option>
            <option value="points">Points (High to Low)</option>
            <option value="title">Title (A-Z)</option>
          </select>
        </div>
      </div>
    </div>
  );
}