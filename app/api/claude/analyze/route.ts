import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { callClaude } from "@/lib/claude";
import { setConversation } from "@/lib/claude-conversations";
import { inferSpecialtiesFromDiseases } from "@/lib/doctors-data";

export const runtime = "nodejs";

const parseJsonSafely = (value: string) => {
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    const match = value.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
};

const cleanStringList = (value: unknown) => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
};

const normalizeDocumentType = (value: unknown): "xray" | "prescription" | "report" => {
  if (typeof value !== "string") return "report";
  const normalized = value.trim().toLowerCase();
  if (normalized === "xray") return "xray";
  if (normalized === "prescription") return "prescription";
  if (normalized === "report" || normalized === "medical-report") return "report";
  return "report";
};

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const language = String(formData.get("language") || "english");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File is required." },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const base64 = bytes.toString("base64");
    const mime = file.type || "application/octet-stream";

    const content: Array<Record<string, unknown>> = [
      {
        type: "text",
        text:
          "Analyze this medical file and generate a patient-friendly report in " +
          `${language}. First classify the document_type as one of: xray, prescription, report. ` +
          "Then return strict JSON only with keys: document_type, report_markdown, detected_diseases, recommended_specialties.",
      },
    ];

    if (mime.startsWith("image/")) {
      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: mime,
          data: base64,
        },
      });
    } else {
      content.push({
        type: "document",
        source: {
          type: "base64",
          media_type: mime,
          data: base64,
        },
      });
    }

    const responseText = await callClaude(
      [{ role: "user", content }],
      {
        maxTokens: 1600,
        system:
          "You are a cautious medical analysis assistant. Do not provide diagnosis certainty. Keep language clear and practical.",
      },
    );

    const parsed = parseJsonSafely(responseText);
    const documentType = normalizeDocumentType(
      parsed?.document_type ?? parsed?.type,
    );
    const reportMarkdown =
      (typeof parsed?.report_markdown === "string" &&
        parsed.report_markdown.trim()) ||
      "Unable to generate a structured report. Please retry with a clearer file.";
    const detectedDiseases = cleanStringList(parsed?.detected_diseases);
    const recommendedSpecialtiesFromModel = cleanStringList(
      parsed?.recommended_specialties,
    );
    const inferredSpecialties = inferSpecialtiesFromDiseases(detectedDiseases);
    const recommendedSpecialties = [
      ...new Set([
        ...recommendedSpecialtiesFromModel,
        ...inferredSpecialties,
        "General Physician",
      ]),
    ].slice(0, 6);

    const conversationId = randomUUID();
    setConversation({
      id: conversationId,
      reportMarkdown,
      detectedDiseases,
      recommendedSpecialties,
      language,
      documentType,
      history: [
        {
          role: "assistant",
          content: reportMarkdown,
        },
      ],
      createdAt: Date.now(),
    });

    return NextResponse.json({
      conversationId,
      reportMarkdown,
      detectedDiseases,
      recommendedSpecialties,
      documentType,
      language,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
