import { NextResponse } from "next/server";
import type { Memory, ArtifactMemory, EpisodeMemory } from "@xtraceai/memory";
import { listMemories, isDemoMode, memoryErrorInfo } from "@/lib/memory-store";
import { PATIENT } from "@/lib/seed-data";

interface Card {
  id: string;
  type: string;
  title: string;
  detail: string;
  date: string | null;
  category: string | null;
  status: string;
  visibility: string;
}

function toCard(m: Memory): Card {
  const meta = m.metadata as Record<string, string>;
  let title = m.text;
  let detail = "";
  if (m.type === "fact") {
    const parts = m.text.split(" — ");
    title = parts[0];
    detail = parts.slice(1).join(" — ");
  } else if (m.type === "artifact") {
    title = m.details.title ?? m.text;
    detail = m.text;
  }
  return {
    id: m.id,
    type: m.type,
    title,
    detail,
    date: meta.encounter_date ?? null,
    category: m.categories[0] ?? null,
    status: m.type === "fact" ? m.details.status ?? "active" : "active",
    visibility: meta.visibility ?? "all",
  };
}

// Feature 3: the dashboard is derived from XTrace memories (list()) instead of
// a hard-coded file — artifacts power meds/problems, episodes group the
// timeline, and current facts drive the labs panel.
export async function GET(req: Request) {
  const demoParam = new URL(req.url).searchParams.get("demo");
  const demo = demoParam === null ? undefined : demoParam === "1" || demoParam === "true";
  try {
    const patientId = PATIENT.id;
    const role = "provider" as const; // return everything; UI filters by role
    const [facts, artifacts, episodes] = await Promise.all([
      listMemories({ patientId, role, type: "fact", demo }),
      listMemories({ patientId, role, type: "artifact", demo }),
      listMemories({ patientId, role, type: "episode", demo }),
    ]);

    const medications = facts
      .filter((m) => m.categories.includes("medications"))
      .map(toCard);

    const labs = facts
      .filter((m) => m.categories.includes("labs"))
      .map(toCard)
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

    const problemArtifact = artifacts.find(
      (a): a is ArtifactMemory =>
        a.type === "artifact" && a.categories.includes("diagnoses")
    );
    const problems = problemArtifact?.details.full_content
      ? problemArtifact.details.full_content.split("\n").filter(Boolean)
      : facts.filter((m) => m.categories.includes("diagnoses")).map((m) => m.text);

    const episodeCards = (episodes as EpisodeMemory[])
      .map((ep) => ({
        id: ep.id,
        title: ep.details.title ?? "Care episode",
        text: ep.text,
        startedAt: ep.details.started_at,
        endedAt: ep.details.ended_at,
        items: facts
          .filter((f) => f.type === "fact" && f.details.episode_id === ep.id)
          .map(toCard)
          .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")),
      }))
      .sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));

    return NextResponse.json({
      patient: PATIENT,
      demo: isDemoMode(demo),
      medications,
      problems,
      labs,
      episodes: episodeCards,
    });
  } catch (err) {
    const info = memoryErrorInfo(err);
    return NextResponse.json({ error: info.message }, { status: info.status });
  }
}
