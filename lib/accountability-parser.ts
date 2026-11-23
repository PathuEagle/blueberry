import * as XLSX from "xlsx";

export type BilletRole =
  | "CC"
  | "XO"
  | "First Sgt"
  | "PC"
  | "PS"
  | "SL"
  | "PCC"
  | "MIDN";

export const LEADER_BILLETS: BilletRole[] = [
  "CC",
  "XO",
  "First Sgt",
  "PC",
  "PS",
  "SL",
  "PCC",
];

export const PLATOON_OPTIONS = [
  "Staff",
  "1st Platoon",
  "2nd Platoon",
  "3rd Platoon",
  "4th Platoon",
];

export const CLASS_OPTIONS = ["1/C", "2/C", "3/C", "4/C", ""];

export const COMPANY_EVENT_PRESETS = [
  { title: "MQF", beOutBy: "06:45", uniform: "UOD", musterLocation: "Company Area" },
  { title: "NMF", beOutBy: "12:05", uniform: "UOD", musterLocation: "T-Court" },
  { title: "Sign-In", beOutBy: "07:00", uniform: "UOD", musterLocation: "Company Area" },
  { title: "Marchover", beOutBy: "10:00", uniform: "SDBs", musterLocation: "T-Court" },
  { title: "EOL/Meal", beOutBy: "17:45", uniform: "SDBs", musterLocation: "Company Area" },
  { title: "Company Training", beOutBy: "12:40", uniform: "UOD", musterLocation: "Company Area" },
  { title: "Parade", beOutBy: "15:30", uniform: "SDBs", musterLocation: "Worden Field" },
];

export const POW_EVENT_PRESETS = [
  { title: "Morning Workout", beOutBy: "05:35", uniform: "PT Gear", musterLocation: "Company Area" },
  { title: "Wardroom Training", beOutBy: "06:00", uniform: "UOD", musterLocation: "Company Area" },
  { title: "Mock Alpha Inspection", beOutBy: "06:30", uniform: "SDBs", musterLocation: "Company Area" },
  { title: "Morning Chow Calls", beOutBy: "06:45", uniform: "UOD", musterLocation: "Company Area" },
  { title: "Noon Meal Chow Calls", beOutBy: "ASAP", uniform: "UOD", musterLocation: "Company Area" },
  { title: "Noon Meal Training", beOutBy: "12:40", uniform: "UOD", musterLocation: "Company Area" },
  { title: "SMT", beOutBy: "08:00", uniform: "PT Gear", musterLocation: "Company Area" },
  { title: "EOL Calls", beOutBy: "17:45", uniform: "SDBs", musterLocation: "Company Area" },
  { title: "Blue and Gold", beOutBy: "20:00", uniform: "Nylon PT Gear", musterLocation: "Company Area" },
];

export const AA_EXCUSE_PRESETS = [
  "Sleep in",
  "MO",
  "Watch",
  "SIQ",
  "BMU",
  "CMOD",
  "PRC",
  "Chit",
  "Exam",
  "Football",
  "Basketball",
  "Lacrosse",
  "Swim / Dive",
  "Crew",
  "Track / XC",
  "Water Polo",
  "Varsity / Club Sport",
  "Excused",
];

export interface ParsedRosterMember {
  full_name: string;
  class_year: string;
  billet: BilletRole;
  platoon: string;
  squad: string;
  sort_order: number;
}

export function normalizeCompanyCode(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/[^0-9]/g, "");
  return digits || raw.trim().toLowerCase();
}

export function getMondayOfWeek(baseDate = new Date()): string {
  const d = new Date(baseDate);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

export function addDaysToIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

export async function parseCompanyRosterWorkbook(
  file: File
): Promise<ParsedRosterMember[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  const members: ParsedRosterMember[] = [];
  const seen = new Set<string>();
  let order = 0;

  for (const sheetName of workbook.SheetNames) {
    const lowerSheet = sheetName.toLowerCase();
    // Skip non-roster helper tabs like Sport Tracker
    if (lowerSheet.includes("sport") || lowerSheet.includes("total")) continue;

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
    });

    const isStaffTab = lowerSheet.includes("staff");
    const platoonName = isStaffTab
      ? "Staff"
      : /platoon/i.test(sheetName)
      ? sheetName.trim()
      : "1st Platoon";

    let currentSquad = isStaffTab ? "Company Staff" : "Platoon Staff";

    for (const row of rows) {
      const rawCell = String(row?.[0] ?? "").trim();
      if (!rawCell) continue;

      const upper = rawCell.toUpperCase();
      // Skip header / rollup rows
      if (
        upper === "D" ||
        upper === "EVENT" ||
        upper === "BE OUT BY" ||
        upper === "UNIFORM" ||
        upper === "MUSTER LOCATION" ||
        upper === "TOTALS" ||
        upper.startsWith("PRESENT") ||
        upper.startsWith("AA:") ||
        upper.startsWith("UA:") ||
        upper === sheetName.toUpperCase()
      ) {
        continue;
      }

      // Detect Squad headers like "Squad 1-1"
      if (/^squad\s+/i.test(rawCell)) {
        currentSquad = rawCell.replace(/\s+/g, " ").trim();
        continue;
      }

      let billet: BilletRole = "MIDN";
      let classYear = "";
      let name = rawCell;

      // Parse leadership prefixes: CC:, XO:, First Sgt:, PC:, PS:, SL:, PCC
      const billetMatch = rawCell.match(
        /^(CC|XO|First\s*Sgt|PC|PS|SL|PCC)\s*:?\s*(.+)$/i
      );
      if (billetMatch) {
        const rawBillet = billetMatch[1].replace(/\s+/g, " ").trim().toUpperCase();
        if (rawBillet === "FIRST SGT") billet = "First Sgt";
        else if (rawBillet === "CC") billet = "CC";
        else if (rawBillet === "XO") billet = "XO";
        else if (rawBillet === "PC") billet = "PC";
        else if (rawBillet === "PS") billet = "PS";
        else if (rawBillet === "SL") billet = "SL";
        else if (rawBillet === "PCC") billet = "PCC";
        name = billetMatch[2].trim();
      }

      // Parse class year prefixes: 1/C, 2/C, 3/C, 4/C
      const classMatch = name.match(/^([1-4]\/C)\s+(.+)$/i);
      if (classMatch) {
        classYear = classMatch[1].toUpperCase();
        name = classMatch[2].trim();
      } else if (billet === "CC" || billet === "XO" || billet === "First Sgt" || billet === "PC" || billet === "PS" || billet === "SL") {
        // Default leadership class if omitted on sheet
        classYear = billet === "PS" ? "2/C" : "1/C";
      }

      const dedupeKey = name.toLowerCase();
      if (!name || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      members.push({
        full_name: name,
        class_year: classYear,
        billet,
        platoon: platoonName,
        squad: currentSquad,
        sort_order: order++,
      });
    }
  }

  return members;
}