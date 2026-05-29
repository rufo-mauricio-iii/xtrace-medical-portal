import { NextResponse } from "next/server";
import { updateMemory, deleteMemory, memoryErrorInfo } from "@/lib/memory-store";
import type { Role } from "@/lib/roles";

// Feature 4: edit / retract a memory.
// PATCH updates text/metadata; DELETE soft-retracts (hidden from search/list).
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const { text, metadata, role, demo } = (await req.json()) as {
    text?: string;
    metadata?: Record<string, unknown>;
    role?: Role;
    demo?: boolean;
  };
  try {
    const updated = await updateMemory(id, { text, metadata }, role ?? "provider", demo);
    if (!updated) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }
    return NextResponse.json({ memory: updated });
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const params = new URL(req.url).searchParams;
  const role = (params.get("role") as Role) ?? "provider";
  const demoParam = params.get("demo");
  const demo = demoParam === null ? undefined : demoParam === "1" || demoParam === "true";
  try {
    const result = await deleteMemory(id, role, demo);
    if (!result) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}
