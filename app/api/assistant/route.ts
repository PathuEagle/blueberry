import { NextResponse } from "next/server";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface ProposedAction {
  type:
    | "add_assignment"
    | "update_assignment_status"
    | "update_assignment_date"
    | "update_assignment_grade";
  summary: string;
  courseCode: string;
  assignmentId?: string;
  title: string;
  categoryName?: string;
  dueDate?: string;
  dueTime?: string;
  pointsEarned?: number;
  pointsPossible?: number;
  status?: "Pending" | "Submitted" | "Graded";
}

interface AssistantPayload {
  reply?: string;
  citations?: Array<{
    courseCode: string;
    label: string;
    quote?: string;
  }>;
  proposedAction?: ProposedAction | null;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      messages?: ChatTurn[];
      coursesContext?: unknown[];
      todayIso?: string;
      dayOfWeek?: string;
    };

    const messages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
    const coursesContext = Array.isArray(body.coursesContext) ? body.coursesContext : [];
    const todayIso = body.todayIso || new Date().toISOString().slice(0, 10);
    const dayOfWeek = body.dayOfWeek || "";

    if (messages.length === 0) {
      return NextResponse.json({ error: "Enter a question first." }, { status: 400 });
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

    const systemPrompt = `You are "Ask Blueberry", a grounded academic & schedule assistant for a Midshipman at the United States Naval Academy (USNA).

TODAY'S DATE: ${todayIso}${dayOfWeek ? ` (${dayOfWeek})` : ""} (Annapolis, MD / America/New_York)

STUDENT'S LIVE COURSE DATA (JSON):
${JSON.stringify(coursesContext)}

STRICT RULES:
1. Answer ONLY using the live course data above. Never invent dates, policies, office hours, rooms, or grades that are not present in the JSON.
2. If a requested detail (e.g., a late policy or office hours) is missing from a course, clearly state that it isn't saved in Blueberry yet and suggest uploading the syllabus or clicking "Edit Course".
3. Be concise, direct, and easy to scan (use short bullet points with dates and course codes when listing deadlines or policies).
4. Include "citations" whenever you reference a syllabus policy, sourceQuote, or specific course detail.
5. ACTIONS: Only populate "proposedAction" if the user EXPLICITLY asks to modify their schedule or grades (e.g., "add a quiz", "mark Exam 2 submitted", "move Lab 4 to Friday", "log 95/100 on Quiz 6").
   - For updates, ALWAYS copy the exact "id" from the JSON into "assignmentId" and the exact "code" into "courseCode".
   - Convert relative dates ("next Friday", "tomorrow") into exact "YYYY-MM-DD" using TODAY'S DATE above.
   - If the user is only asking a question, set "proposedAction": null.

Return ONLY valid JSON matching this schema:
{
  "reply": "string (concise plain text or bullet points using '-')",
  "citations": [
    {
      "courseCode": "string",
      "label": "short label e.g. Late Policy or Exam #2 (p. 2)",
      "quote": "optional short verbatim quote from the JSON"
    }
  ],
  "proposedAction": null | {
    "type": "add_assignment" | "update_assignment_status" | "update_assignment_date" | "update_assignment_grade",
    "summary": "short 1-line human description of what will change",
    "courseCode": "exact course code from JSON",
    "assignmentId": "exact assignment id when updating an existing item",
    "title": "assignment title",
    "categoryName": "matching category name when adding",
    "dueDate": "YYYY-MM-DD",
    "dueTime": "HH:MM",
    "pointsEarned": 95,
    "pointsPossible": 100,
    "status": "Pending" | "Submitted" | "Graded"
  }
}`;

    const transcript = messages
      .map((m) => `${m.role === "user" ? "STUDENT" : "ASSISTANT"}: ${m.content}`)
      .join("\n\n");

    const parts = [{ text: `${systemPrompt}\n\nCONVERSATION:\n${transcript}` }];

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

    const callModel = async (model: string) => {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            signal: AbortSignal.timeout(30000),
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig: {
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (res.ok) {
          return { ok: true, status: res.status, data: (await res.json()) as GeminiResponse };
        }
        const rawErr = await res.text();
        return { ok: false, status: res.status, detail: rawErr.slice(0, 250) };
      } catch (err) {
        return {
          ok: false,
          status: 0,
          detail: err instanceof Error ? err.message : String(err),
        };
      }
    };

    let geminiJson: GeminiResponse | null = null;
    let lastStatus = 0;
    let lastDetail = "";

    for (const model of modelsToTry) {
      const attempt = await callModel(model);
      if (attempt.ok && attempt.data) {
        geminiJson = attempt.data;
        break;
      }
      lastStatus = attempt.status;
      lastDetail = attempt.detail || "";
      if (attempt.status && ![404, 429, 500, 503].includes(attempt.status)) break;
    }

    if (!geminiJson) {
      return NextResponse.json(
        { error: `Assistant request failed (${lastStatus || "network"}): ${lastDetail}` },
        { status: 502 }
      );
    }

    const rawText = String(geminiJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(rawText) as AssistantPayload;

    return NextResponse.json({
      reply: parsed.reply || "I couldn't generate a response from your course data.",
      citations: Array.isArray(parsed.citations) ? parsed.citations : [],
      proposedAction: parsed.proposedAction || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Assistant error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}