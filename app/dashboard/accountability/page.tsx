"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useBlueberry } from "@/lib/store";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  AA_EXCUSE_PRESETS,
  BilletRole,
  CLASS_OPTIONS,
  COMPANY_EVENT_PRESETS,
  LEADER_BILLETS,
  PLATOON_OPTIONS,
  POW_EVENT_PRESETS,
  addDaysToIso,
  getMondayOfWeek,
  normalizeCompanyCode,
  parseCompanyRosterWorkbook,
} from "@/lib/accountability-parser";
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";

interface RosterRow {
  id: string;
  company_code: string;
  full_name: string;
  class_year: string;
  billet: BilletRole;
  platoon: string;
  squad: string;
  user_id: string | null;
  alpha: string | null;
  sort_order: number;
}

interface AccountabilityEvent {
  id: string;
  company_code: string;
  board_type: "company" | "pow";
  week_start: string;
  day_index: number;
  title: string;
  be_out_by: string;
  uniform: string;
  muster_location: string;
  sort_order: number;
}

interface AccountabilityEntry {
  id?: string;
  company_code: string;
  event_id: string;
  roster_id: string;
  status: "PRESENT" | "AA" | "UA" | "UNSET";
  reason: string;
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function AccountabilityPage() {
  const { user } = useBlueberry();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const companyCode = normalizeCompanyCode(user?.company);

  const [boardType, setBoardType] = useState<"company" | "pow">("company");
  const [weekStart, setWeekStart] = useState<string>(() => getMondayOfWeek());
  const [platoonFilter, setPlatoonFilter] = useState<string>("ALL");

  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [events, setEvents] = useState<AccountabilityEvent[]>([]);
  const [entries, setEntries] = useState<Record<string, AccountabilityEntry>>({});

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add Event Modal
  const [addEventDay, setAddEventDay] = useState<number | null>(null);
  const [eventPreset, setEventPreset] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [eventUniform, setEventUniform] = useState("UOD");
  const [eventLocation, setEventLocation] = useState("Company Area");
  const [savingEvent, setSavingEvent] = useState(false);

  // Cell Status Picker Modal (for AA excuse / custom fill-in / UA)
  const [activeCell, setActiveCell] = useState<{
    member: RosterRow;
    event: AccountabilityEvent;
  } | null>(null);
  const [cellStatus, setCellStatus] = useState<"PRESENT" | "AA" | "UA" | "UNSET">("PRESENT");
  const [cellReason, setCellReason] = useState("");

  // Edit Roster Member (Squad / Platoon / Billet / Class) Modal
  const [editingMember, setEditingMember] = useState<RosterRow | null>(null);
  const [editPlatoon, setEditPlatoon] = useState("");
  const [editSquad, setEditSquad] = useState("");
  const [editBillet, setEditBillet] = useState<BilletRole>("MIDN");
  const [editClass, setEditClass] = useState("");

  const loadBoardData = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id || !companyCode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [rosterRes, eventsRes] = await Promise.all([
        supabase
          .from("company_roster")
          .select("*")
          .eq("company_code", companyCode)
          .order("sort_order", { ascending: true }),
        supabase
          .from("accountability_events")
          .select("*")
          .eq("company_code", companyCode)
          .eq("board_type", boardType)
          .eq("week_start", weekStart)
          .order("day_index", { ascending: true })
          .order("sort_order", { ascending: true }),
      ]);

      if (rosterRes.error) throw rosterRes.error;
      if (eventsRes.error) throw eventsRes.error;

      const loadedRoster = (rosterRes.data || []) as RosterRow[];
      const loadedEvents = (eventsRes.data || []) as AccountabilityEvent[];
      setRoster(loadedRoster);
      setEvents(loadedEvents);

      if (loadedEvents.length > 0) {
        const { data: entryData, error: entryErr } = await supabase
          .from("accountability_entries")
          .select("*")
          .eq("company_code", companyCode)
          .in(
            "event_id",
            loadedEvents.map((e) => e.id)
          );
        if (entryErr) throw entryErr;

        const map: Record<string, AccountabilityEntry> = {};
        for (const row of (entryData || []) as AccountabilityEntry[]) {
          map[`${row.event_id}:${row.roster_id}`] = row;
        }
        setEntries(map);
      } else {
        setEntries({});
      }
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not load accountability data. Make sure the SQL tables are created in Supabase.",
      });
    } finally {
      setLoading(false);
    }
  }, [user?.id, companyCode, boardType, weekStart]);

  useEffect(() => {
    loadBoardData();
  }, [loadBoardData]);

  // Identify current user's linked roster row & leader permissions
  const myRosterRow = useMemo(() => {
    if (!user) return null;
    const byId = roster.find((r) => r.user_id === user.id);
    if (byId) return byId;
    const cleanMyName = user.name.trim().toLowerCase();
    const myLastName = cleanMyName.split(/\s+/).pop() || "";
    return (
      roster.find((r) => r.full_name.toLowerCase() === cleanMyName) ||
      roster.find(
        (r) => myLastName.length > 2 && r.full_name.toLowerCase().includes(myLastName)
      ) ||
      null
    );
  }, [roster, user]);

  const hasAnyClaimedLeader = useMemo(
    () => roster.some((r) => r.user_id && LEADER_BILLETS.includes(r.billet)),
    [roster]
  );

  const isLeader = useMemo(() => {
    if (!user?.id) return false;
    if (!hasAnyClaimedLeader) return true; // Bootstrap mode for initial setup
    return Boolean(
      myRosterRow &&
        myRosterRow.user_id === user.id &&
        LEADER_BILLETS.includes(myRosterRow.billet)
    );
  }, [user?.id, myRosterRow, hasAnyClaimedLeader]);

  const handleClaimMyRow = async (row: RosterRow) => {
    if (!user?.id) return;
    const { error } = await supabase
      .from("company_roster")
      .update({ user_id: user.id, alpha: user.alpha })
      .eq("id", row.id);
    if (error) {
      setNotice({ type: "error", text: error.message });
      return;
    }
    setRoster((prev) =>
      prev.map((r) =>
        r.id === row.id ? { ...r, user_id: user.id!, alpha: user.alpha } : r
      )
    );
    setNotice({
      type: "success",
      text: `Linked your account to ${row.full_name} (${row.billet} • ${row.platoon}).`,
    });
  };

  const handleUploadRoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyCode) return;
    setUploading(true);
    setNotice(null);
    try {
      const parsed = await parseCompanyRosterWorkbook(file);
      if (parsed.length === 0) {
        throw new Error(
          "No Midshipmen rows were detected. Make sure the file has Platoon/Staff tabs like the Company Accountability sheet."
        );
      }

      const payload = parsed.map((m) => ({
        company_code: companyCode,
        ...m,
        updated_at: new Date().toISOString(),
      }));

      const { error } = await supabase
        .from("company_roster")
        .upsert(payload, { onConflict: "company_code,full_name" });

      if (error) throw error;

      setNotice({
        type: "success",
        text: `Imported ${parsed.length} members into Company ${companyCode} across Platoons, Squads, and Billets.`,
      });
      await loadBoardData();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to import spreadsheet.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openAddEventModal = (dayIndex: number) => {
    const presets = boardType === "pow" ? POW_EVENT_PRESETS : COMPANY_EVENT_PRESETS;
    const first = presets[0];
    setAddEventDay(dayIndex);
    setEventPreset(first.title);
    setEventTitle(first.title);
    setEventTime(first.beOutBy);
    setEventUniform(first.uniform);
    setEventLocation(first.musterLocation);
  };

  const handlePresetSelect = (value: string) => {
    setEventPreset(value);
    if (value === "__CUSTOM__") {
      setEventTitle("");
      return;
    }
    const presets = boardType === "pow" ? POW_EVENT_PRESETS : COMPANY_EVENT_PRESETS;
    const found = presets.find((p) => p.title === value);
    if (found) {
      setEventTitle(found.title);
      setEventTime(found.beOutBy);
      setEventUniform(found.uniform);
      setEventLocation(found.musterLocation);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addEventDay === null || !eventTitle.trim() || !user?.id) return;
    setSavingEvent(true);
    try {
      const sameDayCount = events.filter((ev) => ev.day_index === addEventDay).length;
      const { data, error } = await supabase
        .from("accountability_events")
        .insert({
          company_code: companyCode,
          board_type: boardType,
          week_start: weekStart,
          day_index: addEventDay,
          title: eventTitle.trim(),
          be_out_by: eventTime.trim(),
          uniform: eventUniform.trim(),
          muster_location: eventLocation.trim(),
          sort_order: sameDayCount,
          created_by: user.id,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        setEvents((prev) =>
          [...prev, data as AccountabilityEvent].sort(
            (a, b) => a.day_index - b.day_index || a.sort_order - b.sort_order
          )
        );
      }
      setAddEventDay(null);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Could not add event.",
      });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    const { error } = await supabase
      .from("accountability_events")
      .delete()
      .eq("id", eventId);
    if (!error) {
      setEvents((prev) => prev.filter((e) => e.id !== eventId));
    }
  };

  const saveCellEntry = async (
    member: RosterRow,
    event: AccountabilityEvent,
    status: "PRESENT" | "AA" | "UA" | "UNSET",
    reason: string
  ) => {
    if (!user?.id) return;
    const key = `${event.id}:${member.id}`;
    const payload = {
      company_code: companyCode,
      event_id: event.id,
      roster_id: member.id,
      status,
      reason: status === "AA" ? reason.trim() : "",
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("accountability_entries")
      .upsert(payload, { onConflict: "event_id,roster_id" });

    if (error) {
      setNotice({ type: "error", text: error.message });
      return;
    }

    setEntries((prev) => ({ ...prev, [key]: payload }));
  };

  const handleSaveMemberAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    const { error } = await supabase
      .from("company_roster")
      .update({
        platoon: editPlatoon,
        squad: editSquad.trim(),
        billet: editBillet,
        class_year: editClass,
        updated_at: new Date().toISOString(),
      })
      .eq("id", editingMember.id);

    if (error) {
      setNotice({ type: "error", text: error.message });
      return;
    }

    setRoster((prev) =>
      prev.map((r) =>
        r.id === editingMember.id
          ? {
              ...r,
              platoon: editPlatoon,
              squad: editSquad.trim(),
              billet: editBillet,
              class_year: editClass,
            }
          : r
      )
    );
    setEditingMember(null);
  };

  // Filter roster: POW board shows 4/C Plebes; Company board filters by Platoon tab
  const visibleRoster = useMemo(() => {
    return roster.filter((m) => {
      if (boardType === "pow") {
        return m.class_year === "4/C" || m.billet === "PCC";
      }
      if (platoonFilter !== "ALL" && m.platoon !== platoonFilter) return false;
      return true;
    });
  }, [roster, boardType, platoonFilter]);

  // Group visible roster by Platoon -> Squad
  const groupedRoster = useMemo(() => {
    const groups: { key: string; label: string; members: RosterRow[] }[] = [];
    const map = new Map<string, RosterRow[]>();

    for (const m of visibleRoster) {
      const label =
        boardType === "pow"
          ? "4/C Plebes (POW)"
          : m.squad
          ? `${m.platoon} • ${m.squad}`
          : m.platoon;
      if (!map.has(label)) {
        map.set(label, []);
        groups.push({ key: label, label, members: map.get(label)! });
      }
      map.get(label)!.push(m);
    }
    return groups;
  }, [visibleRoster, boardType]);

  // Missing check-ins count for current user
  const myMissingCount = useMemo(() => {
    if (!myRosterRow) return 0;
    return events.filter((ev) => {
      const entry = entries[`${ev.id}:${myRosterRow.id}`];
      return !entry || entry.status === "UNSET";
    }).length;
  }, [events, entries, myRosterRow]);

  if (!companyCode) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4 shadow-sm">
          <Users className="w-10 h-10 text-[#00205B] mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">
            Set Your Company First
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Accountability boards are scoped to your USNA Company. Add your Company (e.g.{" "}
            <strong>15th Company</strong>) in your Profile to unlock your company&apos;s weekly tracker.
          </p>
          <Link
            href="/profile"
            className="inline-flex items-center justify-center rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] transition"
          >
            Update Profile Company
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-slate-50/60 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Company {companyCode} Accountability
              </h1>
              {isLeader && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#00205B] px-2.5 py-0.5 text-[10px] font-bold text-[#C5A922]">
                  <ShieldCheck className="w-3 h-3" />
                  Leader / Checker Access
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Week of {weekStart} to {addDaysToIso(weekStart, 6)} • Shared with all Company {companyCode} Midshipmen in Blueberry
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Board Switcher */}
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => setBoardType("company")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  boardType === "company"
                    ? "bg-white text-[#00205B] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Company Accountability
              </button>
              <button
                type="button"
                onClick={() => setBoardType("pow")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  boardType === "pow"
                    ? "bg-white text-[#00205B] shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Plebe POW (4/C)
              </button>
            </div>

            {/* Week Switcher */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysToIso(w, -7))}
                className="p-2 text-slate-500 hover:bg-slate-50 cursor-pointer"
                title="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeek())}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysToIso(w, 7))}
                className="p-2 text-slate-500 hover:bg-slate-50 cursor-pointer"
                title="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Upload Roster Excel / Google Sheet */}
            {isLeader && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00205B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#001845] disabled:opacity-50 transition cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-[#C5A922]" />
                  )}
                  Import Company Sheet (.xlsx/.csv)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleUploadRoster}
                />
              </>
            )}
          </div>
        </header>

        {/* Action Banner for Missing Own Accountability */}
        {myMissingCount > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-900">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Bell className="w-4 h-4 text-amber-600 shrink-0" />
              You have {myMissingCount} unfilled accountability item
              {myMissingCount === 1 ? "" : "s"} this week. Click any cell in your row to mark Present or select an AA reason.
            </span>
          </div>
        )}

        {/* Claim Row Banner if matched by name but not linked yet */}
        {myRosterRow && myRosterRow.user_id !== user?.id && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-blue-900">
            <span>
              Found <strong>{myRosterRow.full_name}</strong> ({myRosterRow.platoon} •{" "}
              {myRosterRow.squad || myRosterRow.billet}) in Company {companyCode}&apos;s roster.
            </span>
            <button
              type="button"
              onClick={() => handleClaimMyRow(myRosterRow)}
              className="rounded-lg bg-[#00205B] px-3 py-1.5 font-bold text-white hover:bg-[#001845] cursor-pointer"
            >
              Link to My Account
            </button>
          </div>
        )}

        {notice && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
              notice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {notice.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Mon-Sun Quick Day Event Builder Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {DAY_LABELS.map((dayName, dayIdx) => {
            const iso = addDaysToIso(weekStart, dayIdx);
            const dayEvents = events.filter((e) => e.day_index === dayIdx);
            return (
              <div
                key={dayName}
                className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{dayName}</p>
                    <p className="text-[10px] text-slate-400">{iso.slice(5)}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {dayEvents.length}
                  </span>
                </div>

                {isLeader && (
                  <button
                    type="button"
                    onClick={() => openAddEventModal(dayIdx)}
                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 py-1.5 text-[11px] font-semibold text-[#00205B] hover:border-[#00205B] hover:bg-blue-50/50 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add Event
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Platoon Filter Tabs (Company Board) */}
        {boardType === "company" && roster.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {["ALL", ...PLATOON_OPTIONS].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPlatoonFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  platoonFilter === tab
                    ? "bg-[#00205B] text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tab === "ALL" ? `All Company (${roster.length})` : tab}
              </button>
            ))}
          </div>
        )}

        {/* Main Weekly Matrix */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#00205B]" />
            Loading Company {companyCode} accountability...
          </div>
        ) : roster.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-bold text-slate-800">
              No Company {companyCode} Roster Uploaded Yet
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Upload your Company Accountability Excel/Google Sheet export (`.xlsx` or `.csv`) to automatically load Platoons, Squads, Billets (`CC`, `XO`, `PC`, `PS`, `SL`), and Class Years.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00205B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#001845] cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#C5A922]" />
              Upload Company Sheet
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
            <Calendar className="w-9 h-9 text-slate-300 mx-auto" />
            <h2 className="text-sm font-bold text-slate-800">
              Blank Week Ready ({weekStart})
            </h2>
            <p className="text-xs text-slate-500">
              Click <strong>+ Add Event</strong> on any day above (Mon–Sun) to pick from dropdown presets or add a custom event, time, uniform, and muster location.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="sticky left-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 min-w-[230px] border-r border-slate-200">
                    Midshipman / Billet
                  </th>
                  {events.map((ev) => (
                    <th
                      key={ev.id}
                      className="px-3 py-2.5 text-center min-w-[130px] border-r border-slate-100 align-top"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-[10px] font-bold uppercase text-[#00205B]">
                          {DAY_LABELS[ev.day_index]} {addDaysToIso(weekStart, ev.day_index).slice(5)}
                        </span>
                        {isLeader && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="text-slate-300 hover:text-red-500 cursor-pointer"
                            title="Delete event"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-900 mt-0.5 leading-tight">
                        {ev.title}
                      </p>
                      {(ev.be_out_by || ev.uniform || ev.muster_location) && (
                        <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                          {[ev.be_out_by, ev.uniform, ev.muster_location]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {groupedRoster.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr className="bg-slate-100/80 border-y border-slate-200">
                      <td
                        colSpan={events.length + 1}
                        className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00205B]"
                      >
                        {group.label} ({group.members.length})
                      </td>
                    </tr>

                    {group.members.map((member) => {
                      const isMine = member.user_id === user?.id;
                      const canEditRow = isLeader || isMine;

                      return (
                        <tr
                          key={member.id}
                          className={`border-b border-slate-100 ${
                            isMine ? "bg-blue-50/30" : "hover:bg-slate-50/60"
                          }`}
                        >
                          <td className="sticky left-0 z-10 bg-white px-4 py-2 border-r border-slate-200">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {member.billet !== "MIDN" && (
                                    <span className="rounded bg-[#00205B] px-1.5 py-0.5 text-[10px] font-bold text-[#C5A922]">
                                      {member.billet}
                                    </span>
                                  )}
                                  {member.class_year && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                      {member.class_year}
                                    </span>
                                  )}
                                  <span className="text-xs font-semibold text-slate-900 truncate">
                                    {member.full_name}
                                  </span>
                                </div>
                              </div>

                              {isLeader && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMember(member);
                                    setEditPlatoon(member.platoon);
                                    setEditSquad(member.squad);
                                    setEditBillet(member.billet);
                                    setEditClass(member.class_year);
                                  }}
                                  className="text-slate-300 hover:text-[#00205B] cursor-pointer shrink-0"
                                  title="Assign platoon, squad, or billet"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>

                          {events.map((ev) => {
                            const entry = entries[`${ev.id}:${member.id}`];
                            const status = entry?.status || "UNSET";
                            const reason = entry?.reason || "";

                            return (
                              <td
                                key={ev.id}
                                className="px-2 py-1.5 text-center border-r border-slate-100"
                              >
                                <button
                                  type="button"
                                  disabled={!canEditRow}
                                  onClick={() => {
                                    setActiveCell({ member, event: ev });
                                    setCellStatus(status === "UNSET" ? "PRESENT" : status);
                                    setCellReason(reason);
                                  }}
                                  className={`w-full rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                                    canEditRow ? "cursor-pointer" : "cursor-default opacity-80"
                                  } ${
                                    status === "PRESENT"
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : status === "AA"
                                      ? "bg-amber-50 text-amber-800 border border-amber-200"
                                      : status === "UA"
                                      ? "bg-red-100 text-red-700 border border-red-300"
                                      : "bg-slate-50 text-slate-400 border border-dashed border-slate-200 hover:border-[#00205B]"
                                  }`}
                                >
                                  {status === "PRESENT" ? (
                                    <span className="inline-flex items-center justify-center gap-1">
                                      <Check className="w-3.5 h-3.5" />
                                      Present
                                    </span>
                                  ) : status === "AA" ? (
                                    <span className="truncate block">
                                      {reason || "AA"}
                                    </span>
                                  ) : status === "UA" ? (
                                    "UA"
                                  ) : (
                                    "—"
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}

                {/* Live Rollup Footer: PRESENT / AA / UA */}
                {(["PRESENT", "AA", "UA"] as const).map((bucket) => (
                  <tr
                    key={bucket}
                    className="bg-slate-50 border-t border-slate-200 font-bold text-xs"
                  >
                    <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2 border-r border-slate-200 text-slate-700">
                      {bucket}:
                    </td>
                    {events.map((ev) => {
                      const count = visibleRoster.filter(
                        (m) => entries[`${ev.id}:${m.id}`]?.status === bucket
                      ).length;
                      return (
                        <td
                          key={ev.id}
                          className={`px-2 py-2 text-center border-r border-slate-100 ${
                            bucket === "PRESENT"
                              ? "text-emerald-700"
                              : bucket === "AA"
                              ? "text-amber-700"
                              : "text-red-700"
                          }`}
                        >
                          {count}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: ADD EVENT FOR A DAY */}
      {addEventDay !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setAddEventDay(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Add Event — {DAY_LABELS[addEventDay]} ({addDaysToIso(weekStart, addEventDay)})
              </h3>
              <button
                type="button"
                onClick={() => setAddEventDay(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quick Event Preset
                </label>
                <select
                  value={eventPreset}
                  onChange={(e) => handlePresetSelect(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                >
                  {(boardType === "pow" ? POW_EVENT_PRESETS : COMPANY_EVENT_PRESETS).map(
                    (p) => (
                      <option key={p.title} value={p.title}>
                        {p.title} ({p.beOutBy} • {p.uniform})
                      </option>
                    )
                  )}
                  <option value="__CUSTOM__">+ Custom Event...</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g., Service Assignment, MQF, Noon Meal Training"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Be Out By / Time
                  </label>
                  <input
                    type="text"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    placeholder="06:45 or ASAP"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Uniform
                  </label>
                  <input
                    type="text"
                    value={eventUniform}
                    onChange={(e) => setEventUniform(e.target.value)}
                    placeholder="UOD, PT Gear, SDBs"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Muster Location
                </label>
                <input
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Company Area, T-Court..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#00205B] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddEventDay(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingEvent && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Add to {DAY_LABELS[addEventDay]}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PER-CELL STATUS & AA DROPDOWN / CUSTOM FILL-IN */}
      {activeCell && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setActiveCell(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeCell.member.full_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {DAY_LABELS[activeCell.event.day_index]} • {activeCell.event.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCellStatus("PRESENT")}
                className={`rounded-xl py-2 text-xs font-bold border transition cursor-pointer ${
                  cellStatus === "PRESENT"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Present
              </button>
              <button
                type="button"
                onClick={() => setCellStatus("AA")}
                className={`rounded-xl py-2 text-xs font-bold border transition cursor-pointer ${
                  cellStatus === "AA"
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                AA / Excuse
              </button>
              {isLeader ? (
                <button
                  type="button"
                  onClick={() => setCellStatus("UA")}
                  className={`rounded-xl py-2 text-xs font-bold border transition cursor-pointer ${
                    cellStatus === "UA"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  UA
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCellStatus("UNSET")}
                  className={`rounded-xl py-2 text-xs font-bold border transition cursor-pointer ${
                    cellStatus === "UNSET"
                      ? "bg-slate-700 text-white border-slate-700"
                      : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Clear
                </button>
              )}
            </div>

            {cellStatus === "AA" && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Select Reason or Type Your Own
                </label>
                <select
                  value={AA_EXCUSE_PRESETS.includes(cellReason) ? cellReason : "__CUSTOM__"}
                  onChange={(e) => {
                    if (e.target.value !== "__CUSTOM__") {
                      setCellReason(e.target.value);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-[#00205B] focus:outline-none"
                >
                  <option value="__CUSTOM__">Custom reason...</option>
                  {AA_EXCUSE_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={cellReason}
                  onChange={(e) => setCellReason(e.target.value)}
                  placeholder="e.g., Sleep in, MO, Cyber lecture, Aviation brief"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#00205B] focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveCellEntry(
                    activeCell.member,
                    activeCell.event,
                    cellStatus,
                    cellReason
                  );
                  setActiveCell(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ASSIGN SQUAD / PLATOON / BILLET / CLASS */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setEditingMember(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Assign {editingMember.full_name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMemberAssignment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Platoon / Group
                </label>
                <select
                  value={editPlatoon}
                  onChange={(e) => setEditPlatoon(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  {PLATOON_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Squad
                </label>
                <input
                  type="text"
                  value={editSquad}
                  onChange={(e) => setEditSquad(e.target.value)}
                  placeholder="e.g., Squad 1-1, Platoon Staff, Company Staff"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Billet / Role
                  </label>
                  <select
                    value={editBillet}
                    onChange={(e) => setEditBillet(e.target.value as BilletRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="MIDN">MIDN</option>
                    {LEADER_BILLETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Class Year
                  </label>
                  <select
                    value={editClass}
                    onChange={(e) => setEditClass(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                  >
                    {CLASS_OPTIONS.map((c) => (
                      <option key={c || "none"} value={c}>
                        {c || "None"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#00205B] hover:bg-[#001845] rounded-lg cursor-pointer"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}