import { NextResponse } from "next/server";

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:MM
  description: string;
  matchedCourseCode: string;
  rawSummary: string;
}

function unfoldIcsLines(raw: string): string[] {
  // RFC 5545 folded lines start with a single space or tab
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const unfolded: string[] = [];

  for (const line of lines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDate(rawVal: string): { date: string; time: string } | null {
  const val = rawVal.trim();

  // Format: YYYYMMDD (all-day event)
  const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly) {
    return {
      date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`,
      time: "23:59",
    };
  }

  // Format: YYYYMMDDTHHMMSSZ (UTC) or YYYYMMDDTHHMMSS (local)
  const dateTime = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (dateTime) {
    const [, y, m, d, hh, mm, ss, isUtc] = dateTime;
    if (isUtc) {
      const utcDate = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`);
      if (!Number.isNaN(utcDate.getTime())) {
        // Convert UTC to America/New_York (Annapolis)
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/New_York",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(utcDate);

        const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
        const hour = get("hour") === "24" ? "00" : get("hour");
        return {
          date: `${get("year")}-${get("month")}-${get("day")}`,
          time: `${hour}:${get("minute")}`,
        };
      }
    }
    return {
      date: `${y}-${m}-${d}`,
      time: `${hh}:${mm}`,
    };
  }

  return null;
}

function detectCourseCode(
  summary: string,
  description: string,
  knownCodes: string[]
): string {
  const haystack = `${summary} ${description}`.toUpperCase();

  // 1. Check user's existing courses first (handles "SI340" or "SI 340")
  for (const code of knownCodes) {
    const compact = code.replace(/\s+/g, "").toUpperCase();
    const spaced = compact.replace(/^([A-Z]+)(\d+)/, "$1 $2");
    if (haystack.includes(compact) || haystack.includes(spaced)) {
      return code.toUpperCase();
    }
  }

  // 2. Fallback: extract USNA-style course code (e.g. SM221, HE111, EE301)
  const match = haystack.match(/\b([A-Z]{2,4})\s?(\d{3}[A-Z]?)\b/);
  if (match) {
    return `${match[1]}${match[2]}`;
  }

  return "";
}

function parseIcsEvents(icsText: string, knownCodes: string[]): ParsedIcsEvent[] {
  const lines = unfoldIcsLines(icsText);
  const events: ParsedIcsEvent[] = [];

  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      current = {};
      continue;
    }

    if (line === "END:VEVENT" && inEvent) {
      inEvent = false;
      const rawSummary = unescapeIcsText(current.SUMMARY || "");
      const description = unescapeIcsText(current.DESCRIPTION || "");
      const parsedDate = parseIcsDate(current.DTSTART || current.DUE || "");

      if (rawSummary && parsedDate) {
        const matchedCourseCode = detectCourseCode(rawSummary, description, knownCodes);
        // Strip bracketed course prefix like "[SI340] " or "SI340: " for cleaner titles
        const cleanTitle = rawSummary
          .replace(/^\[?[A-Z]{2,4}\s?\d{3}[A-Z]?\]?\s*[:\-–—]?\s*/i, "")
          .trim();

        events.push({
          uid: current.UID || `${parsedDate.date}-${rawSummary}`,
          title: cleanTitle || rawSummary,
          dueDate: parsedDate.date,
          dueTime: parsedDate.time,
          description: description.slice(0, 300),
          matchedCourseCode,
          rawSummary,
        });
      }
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const baseKey = rawKey.split(";")[0];
    const value = line.slice(colonIdx + 1);

    if (["UID", "SUMMARY", "DESCRIPTION", "DTSTART", "DUE"].includes(baseKey)) {
      current[baseKey] = value;
    }
  }

  return events.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const rawUrl = String(formData.get("feedUrl") || "").trim();
    const file = formData.get("file") as File | null;
    const knownCodesRaw = String(formData.get("knownCodes") || "[]");

    let knownCodes: string[] = [];
    try {
      const parsed = JSON.parse(knownCodesRaw);
      if (Array.isArray(parsed)) knownCodes = parsed.map(String);
    } catch {
      knownCodes = [];
    }

    let icsText = "";

    if (file && file.size > 0) {
      icsText = await file.text();
    } else if (rawUrl) {
      const normalizedUrl = rawUrl.replace(/^webcal:\/\//i, "https://");
      if (!/^https?:\/\//i.test(normalizedUrl)) {
        return NextResponse.json(
          { error: "Calendar feed URL must start with https:// or webcal://." },
          { status: 400 }
        );
      }

      const res = await fetch(normalizedUrl, {
        headers: { Accept: "text/calendar, text/plain, */*" },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        return NextResponse.json(
          { error: `Could not fetch calendar feed (HTTP ${res.status}). Check that the URL is public/exportable.` },
          { status: 502 }
        );
      }
      icsText = await res.text();
    } else {
      return NextResponse.json(
        { error: "Paste an .ics calendar feed URL or upload an .ics file." },
        { status: 400 }
      );
    }

    if (!icsText.includes("BEGIN:VCALENDAR")) {
      return NextResponse.json(
        { error: "That source did not return a valid .ics calendar feed." },
        { status: 400 }
      );
    }

    const events = parseIcsEvents(icsText, knownCodes);
    return NextResponse.json({
      count: events.length,
      events,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to import calendar feed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}