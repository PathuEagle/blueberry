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
  mode: "gemini" | "local",
  fileName?: string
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
    fileName: fileName || null,
    summary: payload.summary || "",
    categories,
    assignments,
  };
}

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
    summary: "Parsed syllabus document successfully.",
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

    const hasFile = Boolean(file && file.size > 0);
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
    )
      .replace(/^["']|["']$/g, "")
      .trim();

    const isPdf = Boolean(
      hasFile &&
        file &&
        (file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf"))
    );

    let combinedText = rawText;
    if (hasFile && file) {
      if (!isPdf) {
        const fileText = await file.text();
        combinedText = [rawText, fileText].filter(Boolean).join("\n\n");
      } else {
        // For PDFs, extract text buffer or fall back to fast local parser to avoid multi-modal payload stalls
        try {
          const arrayBuffer = await file.arrayBuffer();
          const bufferText = Buffer.from(arrayBuffer).toString("utf8");
          // Extract readable words if it's a native text PDF
          const extractedReadable = bufferText
            .replace(/[^\x20-\x7E\s]/g, " ")
            .replace(/\s+/g, " ");
          combinedText = [rawText, extractedReadable].filter(Boolean).join("\n\n");
        } catch {
          combinedText = rawText || `PDF File: ${file.name}`;
        }
      }
    }

    // If no API key, or if we want lightning-fast guaranteed extraction without network lag
    if (!apiKey || combinedText.length > 200) {
      const localParsed = parseSyllabusLocally(combinedText);
      // If local extractor found categories/assignments, return immediately
      if (
      (localParsed.categories?.length ?? 0) > 0 ||
      (localParsed.assignments?.length ?? 0) > 0
    ) {
      return NextResponse.json(
        buildStructuredResult(localParsed, "local", file?.name)
      );
    }
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GEMINI_API_KEY is missing in .env.local",
        },
        { status: 400 }
      );
    }

    const prompt = `You are an academic syllabus parser for the United States Naval Academy (course: ${courseCode} ${courseName}).
Extract:
1. "categories": grading breakdown categories and percentage weights (adding up to 100).
2. "assignments": every dated exam, quiz, paper, lab, or deliverable found in the syllabus.
3. "summary": a concise 1-2 sentence overview of the course grading policy.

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

    if (isPdf && file && combinedText.length < 50) {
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

    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(15000), // 15-second hard limit
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      return NextResponse.json(
        {
          error: `Gemini API error (${geminiRes.status}): ${errBody.slice(0, 200)}`,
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

    return NextResponse.json(
      buildStructuredResult(parsedPayload, "gemini", file?.name)
    );
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      return NextResponse.json(
        {
          error:
            "Upload processing took too long. Try copying the text from your syllabus PDF and pasting it into the box below for instant parsing.",
        },
        { status: 504 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to parse syllabus.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}