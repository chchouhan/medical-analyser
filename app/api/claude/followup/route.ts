import { NextResponse } from "next/server";
import { callClaude } from "@/lib/claude";
import { getConversation, updateConversation } from "@/lib/claude-conversations";

export const runtime = "nodejs";

type FollowupPayload = {
  conversationId?: string;
  message?: string;
  language?: string;
  reportMarkdown?: string;
  chatHistory?: Array<{
    role?: "user" | "assistant";
    content?: string;
  }>;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as FollowupPayload;
    const conversationId = body.conversationId?.trim() ?? "";
    const message = body.message?.trim() ?? "";
    const language = body.language?.trim() ?? "english";

    if (!message) {
      return NextResponse.json(
        { error: "message is required." },
        { status: 400 },
      );
    }

    const conversation = conversationId ? getConversation(conversationId) : null;
    const fallbackReportMarkdown = body.reportMarkdown?.trim() ?? "";
    const reportMarkdown =
      conversation?.reportMarkdown?.trim() || fallbackReportMarkdown;
    if (!reportMarkdown) {
      return NextResponse.json(
        { error: "Report context missing. Please analyze the file again." },
        { status: 400 },
      );
    }

    const fallbackHistory =
      body.chatHistory
        ?.map((entry) => {
          const role = entry.role === "assistant" ? "assistant" : "user";
          const content = entry.content?.trim() ?? "";
          if (!content) return null;
          return { role, content };
        })
        .filter(
          (entry): entry is { role: "user" | "assistant"; content: string } =>
            entry !== null,
        ) ?? [];
    const history = conversation?.history?.length
      ? conversation.history
      : fallbackHistory;

    const promptMessages = [
      {
        role: "user" as const,
        content: `Medical analysis report context:\n\n${reportMarkdown}`,
      },
      ...history.map((entry) => ({
        role: entry.role,
        content: entry.content,
      })),
      {
        role: "user" as const,
        content: `Answer this follow-up in ${language}: ${message}`,
      },
    ];

    const reply = await callClaude(promptMessages, {
      maxTokens: 900,
      system:
        "You are a cautious medical assistant. Explain clearly, avoid definitive diagnosis, include when to consult a doctor urgently.",
    });

    if (conversationId && conversation) {
      updateConversation(conversationId, (current) => ({
        ...current,
        language,
        history: [
          ...current.history,
          { role: "user", content: message },
          { role: "assistant", content: reply },
        ],
      }));
    }

    return NextResponse.json({
      conversationId,
      reply,
      detectedLanguage: language,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
