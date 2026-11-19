import dns from "node:dns";
import { NextResponse } from "next/server";

dns.setDefaultResultOrder("ipv4first");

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

function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (
    err as Error & { cause?: { code?: string; message?: string } }
  ).cause;
  const code = cause?.code ? `[${cause.code}] ` : "";
  const causeMsg = cause?.message ? ` (${cause.message})` : "";
  return `${code}${err.message}${causeMsg}`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      messages?: ChatTurn[];
      coursesContext?: unknown[];
      todayIso?: string;
      dayOfWeek?: string;
    };

    const messages = Array.isArray(body.messages) ? body.messages.slice(-8) : [];
    const coursesContext = Array.isArray(body.coursesContext)
      ? body.coursesContext
      : [];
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

    const systemPrompt = `You are "Ask Blueberry", a fast, grounded academic & schedule assistant for a USNA Midshipman.

TODAY'S DATE: ${todayIso}${dayOfWeek ? ` (${dayOfWeek})` : ""} (America/New_York)

STUDENT'S LIVE COURSE DATA (JSON):
${JSON.stringify(coursesContext)}

RULES:
1. Answer ONLY from the JSON above. Never invent dates, policies, office hours, or grades.
2. If a detail is missing, say it isn't saved in Blueberry yet and suggest uploading the syllabus or clicking "Edit Course".
3. Be concise and scannable (short bullet points with dates and course codes).
4. Include "citations" whenever referencing a syllabus policy or sourceQuote.
5. Only set "proposedAction" when the user explicitly asks to add/update an assignment, date, status, or grade. Copy exact "id" and "code" from the JSON. Otherwise set "proposedAction": null.

Return ONLY valid JSON:
{
  "reply": "string",
  "citations": [{ "courseCode": "string", "label": "string", "quote": "optional string" }],
  "proposedAction": null | {
    "type": "add_assignment" | "update_assignment_status" | "update_assignment_date" | "update_assignment_grade",
    "summary": "1-line description",
    "courseCode": "exact code",
    "assignmentId": "exact id if updating",
    "title": "assignment title",
    "categoryName": "matching category name if adding",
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

    const callModel = async (
      model: string,
      useThinkingConfig = true
    ): Promise<{ ok: boolean; status: number; data?: GeminiResponse; detail?: string }> => {
      const supportsThinkingLevel = /^gemini-(?:3|4)/i.test(model);
      const generationConfig: Record<string, unknown> = {
        responseMimeType: "application/json",
        maxOutputTokens: 1200,
      };
      if (useThinkingConfig && supportsThinkingLevel) {
        generationConfig.thinkingConfig = { thinkingLevel: "low" };
      }

      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              contents: [{ role: "user", parts }],
              generationConfig,
            }),
          }
        );

        if (res.ok) {
          return { ok: true, status: res.status, data: (await res.json()) as GeminiResponse };
        }

        const rawErr = await res.text();
        // If this model rejects thinkingConfig, retry once cleanly without it
        if (res.status === 400 && useThinkingConfig && /thinking/i.test(rawErr)) {
          return callModel(model, false);
        }

        let detail = rawErr.slice(0, 250);
        try {
          const parsedErr = JSON.parse(rawErr) as { error?: { message?: string } };
          if (parsedErr?.error?.message) detail = parsedErr.error.message;
        } catch {
          // keep raw snippet
        }

        console.error(`[assistant] ${model} HTTP ${res.status}:`, detail);
        return { ok: false, status: res.status, detail };
      } catch (err) {
        const detail = describeError(err);
        console.error(`[assistant] ${model} failed:`, detail);
        return { ok: false, status: 0, detail };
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
      // Stop immediately on auth/network/TLS failures instead of timing out 3x
      if (attempt.status === 0 || ![404, 429, 500, 503].includes(attempt.status)) {
        break;
      }
    }

    // Auto-discover an available fast model if hardcoded names 404
    if (!geminiJson && lastStatus === 404) {
      try {
        const listRes = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models",
          {
            headers: { "x-goog-api-key": apiKey },
            signal: AbortSignal.timeout(8000),
          }
        );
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
                Number(/flash/i.test(b.name || "")) -
                Number(/flash/i.test(a.name || ""))
            )
            .map((m) => (m.name || "").replace(/^models\//, ""))
            .find((name) => !modelsToTry.includes(name));

          if (discovered) {
            const retry = await callModel(discovered, false);
            if (retry.ok && retry.data) {
              geminiJson = retry.data;
            } else {
              lastStatus = retry.status;
              lastDetail = retry.detail || lastDetail;
            }
          }
        }
      } catch (discoverErr) {
        console.error("[assistant] model discovery failed:", describeError(discoverErr));
      }
    }

    if (!geminiJson) {
      return NextResponse.json(
        {
          error: `Assistant failed (${lastStatus || "network/timeout"}): ${lastDetail}`,
        },
        { status: 502 }
      );
    }

    const rawText = String(
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}"
    )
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
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}