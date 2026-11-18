import { NextResponse } from "next/server";
import type { Assignment, GradeCategory, GradeScaleEntry, CoursePolicy } from "@/lib/types";
import { DEFAULT_GRADE_SCALE } from "@/lib/types";

interface RawParsedCategory {
  name: string;
  weight: number;
}

interface RawParsedAssignment {
  title: string;
  type?: "exam" | "quiz" | "lab" | "paper" | "homework" | "project" | "reading";
  categoryName: string;
  dueDate?: string;
  dueTime?: string;
  pointsPossible?: number;
  description?: string;
  sourceQuote?: string;
  sourcePage?: number;
  confidence?: "high" | "medium" | "low";
}

interface RawParsedGradeScale {
  letter: string;
  minPercent: number;
  qpr: number;
}

interface RawGeminiPayload {
  courseCode?: string;
  courseName?: string;
  credits?: number;
  term?: string;
  instructor?: string;
  instructorEmail?: string;
  officeLocation?: string;
  officeHours?: string;
  schedule?: string;
  room?: string;
  summary?: string;
  policies?: CoursePolicy;
  categories?: RawParsedCategory[];
  assignments?: RawParsedAssignment[];
  gradeScale?: RawParsedGradeScale[];
  warnings?: string[];
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

const SUPPORTED_BINARY_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
]);

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return "text/plain";
  }
  return "application/octet-stream";
}

function normalizeDate(input: string): string {
  const trimmed = (input || "").trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear() < 2000 ? 2026 : parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return "";
}

function buildStructuredResult(
  payload: RawGeminiPayload,
  mode: "gemini" | "local",
  fileName?: string,
  fallbackCode?: string,
  fallbackName?: string
) {
  const stamp = Date.now();

  const categories: GradeCategory[] = (payload.categories ?? [])
    .filter((c) => c.name && Number(c.weight) > 0)
    .map((c, idx) => ({
      id: `cat-${stamp}-${idx}`,
      name: String(c.name).trim(),
      weight: Math.round(Number(c.weight) * 10) / 10,
    }));

  const findCategory = (categoryName: string): { id: string; name: string } => {
    if (categories.length === 0) return { id: "", name: categoryName || "Coursework" };
    const target = (categoryName || "").toLowerCase().trim();
    const exact = categories.find((c) => c.name.toLowerCase() === target);
    if (exact) return { id: exact.id, name: exact.name };
    const partial = categories.find(
      (c) =>
        c.name.toLowerCase().includes(target) ||
        target.includes(c.name.toLowerCase())
    );
    return partial
      ? { id: partial.id, name: partial.name }
      : { id: categories[0].id, name: categories[0].name };
  };

  const assignments: Array<Omit<Assignment, "id"> & { categoryName: string }> = (
    payload.assignments ?? []
  )
    .filter((a) => a.title && String(a.title).trim().length > 0)
    .map((a) => {
      const matchedCat = findCategory(a.categoryName);
      const dueDate = normalizeDate(String(a.dueDate || ""));
      return {
        title: String(a.title).trim(),
        type: a.type || "homework",
        categoryId: matchedCat.id,
        categoryName: matchedCat.name,
        dueDate,
        dueTime: a.dueTime && /^\d{2}:\d{2}$/.test(a.dueTime) ? a.dueTime : "23:59",
        pointsEarned: null,
        pointsPossible: Number(a.pointsPossible) > 0 ? Number(a.pointsPossible) : 100,
        status: "Pending",
        description: a.description ? String(a.description).trim() : undefined,
        sourceQuote: a.sourceQuote ? String(a.sourceQuote).trim() : undefined,
        sourcePage: Number(a.sourcePage) > 0 ? Number(a.sourcePage) : 1,
        confidence: dueDate ? a.confidence || "high" : "low",
        source: "Syllabus AI",
      };
    });

  const gradeScale: GradeScaleEntry[] =
    Array.isArray(payload.gradeScale) && payload.gradeScale.length > 0
      ? payload.gradeScale.map((g) => ({
          letter: String(g.letter),
          minPercent: Number(g.minPercent) || 0,
          qpr: Number(g.qpr) || 0,
        }))
      : DEFAULT_GRADE_SCALE;

  const warnings: string[] = Array.isArray(payload.warnings) ? [...payload.warnings] : [];
  const totalWeight = categories.reduce((sum, c) => sum + c.weight, 0);
  if (categories.length > 0 && Math.abs(totalWeight - 100) > 0.5) {
    warnings.unshift(
      `Grade weights total ${totalWeight}% instead of 100%. Review and adjust before importing.`
    );
  }
  const undatedCount = assignments.filter((a) => !a.dueDate).length;
  if (undatedCount > 0) {
    warnings.push(
      `${undatedCount} extracted item${undatedCount > 1 ? "s have" : " has"} no exact date in the syllabus — fill in dates before importing.`
    );
  }

  const courseCode =
    (payload.courseCode ? String(payload.courseCode).trim().toUpperCase() : "") ||
    fallbackCode?.trim().toUpperCase() ||
    undefined;
  const courseName =
    (payload.courseName ? String(payload.courseName).trim() : "") ||
    fallbackName?.trim() ||
    undefined;
  const credits = Number(payload.credits) > 0 ? Number(payload.credits) : 3;

  const course = {
    code: courseCode || "COURSE",
    name: courseName || courseCode || "New Course",
    credits,
    term: payload.term ? String(payload.term).trim() : "",
    instructor: payload.instructor ? String(payload.instructor).trim() : "",
    instructorEmail: payload.instructorEmail ? String(payload.instructorEmail).trim() : "",
    officeLocation: payload.officeLocation ? String(payload.officeLocation).trim() : "",
    officeHours: payload.officeHours ? String(payload.officeHours).trim() : "",
    schedule: payload.schedule ? String(payload.schedule).trim() : "",
    room: payload.room ? String(payload.room).trim() : "",
  };

  return {
    mode,
    fileName: fileName || "Pasted Syllabus",
    courseCode,
    courseName,
    credits,
    summary: payload.summary || "",
    course,
    policies: payload.policies || {},
    categories,
    assignments,
    gradeScale,
    warnings,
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

  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const codeMatch = text.match(/\b([A-Z]{2,4}\s?\d{3}[A-Z]?)\b/);

  const assignments: RawParsedAssignment[] = [];
  const monthRegex =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i;
  const isoRegex = /\b(\d{4}-\d{2}-\d{2})\b/;
  const slashRegex = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;

  const inferType = (
    title: string
  ): "exam" | "quiz" | "lab" | "paper" | "homework" | "project" | "reading" => {
    const lower = title.toLowerCase();
    if (/final|midterm|exam|test/.test(lower)) return "exam";
    if (/quiz/.test(lower)) return "quiz";
    if (/lab/.test(lower)) return "lab";
    if (/paper|essay|memo|report/.test(lower)) return "paper";
    if (/project|capstone|presentation/.test(lower)) return "project";
    if (/read|chapter|ch\./.test(lower)) return "reading";
    return "homework";
  };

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
      const found = categories.find((c) => /paper|essay|project|case/i.test(c.name));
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
        type: inferType(cleanTitle),
        categoryName: matchCategoryByKeyword(cleanTitle),
        dueDate: dateStr,
        dueTime: "23:59",
        pointsPossible,
        sourceQuote: line.slice(0, 180),
        sourcePage: 1,
        confidence: "medium",
      });
    }
  }

  return {
    courseCode: codeMatch ? codeMatch[1].replace(/\s+/g, "") : undefined,
    instructorEmail: emailMatch ? emailMatch[0] : undefined,
    summary: "Parsed plain-text syllabus locally (AI key unavailable or busy).",
    categories,
    assignments,
    warnings: ["Parsed with local fallback rules — double-check dates and weights."],
  };
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const rawText = String(formData.get("rawText") || formData.get("text") || "").trim();
    const fallbackCode = String(formData.get("courseCode") || "");
    const fallbackName = String(formData.get("courseName") || "");

    if (rawText.startsWith("%PDF-") || rawText.includes("obj << /Type /Catalog")) {
      return NextResponse.json(
        {
          error:
            "It looks like you pasted raw PDF code into the text box. Upload the PDF using the file drop zone instead.",
        },
        { status: 400 }
      );
    }

    const hasFile = Boolean(file && file.size > 0);
    if (!hasFile && !rawText) {
      return NextResponse.json(
        { error: "Upload a syllabus file (PDF, image, text) or paste syllabus text first." },
        { status: 400 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "")
      .replace(/^["']|["']$/g, "")
      .trim();

    let plainTextContent = rawText;
    let binaryInlinePart: { inlineData: { mimeType: string; data: string } } | null = null;

    if (hasFile && file) {
      const mimeType = inferMimeType(file);
      if (mimeType.startsWith("text/")) {
        const fileText = await file.text();
        plainTextContent = [rawText, fileText].filter(Boolean).join("\n\n");
      } else if (SUPPORTED_BINARY_MIMES.has(mimeType)) {
        const arrayBuffer = await file.arrayBuffer();
        const base64Data = Buffer.from(arrayBuffer).toString("base64");
        binaryInlinePart = {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        };
      } else {
        return NextResponse.json(
          {
            error: `Unsupported file type (${mimeType}). Upload a PDF, PNG/JPG screenshot, or TXT file—or paste the text directly.`,
          },
          { status: 400 }
        );
      }
    }

    if (!apiKey) {
      if (binaryInlinePart && !plainTextContent) {
        return NextResponse.json(
          {
            error:
              "GEMINI_API_KEY is missing in .env.local. Add it to parse PDFs and screenshots, or paste plain text instead.",
          },
          { status: 500 }
        );
      }
      const localParsed = parseSyllabusLocally(plainTextContent);
      return NextResponse.json(
        buildStructuredResult(localParsed, "local", file?.name, fallbackCode, fallbackName)
      );
    }

    const prompt = `You are a precision academic syllabus parser for the United States Naval Academy (USNA).
Extract ALL available course logistics accurately. Never fabricate dates, weights, or policies that are not in the syllabus.

Extract:
1. Course Identity: "courseCode" (e.g. "SM221", "HH215", "SI340"), "courseName", "credits" (default 3), "term" (e.g. "Fall 2026").
2. People & Places: "instructor", "instructorEmail", "officeLocation", "officeHours", "schedule" (e.g. "MWF 0955-1045"), "room" (e.g. "Chauvenet 214").
3. Course Policies: "policies" object with "latePolicy", "attendancePolicy", "dropPolicy" (e.g. lowest quiz dropped), and exact verbatim "sourceQuote".
4. Grade Breakdown: "categories" with percentage "weight" (0-100).
5. Grade Scale: "gradeScale" with "letter", "minPercent", and USNA "qpr" (4.0 scale) if explicitly listed; otherwise omit.
6. Key Dates / Deliverables: "assignments" — extract EVERY exam, quiz, lab, paper, project, homework, or milestone.
   - Normalize "dueDate" to "YYYY-MM-DD" using the syllabus semester year. If no concrete date exists, leave "dueDate" as "" and set "confidence": "low".
   - Set "categoryName" to match one of your extracted "categories".
   - Include verbatim "sourceQuote" (the exact short line/table row from the syllabus) and 1-indexed "sourcePage" for EVERY item.
7. "summary": 1-2 sentence overview of the course & grading structure.
8. "warnings": any ambiguities, missing dates, or weight mismatches.

Return ONLY valid JSON matching this exact schema:
{
  "courseCode": "string",
  "courseName": "string",
  "credits": 3,
  "term": "string",
  "instructor": "string",
  "instructorEmail": "string",
  "officeLocation": "string",
  "officeHours": "string",
  "schedule": "string",
  "room": "string",
  "summary": "string",
  "policies": {
    "latePolicy": "string",
    "attendancePolicy": "string",
    "dropPolicy": "string",
    "sourceQuote": "string"
  },
  "categories": [{ "name": "string", "weight": 30 }],
  "assignments": [
    {
      "title": "string",
      "type": "exam" | "quiz" | "lab" | "paper" | "homework" | "project" | "reading",
      "categoryName": "string",
      "dueDate": "YYYY-MM-DD",
      "dueTime": "23:59",
      "pointsPossible": 100,
      "description": "optional short note",
      "sourceQuote": "exact short line from syllabus",
      "sourcePage": 1,
      "confidence": "high" | "medium" | "low"
    }
  ],
  "gradeScale": [
    { "letter": "A", "minPercent": 93, "qpr": 4.0 }
  ],
  "warnings": ["string"]
}`;

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];

    if (binaryInlinePart) {
      parts.push(binaryInlinePart);
    }
    if (plainTextContent) {
      parts.push({ text: `SYLLABUS TEXT:\n${plainTextContent}` });
    }

    const envModel = (process.env.GEMINI_MODEL || "")
      .replace(/^["']|["']$/g, "")
      .replace(/^models\//, "")
      .trim();

    const modelsToTry = Array.from(
      new Set([
        ...(envModel ? [envModel] : []),
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-flash-latest",
      ])
    );

    const callModel = async (
      model: string
    ): Promise<{ ok: boolean; status: number; data?: GeminiResponse; detail?: string }> => {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        });

        if (res.ok) {
          return { ok: true, status: res.status, data: await res.json() };
        }

        const rawErr = await res.text();
        let detail = rawErr.slice(0, 300);
        try {
          const parsedErr = JSON.parse(rawErr) as { error?: { message?: string } };
          if (parsedErr?.error?.message) {
            detail = parsedErr.error.message;
          }
        } catch {
          // keep raw text snippet
        }

        console.error(`[parse-syllabus] ${model} HTTP ${res.status}:`, detail);
        return { ok: false, status: res.status, detail };
      } catch (fetchErr) {
        const detail = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
        console.error(`[parse-syllabus] ${model} fetch failed:`, detail);
        return { ok: false, status: 0, detail };
      }
    };

    let geminiJson: GeminiResponse | null = null;
    let lastErrorStatus = 0;
    let lastErrorDetail = "";

    for (const model of modelsToTry) {
      const attempt = await callModel(model);
      if (attempt.ok && attempt.data) {
        geminiJson = attempt.data;
        break;
      }
      lastErrorStatus = attempt.status;
      lastErrorDetail = attempt.detail || "";
      if (attempt.status && ![404, 429, 500, 503].includes(attempt.status)) {
        break;
      }
    }

    // Auto-discover an available generateContent model for this API key if hardcoded names 404
    if (!geminiJson && lastErrorStatus === 404) {
      try {
        const listRes = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
          headers: { "x-goog-api-key": apiKey },
          signal: AbortSignal.timeout(10000),
        });
        if (listRes.ok) {
          const listData = (await listRes.json()) as {
            models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
          };
          const discovered = (listData.models || [])
            .filter(
              (m) =>
                m.name &&
                m.supportedGenerationMethods?.includes("generateContent") &&
                /gemini/i.test(m.name) &&
                !/embedding|tts|image|audio|live|aqa/i.test(m.name)
            )
            .sort(
              (a, b) =>
                Number(/flash/i.test(b.name || "")) - Number(/flash/i.test(a.name || ""))
            )
            .map((m) => (m.name || "").replace(/^models\//, ""))
            .find((name) => !modelsToTry.includes(name));

          if (discovered) {
            const retry = await callModel(discovered);
            if (retry.ok && retry.data) {
              geminiJson = retry.data;
            } else {
              lastErrorStatus = retry.status;
              lastErrorDetail = retry.detail || lastErrorDetail;
            }
          }
        }
      } catch (discoverErr) {
        console.error("[parse-syllabus] model discovery failed:", discoverErr);
      }
    }

    if (!geminiJson) {
      if (plainTextContent) {
        const localParsed = parseSyllabusLocally(plainTextContent);
        return NextResponse.json(
          buildStructuredResult(localParsed, "local", file?.name, fallbackCode, fallbackName)
        );
      }
      return NextResponse.json(
        {
          error: `AI parser failed (status ${lastErrorStatus || "network/SSL"}): ${lastErrorDetail || "Check server terminal logs."}`,
        },
        { status: 502 }
      );
    }

    const rawOutput = String(geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsedPayload: RawGeminiPayload = JSON.parse(rawOutput);

    return NextResponse.json(
      buildStructuredResult(parsedPayload, "gemini", file?.name, fallbackCode, fallbackName)
    );
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return NextResponse.json(
        {
          error:
            "Syllabus parsing timed out after 45s. Try uploading a smaller PDF or pasting the text.",
        },
        { status: 504 }
      );
    }
    const message = err instanceof Error ? err.message : "Failed to parse syllabus.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}