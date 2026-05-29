import { NextResponse } from "next/server";
import { ingestNote, memoryErrorInfo } from "@/lib/memory-store";

export async function POST(req: Request) {
  const { patientId, note, encounterType, provider, department, date, demo } =
    await req.json();
  try {
    const result = await ingestNote({
      patientId,
      note,
      encounterType,
      provider,
      department,
      date,
      demo,
    });
    return NextResponse.json(result);
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}
