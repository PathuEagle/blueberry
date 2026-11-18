import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { summary, description, start_time, end_time, time_zone } = body;

    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      ""
    ).replace(/^["']|["']$/g, "").trim();

    if (!apiKey) {
      return NextResponse.json({ error: "Missing API key for calendar sync" }, { status: 400 });
    }

    // Call Google Calendar API to insert event
    const calendarId = "primary";
    const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?notifyAttendees=all`;

    const gcalRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        summary,
        description,
        start: { dateTime: start_time, timeZone: time_zone || "America/New_York" },
        end: { dateTime: end_time, timeZone: time_zone || "America/New_York" },
        colorId: "9", // Blueberry / modern accent color
      }),
    });

    if (!gcalRes.ok) {
      const errText = await gcalRes.text();
      return NextResponse.json({ error: `Google Calendar error: ${errText.slice(0, 150)}` }, { status: 502 });
    }

    const event = await gcalRes.json();
    return NextResponse.json({ success: true, eventId: event.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to sync event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}