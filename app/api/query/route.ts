import { NextResponse } from "next/server";
import { getAnthropicClient } from "@/lib/claude";
import { retrieveContext, memoryErrorInfo } from "@/lib/memory-store";
import { SYSTEM_PROMPTS, type Role } from "@/lib/roles";

export async function POST(req: Request) {
  const { question, patientId, role, demo } = (await req.json()) as {
    question: string;
    patientId: string;
    role: Role;
    demo?: boolean;
  };

  let memories;
  let contextPrompt;
  try {
    // Feature 1: XTrace assembles the context_prompt for us (retrieve()),
    // instead of stitching together chunks by hand.
    ({ memories, contextPrompt } = await retrieveContext({
      query: question,
      patientId,
      role,
      limit: 20,
      demo,
    }));
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ answer: info.message, sources: [] }, { status: info.status });
  }

  if (memories.length === 0) {
    return NextResponse.json({
      answer:
        "I couldn't find any relevant records for this query. Please load the patient data first.",
      sources: [],
    });
  }

  // Feature 5: surface the categories XTrace assigns to each memory.
  const sources = memories.map((m) => ({
    id: m.id,
    type: m.type,
    text: m.text,
    metadata: m.metadata,
    categories: m.categories ?? [],
    score: m.score ?? 0,
  }));

  // Answer with Claude when a key is available; otherwise return a synthetic
  // demo answer assembled from the retrieved facts so the flow still works.
  if (!process.env.ANTHROPIC_API_KEY) {
    const demoAnswer = [
      "(Demo response — no Anthropic key configured. Based on the retrieved records:)",
      "",
      ...memories.slice(0, 5).map((m) => `• ${m.text}`),
    ].join("\n");
    return NextResponse.json({ answer: demoAnswer, sources });
  }

  const anthropic = getAnthropicClient();
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    system: SYSTEM_PROMPTS[role],
    messages: [
      {
        role: "user",
        content: `Patient records:\n\n${contextPrompt}\n\n---\n\nQuestion: ${question}`,
      },
    ],
  });

  const answer = response.content[0].type === "text" ? response.content[0].text : "";
  return NextResponse.json({ answer, sources });
}
