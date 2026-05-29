import { NextResponse } from "next/server";
import { seedPatient, memoryErrorInfo } from "@/lib/memory-store";

export async function POST(req: Request) {
  let demo: boolean | undefined;
  try {
    ({ demo } = await req.json());
  } catch {
    demo = undefined;
  }
  try {
    const summary = await seedPatient(demo);
    return NextResponse.json(summary);
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}
