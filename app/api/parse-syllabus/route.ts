import { NextResponse } from "next/server";
import type { Assignment, GradeCategory } from "@/lib/types";

interface RawParsedCategory {
  name: string;
  weight: number;
}

interface RawParsedAssignment {
  title: string;
  categoryName: string;
  dueDate: string;
  dueTime?: string;
  pointsPossible?: number;
  description?: string;
}

interface RawGeminiPayload {
  summary?: string;
  categories?: RawParsedCategory[];
  assignments?: RawParsedAssignment[];
}

function normalizeDate(input: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const parsed = new Date(input);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear() < 2000 ? 2026 : parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return "2026-12-01";
}

function buildStructuredResult(
  payload: RawGeminiPayload,
  mode: "gemini" | "local"
) {
  const stamp = Date.now();

  const categories: GradeCategory[] = (payload.categories ?? [])
    .filter((c) => c.name && Number(c.weight) > 0)
    .map((c, idx) => ({
      id: `cat-${stamp}-${idx}`,
      name: String(c.name).trim(),
      weight: Math.round(Number(c.weight)),
    }));

  const findCategoryId = (categoryName: string): string => {
    if (categories.length === 0) return "";
    const target = (categoryName || "").toLowerCase().trim();
    const exact = categories.find((c) => c.name.toLowerCase() === target);
    if (exact) return exact.id;
    const partial = categories.find(
      (c) =>
        c.name.toLowerCase().includes(target) ||
        target.includes(c.name.toLowerCase())
    );
    return partial ? partial.id : categories[0].id;
  };

  const assignments: Omit<Assignment, "id">[] = (payload.assignments ?? [])
    .filter((a) => a.title && String(a.title).trim().length > 0)
    .map((a) => ({
      title: String(a.title).trim(),
      categoryId: findCategoryId(a.categoryName),
      dueDate: normalizeDate(String(a.dueDate || "")),
      dueTime:
        a.dueTime && /^\d{2}:\d{2}$/.test(a.dueTime) ? a.dueTime : "23:59",
      pointsEarned: null,
      pointsPossible:
        Number(a.pointsPossible) > 0 ? Number(a.pointsPossible) : 100,
      status: "Pending",
      description: a.description ? String(a.description).trim() : undefined,
      source: "Syllabus AI",
    }));

  return {
    mode,
    summary: payload.summary || "",
    categories,
    assignments,
  };
}

// Local deterministic parser used when no API key is configured
function parseSyllabusLocally(text: string): RawGeminiPayload {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const categories: RawParsedCategory[] = [];
  const seenCats = new Set<string>();

  for (const line of lines) {
    const weightMatch = line.match(
      /^[-•*]?\s*([A-Za-z][A-Za-z0-9\s/&'-]{1,36}?)\s*[:–—-]\s*(\d{1,3})\s*%/
    );
    if (weightMatch) {
      const name = weightMatch[1].trim();
      const weight = Number(weightMatch[2]);
      if (weight > 0 && weight <= 100 && !seenCats.has(name.toLowerCase())) {
        seenCats.add(name.toLowerCase());
        categories.push({ name, weight });
      }
    }
  }

  const assignments: RawParsedAssignment[] = [];
  const monthRegex =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i;
  const isoRegex = /\b(\d{4}-\d{2}-\d{2})\b/;
  const slashRegex = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;

  const matchCategoryByKeyword = (title: string): string => {
    const lower = title.toLowerCase();
    for (const cat of categories) {
      const words = cat.name.toLowerCase().split(/\s+/);
      if (words.some((w) => w.length > 3 && lower.includes(w.slice(0, -1)))) {
        return cat.name;
      }
    }
    if (/final|midterm|exam|test/i.test(lower)) {
      const found = categories.find((c) => /exam|test|final/i.test(c.name));
      if (found) return found.name;
    }
    if (/lab/i.test(lower)) {
      const found = categories.find((c) => /lab/i.test(c.name));
      if (found) return found.name;
    }
    if (/paper|essay|memo|report|project/i.test(lower)) {
      const found = categories.find((c) =>
        /paper|essay|project|case/i.test(c.name)
      );
      if (found) return found.name;
    }
    if (/quiz/i.test(lower)) {
      const found = categories.find((c) => /quiz/i.test(c.name));
      if (found) return found.name;
    }
    return categories[0]?.name || "Coursework";
  };

  for (const line of lines) {
    if (line.includes("%") && line.length < 45) continue;

    let dateStr: string | null = null;
    const mMatch = line.match(monthRegex);
    const iMatch = line.match(isoRegex);
    const sMatch = line.match(slashRegex);

    if (iMatch) {
      dateStr = iMatch[1];
    } else if (mMatch) {
      const year = mMatch[3] || "2026";
      dateStr = normalizeDate(`${mMatch[1]} ${mMatch[2]}, ${year}`);
    } else if (sMatch) {
      const yr = sMatch[3]
        ? sMatch[3].length === 2
          ? `20${sMatch[3]}`
          : sMatch[3]
        : "2026";
      dateStr = `${yr}-${sMatch[1].padStart(2, "0")}-${sMatch[2].padStart(2, "0")}`;
    }

    if (!dateStr) continue;

    const ptsMatch = line.match(/(\d+)\s*(?:pts|points)/i);
    const pointsPossible = ptsMatch ? Number(ptsMatch[1]) : 100;

    const cleanTitle = line
      .replace(isoRegex, "")
      .replace(monthRegex, "")
      .replace(slashRegex, "")
      .replace(/\(\s*\d+\s*(?:pts|points)\s*\)/i, "")
      .replace(/\b(?:due|on)\b\s*[:–—-]?\s*$/i, "")
      .replace(/^[-•*:\s–—|]+|[-•*:\s–—|]+$/g, "")
      .trim();

    if (cleanTitle.length >= 3) {
      assignments.push({
        title: cleanTitle,
        categoryName: matchCategoryByKeyword(cleanTitle),
        dueDate: dateStr,
        dueTime: "23:59",
        pointsPossible,
      });
    }
  }

  return {
    summary:
      "Parsed using the local text extractor. Add GEMINI_API_KEY in .env.local for full AI PDF and unstructured syllabus parsing.",
    categories,
    assignments,
  };
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const rawText = String(formData.get("text") || "").trim();
    const courseCode = String(formData.get("courseCode") || "");
    const courseName = String(formData.get("courseName") || "");

    const hasFile = file && file.size > 0;
    if (!hasFile && !rawText) {
      return NextResponse.json(
        { error: "Upload a syllabus file or paste syllabus text first." },
        { status: 400 }
      );
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      ""
    ).trim();

    const isPdf =
      hasFile &&
      (file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf"));

    // Read non-PDF file content as UTF-8 text
    let combinedText = rawText;
    if (hasFile && !isPdf) {
      const fileText = await file.text();
      combinedText = [rawText, fileText].filter(Boolean).join("\n\n");
    }

    // Fall back to local parser if no API key is present
    if (!apiKey) {
      if (isPdf && !combinedText) {
        return NextResponse.json(
          {
            error:
              "PDF parsing requires GEMINI_API_KEY in your .env.local file. Add your key and restart the dev server, or paste the syllabus text below to test immediately.",
          },
          { status: 400 }
        );
      }
      const localParsed = parseSyllabusLocally(combinedText);
      return NextResponse.json(buildStructuredResult(localParsed, "local"));
    }

    const prompt = `You are an academic syllabus parser for the United States Naval Academy (course: ${courseCode} ${courseName}).
Extract:
1. "categories": the grading breakdown categories and percentage weights (numbers adding up to 100 when available).
2. "assignments": every dated exam, quiz, paper, lab, homework, brief, or deliverable found in the syllabus schedule/calendar.
3. "summary": a concise 1-2 sentence overview of the course grading policy and schedule.

Rules:
- Use ISO dates "YYYY-MM-DD". Assume Academic Year 2026-2027 (Fall 2026 = Aug-Dec 2026, Spring 2027 = Jan-May 2027) if the year is omitted.
- Use 24-hour "HH:MM" for dueTime (default "23:59" if unspecified).
- Match each assignment's "categoryName" to one of the extracted category names.
- Estimate "pointsPossible" as 100 if not explicitly specified.

Return ONLY valid JSON matching this schema:
{
  "summary": "string",
  "categories": [{ "name": "string", "weight": 30 }],
  "assignments": [
    {
      "title": "string",
      "categoryName": "string",
      "dueDate": "YYYY-MM-DD",
      "dueTime": "23:59",
      "pointsPossible": 100,
      "description": "optional short note"
    }
  ]
}`;

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];

    if (isPdf && file) {
      const arrayBuffer = await file.arrayBuffer();
      const base64Data = Buffer.from(arrayBuffer).toString("base64");
      parts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: base64Data,
        },
      });
    }

    if (combinedText) {
      parts.push({ text: `SYLLABUS CONTENT:\n${combinedText}` });
    }

    const isVertexKey = apiKey.startsWith("AQ.");
    const encodedKey = encodeURIComponent(apiKey);
    const endpoint = isVertexKey
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodedKey}`
      : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodedKey}`;

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      return NextResponse.json(
        {
          error: `Gemini API error (${geminiRes.status}): ${errBody.slice(0, 240)}`,
        },
        { status: 502 }
      );
    }

    const geminiJson = await geminiRes.json();
    const rawOutput = String(
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}"
    )
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsedPayload: RawGeminiPayload = JSON.parse(rawOutput);

    return NextResponse.json(buildStructuredResult(parsedPayload, "gemini"));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse syllabus.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}