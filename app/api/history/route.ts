import { NextResponse } from "next/server";
import { getHistory, memoryErrorInfo } from "@/lib/memory-store";
import { PATIENT } from "@/lib/seed-data";
import type { Role } from "@/lib/roles";

// Feature 2: change tracking. Returns supersession chains (e.g. blood pressure,
// HbA1c, medication dose) so the UI can show how the record evolved over time.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const role = (params.get("role") as Role) ?? "provider";
  const demoParam = params.get("demo");
  const demo = demoParam === null ? undefined : demoParam === "1" || demoParam === "true";
  try {
    const chains = await getHistory(PATIENT.id, role, demo);
    return NextResponse.json({ chains });
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}
