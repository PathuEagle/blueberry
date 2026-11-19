import { NextResponse } from "next/server";

interface RawGradebookItem {
  title: string;
  dueDate?: string;
  dueTime?: string;
  pointsEarned?: number | null;
  pointsPossible?: number;
  status?: "Graded" | "Submitted" | "Pending";
  categoryName?: string;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

const SUPPORTED_BINARY_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "application/pdf",
]);

function normalizeDate(input: string): string {
  const trimmed = (input || "").trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Handle MM/DD/YY or MM/DD/YYYY (e.g., 10/14/26, 11/2/26)
  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const year = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    return `${year}-${slash[1].padStart(2, "0")}-${slash[2].padStart(2, "0")}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear() < 2000 ? 2026 : parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return "";
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const rawText = String(formData.get("rawText") || "").trim();
    const categoriesRaw = String(formData.get("categories") || "[]");

    let categoryNames: string[] = [];
    try {
      const parsed = JSON.parse(categoriesRaw);
      if (Array.isArray(parsed)) categoryNames = parsed.map(String);
    } catch {
      categoryNames = [];
    }

    const hasFile = Boolean(file && file.size > 0);
    if (!hasFile && !rawText) {
      return NextResponse.json(
        { error: "Paste a gradebook screenshot (Ctrl+V), drop an image, or paste gradebook text." },
        { status: 400 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "")
      .replace(/^["']|["']$/g, "")
      .trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is missing in .env.local." },
        { status: 500 }
      );
    }

    const parts: Array<Record<string, unknown>> = [
      {
        text: `You are extracting assignment rows from a university LMS gradebook (such as Blackboard Ultra, Google Classroom, or Canvas).

Existing weighted grade categories for this course: ${
          categoryNames.length > 0 ? JSON.stringify(categoryNames) : '["Coursework"]'
        }

Rules:
1. Extract EVERY visible assignment/exam/quiz/lab row.
2. "title": Exact item name (e.g., "Exam #2", "Quiz #6 (16.3-16.5)").
3. "dueDate": Convert to "YYYY-MM-DD" (e.g., "10/14/26" -> "2026-10-14", "11/2/26" -> "2026-11-02"). Leave "" if no date is shown.
4. "pointsEarned" and "pointsPossible":
   - Parse fractions like "98 / 100" -> pointsEarned: 98, pointsPossible: 100.
   - Allow extra credit where pointsEarned > pointsPossible (e.g., "108 / 100" -> pointsEarned: 108, pointsPossible: 100).
   - If ungraded (e.g., "- / 100" or blank), set pointsEarned: null and pointsPossible to the denominator (or 100 if unknown).
5. "status":
   - If a numeric score is present in the Grade column (even if the Status column is blank), set status: "Graded".
   - If the row says "Submitted", "Needs Grading", or "Turned In" with no score yet, set status: "Submitted".
   - Otherwise (unopened, missing, upcoming, not submitted, "- / 100"), set status: "Pending".
6. "categoryName": Pick the best matching category name from the provided list above (e.g., match "Exam #2" to an Exams category, "Quiz #5" to Quizzes).

Return ONLY valid JSON:
{
  "items": [
    {
      "title": "string",
      "dueDate": "YYYY-MM-DD",
      "dueTime": "23:59",
      "pointsEarned": 98,
      "pointsPossible": 100,
      "status": "Graded" | "Submitted" | "Pending",
      "categoryName": "string"
    }
  ]
}`,
      },
    ];

    if (hasFile && file) {
      const mimeType = file.type || "image/png";
      if (mimeType.startsWith("text/")) {
        parts.push({ text: `GRADEBOOK TEXT:\n${await file.text()}` });
      } else if (SUPPORTED_BINARY_MIMES.has(mimeType)) {
        const buffer = Buffer.from(await file.arrayBuffer());
        parts.push({
          inlineData: {
            mimeType,
            data: buffer.toString("base64"),
          },
        });
      } else {
        return NextResponse.json(
          { error: `Unsupported file type (${mimeType}). Upload PNG, JPG, WebP, PDF, or TXT.` },
          { status: 400 }
        );
      }
    }

    if (rawText) {
      parts.push({ text: `GRADEBOOK TEXT:\n${rawText}` });
    }

    const envModel = (process.env.GEMINI_MODEL || "")
      .replace(/^["']|["']$/g, "")
      .replace(/^models\//, "")
      .trim();

    const modelsToTry = Array.from(
      new Set([
        ...(envModel ? [envModel] : []),
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-4-hydrogen",
      ])
    );

    let geminiJson: GeminiResponse | null = null;
    let lastStatus = 0;
    let lastDetail = "";

    for (const model of modelsToTry) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            signal: AbortSignal.timeout(45000),
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (res.ok) {
          geminiJson = await res.json();
          break;
        }
        lastStatus = res.status;
        lastDetail = (await res.text()).slice(0, 250);
        if (![404, 429, 500, 503].includes(res.status)) break;
      } catch (err) {
        lastDetail = err instanceof Error ? err.message : String(err);
      }
    }

    if (!geminiJson) {
      return NextResponse.json(
        { error: `Gradebook parser failed (${lastStatus || "network"}): ${lastDetail}` },
        { status: 502 }
      );
    }

    const rawOutput = String(geminiJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(rawOutput) as { items?: RawGradebookItem[] };

    const items = (parsed.items || [])
      .filter((item) => item.title && String(item.title).trim().length > 0)
      .map((item) => {
        const earned =
          item.pointsEarned !== null &&
          item.pointsEarned !== undefined &&
          !Number.isNaN(Number(item.pointsEarned))
            ? Number(item.pointsEarned)
            : null;
        const possible =
          Number(item.pointsPossible) > 0 ? Number(item.pointsPossible) : 100;
        const status: "Graded" | "Submitted" | "Pending" =
          earned !== null
            ? "Graded"
            : item.status === "Submitted"
            ? "Submitted"
            : "Pending";

        return {
          title: String(item.title).trim(),
          dueDate: normalizeDate(String(item.dueDate || "")),
          dueTime:
            item.dueTime && /^\d{2}:\d{2}$/.test(item.dueTime)
              ? item.dueTime
              : "23:59",
          pointsEarned: earned,
          pointsPossible: possible,
          status,
          categoryName: item.categoryName || categoryNames[0] || "Coursework",
        };
      });

    return NextResponse.json({ count: items.length, items });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse gradebook.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}