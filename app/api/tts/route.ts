import { NextResponse } from "next/server";

export const runtime = "nodejs";
const TTS_TIMEOUT_MS = 20_000;

type TtsPayload = {
  text?: string;
  language?: string;
};

const getTtsApiUrl = () =>
  process.env.TTS_API_URL ?? "http://34.14.194.132:8000/api/text-to-speech";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsPayload;
    const text = body.text?.trim() ?? "";
    const language = body.language?.trim() ?? "english";

    if (!text) {
      return NextResponse.json({ error: "text is required." }, { status: 400 });
    }

    const formData = new FormData();
    formData.append("text", text);
    formData.append("language", language);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
    let response: Response;

    try {
      response = await fetch(getTtsApiUrl(), {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
    } catch (error) {
      const details =
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : "Unknown upstream TTS error";
      return NextResponse.json(
        { error: `TTS upstream fetch failed: ${details}` },
        { status: 502 },
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        { error: `TTS API request failed: ${response.status} ${errText}` },
        { status: 502 },
      );
    }

    const data = (await response.json()) as { audio_base64?: string };
    if (!data.audio_base64) {
      return NextResponse.json(
        { error: "TTS response missing audio_base64." },
        { status: 502 },
      );
    }

    return NextResponse.json({ audio_base64: data.audio_base64 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
