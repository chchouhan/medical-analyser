import { NextResponse } from "next/server";
import { callClaude } from "@/lib/claude";

export const runtime = "nodejs";

type TranslatePayload = {
  markdown?: string;
  language?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TranslatePayload;
    const markdown = body.markdown?.trim() ?? "";
    const language = body.language?.trim() ?? "english";

    if (!markdown) {
      return NextResponse.json(
        { error: "markdown is required." },
        { status: 400 },
      );
    }

    const translatedMarkdown = await callClaude(
      [
        {
          role: "user",
          content:
            `Translate the following medical markdown report to ${language}. ` +
            "Preserve markdown structure and headings.\n\n" +
            markdown,
        },
      ],
      {
        maxTokens: 1700,
        system:
          "You are a medical translation assistant. Preserve formatting and do not add extra sections.",
      },
    );

    return NextResponse.json({ translatedMarkdown });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
