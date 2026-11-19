import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { NextResponse } from "next/server";

dns.setDefaultResultOrder("ipv4first");

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:MM
  description: string;
  matchedCourseCode: string;
  rawSummary: string;
}

function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (
    err as Error & { cause?: { code?: string; message?: string } }
  ).cause;
  const code = cause?.code ? `[${cause.code}] ` : "";
  const causeMsg = cause?.message ? ` (${cause.message})` : "";
  return `${code}${err.message}${causeMsg}`;
}

function fetchViaNodeHttps(
  targetUrl: string,
  redirectsLeft = 5
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === "http:" ? http : https;

    const req = transport.request(
      parsed,
      {
        method: "GET",
        family: 4,
        timeout: 20000,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Blueberry/1.0",
          Accept: "text/calendar, text/plain, */*",
        },
        ...(parsed.protocol === "https:" ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location;

        if (
          [301, 302, 303, 307, 308].includes(status) &&
          location &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(location, parsed).toString();
          fetchViaNodeHttps(nextUrl, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          resolve({ status, body: Buffer.concat(chunks).toString("utf8") });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Calendar feed request timed out after 20s."));
    });
    req.on("error", reject);
    req.end();
  });
}

async function fetchCalendarText(normalizedUrl: string): Promise<{
  status: number;
  body: string;
}> {
  try {
    const res = await fetch(normalizedUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Blueberry/1.0",
        Accept: "text/calendar, text/plain, */*",
      },
    });
    return { status: res.status, body: await res.text() };
  } catch (primaryErr) {
    console.warn(
      "[import-ics] standard fetch failed, retrying via node:https:",
      describeError(primaryErr)
    );
    return await fetchViaNodeHttps(normalizedUrl);
  }
}

function unfoldIcsLines(raw: string): string[] {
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
  const dateTime = val.match(
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/
  );
  if (dateTime) {
    const [, y, m, d, hh, mm, ss, isUtc] = dateTime;
    if (isUtc) {
      const utcDate = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`);
      if (!Number.isNaN(utcDate.getTime())) {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/New_York",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(utcDate);

        const get = (type: string) =>
          parts.find((p) => p.type === type)?.value || "00";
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

  for (const code of knownCodes) {
    const compact = code.replace(/\s+/g, "").toUpperCase();
    const spaced = compact.replace(/^([A-Z]+)(\d+)/, "$1 $2");
    if (haystack.includes(compact) || haystack.includes(spaced)) {
      return code.toUpperCase();
    }
  }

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
        const matchedCourseCode = detectCourseCode(
          rawSummary,
          description,
          knownCodes
        );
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

      const { status, body } = await fetchCalendarText(normalizedUrl);
      if (status < 200 || status >= 300) {
        return NextResponse.json(
          {
            error: `Could not fetch calendar feed (HTTP ${status}). Verify the URL is active in Blackboard.`,
          },
          { status: 502 }
        );
      }
      icsText = body;
    } else {
      return NextResponse.json(
        { error: "Paste an .ics calendar feed URL or upload an .ics file." },
        { status: 400 }
      );
    }

    if (!icsText.includes("BEGIN:VCALENDAR")) {
      return NextResponse.json(
        {
          error:
            "That URL returned an HTML login page instead of an .ics feed. Open the URL in your browser to download the .ics file, then use Upload .ics File.",
        },
        { status: 400 }
      );
    }

    const events = parseIcsEvents(icsText, knownCodes);
    return NextResponse.json({
      count: events.length,
      events,
    });
  } catch (err) {
    const detail = describeError(err);
    console.error("[import-ics] error:", detail);
    return NextResponse.json({ error: detail }, { status: 502 });
  }
}