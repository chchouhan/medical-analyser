import { NextResponse } from "next/server";
import { fetchInternetDoctors } from "@/lib/internet-doctors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") ?? "30");
    const pincode = (searchParams.get("pincode") ?? "").trim();
    const specialtiesParam = searchParams.get("specialties") ?? "";
    const specialties = specialtiesParam
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!/^\d{6}$/.test(pincode)) {
      return NextResponse.json(
        { error: "Valid 6-digit pincode is required." },
        { status: 400 },
      );
    }
    const limit = Number.isFinite(limitParam)
      ? Math.max(5, Math.min(50, limitParam))
      : 30;

    const doctors = await fetchInternetDoctors(pincode, limit, {
      preferredSpecialties: specialties,
      minPreferredMatches: specialties.length > 0 ? 8 : 0,
    });
    return NextResponse.json({ doctors, pincode });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
