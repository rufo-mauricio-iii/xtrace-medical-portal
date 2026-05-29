import type { Memory, FactMemory, UpdateRequest } from "@xtraceai/memory";
import { MemoryError, RateLimited } from "@xtraceai/memory";
import { getXTraceClient } from "./xtrace";
import { buildFilters, type Role } from "./roles";
import { DEMO_MEMORIES, DEMO_PATIENT } from "./demo-memories";
import { ENCOUNTERS, PATIENT } from "./seed-data";

// Demo mode serves the synthetic dataset so every feature is demonstrable even
// without (or alongside) live XTrace data. An explicit `override` from the UI
// wins; otherwise we fall back to demo only when no credentials are present.
// The live path uses the real SDK; both return SDK-shaped `Memory` objects so
// feature code is identical either way.
export function isDemoMode(override?: boolean): boolean {
  if (override !== undefined) return override;
  return !process.env.XTRACE_API_KEY;
}

export interface HistoryStep {
  id: string;
  text: string;
  date: string | null;
  status: string;
  provider: string | null;
}

export interface HistoryChain {
  id: string;
  title: string;
  category: string;
  steps: HistoryStep[];
}

// ---------- Mutable state ----------
// Held on globalThis so it survives route-handler module duplication in the
// Next.js dev bundler (each route bundles its own copy of lib code). Without
// this, an update/delete in one route wouldn't be visible to another.

const state = globalThis as unknown as {
  __xmemStore?: Memory[];
  __xmemCreated?: Map<string, string>;
  __xmemEdges?: Record<string, string>;
};

function store(): Memory[] {
  if (!state.__xmemStore) state.__xmemStore = structuredClone(DEMO_MEMORIES);
  return state.__xmemStore;
}

function isRetracted(m: Memory): boolean {
  if (m.metadata?.retracted === true) return true;
  return m.type === "fact" && m.details.status === "retracted";
}

// A memory is shown in search/list when it is neither retracted nor a
// superseded fact (mirrors XTrace hiding stale facts).
function isCurrent(m: Memory): boolean {
  if (isRetracted(m)) return false;
  if (m.type === "fact") return m.details.status !== "superseded";
  return true;
}

function visibleTo(m: Memory, role: Role): boolean {
  if (role === "provider") return true;
  return m.metadata?.visibility !== "provider_only";
}

function scoreAgainst(m: Memory, query: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
  if (tokens.length === 0) return 0.5;
  const haystack = `${m.text} ${m.categories.join(" ")}`.toLowerCase();
  const hits = tokens.filter((t) => haystack.includes(t)).length;
  return hits / tokens.length;
}

function citation(role: Role, m: Memory): string {
  const meta = m.metadata as Record<string, string>;
  if (role === "provider") {
    return `[${meta.encounter_type ?? m.type} — ${meta.encounter_date ?? "n/a"} — ${meta.provider ?? "n/a"}]`;
  }
  return `[From your visit on ${meta.encounter_date ?? "an earlier date"}]`;
}

function buildContextPrompt(memories: Memory[], role: Role): string {
  return memories.map((m) => `${citation(role, m)}\n${m.text}`).join("\n\n---\n\n");
}

// ---------- Public API ----------

export interface RetrieveResult {
  memories: Memory[];
  contextPrompt: string;
}

export async function retrieveContext(opts: {
  query: string;
  patientId: string;
  role: Role;
  limit?: number;
  demo?: boolean;
}): Promise<RetrieveResult> {
  const { query, patientId, role, limit = 20 } = opts;

  if (isDemoMode(opts.demo)) {
    const memories = store()
      .filter((m) => m.type !== "episode")
      .filter((m) => m.user_id === patientId && isCurrent(m) && visibleTo(m, role))
      .map((m) => ({ ...m, score: scoreAgainst(m, query) }))
      .filter((m) => (m.score ?? 0) > 0)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, limit);
    return { memories, contextPrompt: buildContextPrompt(memories, role) };
  }

  const client = getXTraceClient();
  const res = await client.memories.retrieve({
    query,
    filters: buildFilters(role, patientId),
    limit,
    include: ["context_prompt"],
  });
  const memories = res.data ?? [];
  const contextPrompt = res.extras?.context_prompt ?? buildContextPrompt(memories, role);
  return { memories, contextPrompt };
}

export async function listMemories(opts: {
  patientId: string;
  role: Role;
  type?: "fact" | "artifact" | "episode";
  demo?: boolean;
}): Promise<Memory[]> {
  const { patientId, role, type } = opts;

  if (isDemoMode(opts.demo)) {
    return store().filter(
      (m) =>
        m.user_id === patientId &&
        isCurrent(m) &&
        visibleTo(m, role) &&
        (!type || m.type === type)
    );
  }

  const client = getXTraceClient();
  const out: Memory[] = [];
  for await (const m of client.memories.list({ user_id: patientId, type })) {
    if (visibleTo(m, role)) out.push(m);
  }
  return out;
}

export async function getMemory(
  id: string,
  role: Role,
  demo?: boolean
): Promise<Memory | null> {
  if (isDemoMode(demo)) {
    const m = store().find((x) => x.id === id);
    if (!m || !visibleTo(m, role)) return null;
    // Attach related memories the way XTrace's `expanded` field would.
    const related =
      m.type === "artifact"
        ? store().filter((x) => m.details.source_fact_ids.includes(x.id))
        : [];
    return related.length ? { ...m, expanded: { source_facts: related } } : m;
  }

  const client = getXTraceClient();
  return client.memories.get(id);
}

export async function updateMemory(
  id: string,
  patch: UpdateRequest,
  role: Role,
  demo?: boolean
): Promise<Memory | null> {
  if (isDemoMode(demo)) {
    const s = store();
    const idx = s.findIndex((x) => x.id === id);
    if (idx === -1 || !visibleTo(s[idx], role)) return null;
    const current = s[idx];
    s[idx] = {
      ...current,
      text: patch.text ?? current.text,
      metadata: { ...current.metadata, ...(patch.metadata ?? {}) },
      updated_at: new Date().toISOString(),
    } as Memory;
    return s[idx];
  }

  const client = getXTraceClient();
  return client.memories.update(id, patch);
}

export async function deleteMemory(
  id: string,
  role: Role,
  demo?: boolean
): Promise<{ id: string; status: "retracted" } | null> {
  if (isDemoMode(demo)) {
    const s = store();
    const idx = s.findIndex((x) => x.id === id);
    if (idx === -1 || !visibleTo(s[idx], role)) return null;
    const m = s[idx];
    if (m.type === "fact") {
      s[idx] = { ...m, details: { ...m.details, status: "retracted" } };
    } else {
      s[idx] = { ...m, metadata: { ...m.metadata, retracted: true } };
    }
    return { id, status: "retracted" };
  }

  const client = getXTraceClient();
  await client.memories.delete(id);
  return { id, status: "retracted" };
}

const CHAIN_LABELS: Record<string, string> = {
  "blood-pressure": "Blood pressure",
  hba1c: "HbA1c (blood sugar)",
  antihypertensive: "Blood pressure medication",
  metformin: "Metformin dose",
};

export async function getHistory(
  patientId: string,
  role: Role,
  demo?: boolean
): Promise<HistoryChain[]> {
  if (isDemoMode(demo)) {
    const facts = store().filter(
      (m): m is FactMemory =>
        m.type === "fact" &&
        m.user_id === patientId &&
        !isRetracted(m) &&
        visibleTo(m, role) &&
        typeof m.metadata?.chain === "string"
    );

    const byChain = new Map<string, FactMemory[]>();
    for (const f of facts) {
      const key = f.metadata.chain as string;
      const arr = byChain.get(key) ?? [];
      arr.push(f);
      byChain.set(key, arr);
    }

    const chains: HistoryChain[] = [];
    for (const [key, arr] of byChain) {
      if (arr.length < 2) continue; // a chain needs at least one change
      arr.sort((a, b) =>
        (a.metadata.encounter_date as string).localeCompare(
          b.metadata.encounter_date as string
        )
      );
      chains.push({
        id: key,
        title: CHAIN_LABELS[key] ?? key,
        category: arr[0].categories[0] ?? "general",
        steps: arr.map((f) => ({
          id: f.id,
          text: f.text,
          date: (f.metadata.encounter_date as string) ?? null,
          status: f.details.status ?? "active",
          provider: (f.metadata.provider as string) ?? null,
        })),
      });
    }
    return chains;
  }

  // Live: reconstruct chains from supersession edges captured at seed time.
  return buildLiveChains();
}

// ---------- Seeding ----------

export interface SeedSummary {
  patient: string;
  encountersProcessed: number;
  totalMemoriesCreated: number;
  supersededCount: number;
  demo: boolean;
}

interface MemoryRefLite {
  id: string;
  text: string;
}

function liveCreated(): Map<string, string> {
  if (!state.__xmemCreated) state.__xmemCreated = new Map();
  return state.__xmemCreated;
}
function liveEdges(): Record<string, string> {
  if (!state.__xmemEdges) state.__xmemEdges = {};
  return state.__xmemEdges;
}

function buildLiveChains(): HistoryChain[] {
  const edges = liveEdges();
  const created = liveCreated();
  const values = new Set(Object.values(edges));
  const roots = Object.keys(edges).filter((k) => !values.has(k));
  const chains: HistoryChain[] = [];
  for (const root of roots) {
    const steps: HistoryStep[] = [];
    let cursor: string | undefined = root;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      steps.push({
        id: cursor,
        text: created.get(cursor) ?? cursor,
        date: null,
        status: edges[cursor] ? "superseded" : "active",
        provider: null,
      });
      cursor = edges[cursor];
    }
    if (steps.length >= 2) {
      chains.push({ id: root, title: "Updated record", category: "general", steps });
    }
  }
  return chains;
}

export async function seedPatient(demo?: boolean): Promise<SeedSummary> {
  if (isDemoMode(demo)) {
    state.__xmemStore = structuredClone(DEMO_MEMORIES);
    const superseded = state.__xmemStore.filter(
      (m) => m.type === "fact" && m.details.status === "superseded"
    ).length;
    return {
      patient: DEMO_PATIENT.id,
      encountersProcessed: ENCOUNTERS.length,
      totalMemoriesCreated: state.__xmemStore.length,
      supersededCount: superseded,
      demo: true,
    };
  }

  const client = getXTraceClient();
  state.__xmemCreated = new Map();
  state.__xmemEdges = {};
  const created = liveCreated();
  const edges = liveEdges();
  let total = 0;

  for (const enc of ENCOUNTERS) {
    const job = await client.memories.ingest(
      {
        messages: enc.messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        user_id: PATIENT.id,
        conv_id: enc.id,
        metadata: {
          encounter_type: enc.type,
          encounter_date: enc.date,
          provider: enc.provider,
          department: enc.department,
          facility: enc.facility,
          visibility: enc.visibility,
          patient_name: PATIENT.name,
        },
      },
      { wait: true }
    );
    const done =
      job.status === "succeeded" || job.status === "failed"
        ? job
        : await client.memories.jobs.pollUntilDone(job.id, { timeoutMs: 30000 });
    for (const ref of (done.result?.memories_created ?? []) as MemoryRefLite[]) {
      created.set(ref.id, ref.text);
    }
    Object.assign(edges, done.result?.memories_superseded_by ?? {});
    total += done.result?.memories_created?.length ?? 0;
  }

  return {
    patient: PATIENT.id,
    encountersProcessed: ENCOUNTERS.length,
    totalMemoriesCreated: total,
    supersededCount: Object.keys(edges).length,
    demo: false,
  };
}

export async function ingestNote(opts: {
  patientId: string;
  note: string;
  encounterType: string;
  provider: string;
  department: string;
  date: string;
  demo?: boolean;
}): Promise<{ status: string; memoriesCreated: number }> {
  const { patientId, note, encounterType, provider, department, date } = opts;

  if (isDemoMode(opts.demo)) {
    const id = `f_note_${Date.now()}`;
    const newFact: FactMemory = {
      id,
      object: "memory",
      type: "fact",
      text: note,
      user_id: patientId,
      agent_id: null,
      conv_id: `enc_${date}_${encounterType}`,
      app_id: "medmemory",
      metadata: {
        encounter_type: encounterType,
        encounter_date: date,
        provider,
        department,
        facility: "Bay Area Medical Center",
        visibility: "all",
        chain: null,
      },
      categories: ["clinical-note"],
      score: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      details: {
        fact_type: "clinical-note",
        status: "active",
        supersedes: null,
        source_role: "assistant",
        episode_id: null,
        artifact_id: null,
        artifact_ids: [],
        source_event_ids: [],
      },
    };
    store().push(newFact);
    return { status: "succeeded", memoriesCreated: 1 };
  }

  const client = getXTraceClient();
  const convId = `enc_${date}_${encounterType.replace(/\s+/g, "-")}`;
  const job = await client.memories.ingest(
    {
      messages: [
        {
          role: "assistant" as const,
          content: `[Clinical Note - ${date}]\nProvider: ${provider} | Department: ${department}\n\n${note}`,
        },
      ],
      user_id: patientId,
      conv_id: convId,
      metadata: {
        encounter_type: encounterType,
        encounter_date: date,
        provider,
        department,
        facility: "Bay Area Medical Center",
        visibility: "all",
      },
    },
    { wait: true }
  );
  const done =
    job.status === "succeeded" || job.status === "failed"
      ? job
      : await client.memories.jobs.pollUntilDone(job.id, { timeoutMs: 30000 });
  return {
    status: done.status,
    memoriesCreated: done.result?.memories_created?.length ?? 0,
  };
}

export function memoryErrorInfo(err: unknown): {
  status: number;
  message: string;
  retryAfter?: number;
} {
  if (err instanceof RateLimited) {
    return { status: 429, message: "XTrace rate limit hit. Try again shortly.", retryAfter: err.retryAfter };
  }
  if (err instanceof MemoryError) {
    return { status: err.status, message: err.message };
  }
  return { status: 500, message: err instanceof Error ? err.message : String(err) };
}
