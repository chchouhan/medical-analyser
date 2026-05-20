import { NextResponse } from "next/server";
import { SUPPORTED_LANGUAGES } from "@/lib/supported-languages";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ languages: SUPPORTED_LANGUAGES });
}
