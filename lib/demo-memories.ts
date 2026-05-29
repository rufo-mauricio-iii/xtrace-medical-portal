import type {
  Memory,
  FactMemory,
  ArtifactMemory,
  EpisodeMemory,
  MemoryStatus,
} from "@xtraceai/memory";

// Synthetic data representing what XTrace returns AFTER its extraction pipeline
// runs over Maria Santos's encounters: distilled facts (with supersession
// chains), synthesized artifacts, and time-bounded episodes. Used when no
// XTRACE_API_KEY is configured so every feature is demonstrable offline.
// This is fake demonstration data — not real patient information.

export const DEMO_PATIENT = {
  id: "patient_maria_santos",
  name: "Maria Santos",
  dob: "1979-03-22",
  mrn: "00847291",
  allergies: "No known drug allergies",
  problems: ["Hypertension (Stage 1)", "Prediabetes"],
};

const USER = DEMO_PATIENT.id;

interface FactOpts {
  id: string;
  text: string;
  date: string;
  categories: string[];
  provider?: string;
  department?: string;
  encounterType?: string;
  visibility?: string;
  status?: MemoryStatus;
  supersedes?: string | null;
  chain?: string;
  episodeId?: string | null;
}

function fact(o: FactOpts): FactMemory {
  return {
    id: o.id,
    object: "memory",
    type: "fact",
    text: o.text,
    user_id: USER,
    agent_id: null,
    conv_id: `enc_${o.date}`,
    app_id: "medmemory",
    metadata: {
      encounter_type: o.encounterType ?? "office_visit",
      encounter_date: o.date,
      provider: o.provider ?? "Dr. Chen",
      department: o.department ?? "primary-care",
      facility: "Bay Area Medical Center",
      visibility: o.visibility ?? "all",
      chain: o.chain ?? null,
    },
    categories: o.categories,
    score: null,
    created_at: `${o.date}T12:00:00Z`,
    updated_at: `${o.date}T12:00:00Z`,
    details: {
      fact_type: o.categories[0] ?? null,
      status: o.status ?? "active",
      supersedes: o.supersedes ?? null,
      source_role: "assistant",
      episode_id: o.episodeId ?? null,
      artifact_id: null,
      artifact_ids: [],
      source_event_ids: [],
    },
  };
}

function artifact(o: {
  id: string;
  title: string;
  text: string;
  fullContent: string;
  rationale: string;
  date: string;
  categories: string[];
  sourceFactIds: string[];
  episodeIds: string[];
}): ArtifactMemory {
  return {
    id: o.id,
    object: "memory",
    type: "artifact",
    text: o.text,
    user_id: USER,
    agent_id: null,
    conv_id: null,
    app_id: "medmemory",
    metadata: { visibility: "all" },
    categories: o.categories,
    score: null,
    created_at: `${o.date}T12:00:00Z`,
    updated_at: `${o.date}T12:00:00Z`,
    details: {
      title: o.title,
      rationale: o.rationale,
      version: 1,
      root_id: o.id,
      source_fact_ids: o.sourceFactIds,
      episode_ids: o.episodeIds,
      full_content: o.fullContent,
    },
  };
}

function episode(o: {
  id: string;
  title: string;
  text: string;
  startedAt: string;
  endedAt: string | null;
  factIds: string[];
  artifactIds: string[];
}): EpisodeMemory {
  return {
    id: o.id,
    object: "memory",
    type: "episode",
    text: o.text,
    user_id: USER,
    agent_id: null,
    conv_id: null,
    app_id: "medmemory",
    metadata: { visibility: "all" },
    categories: ["episode"],
    score: null,
    created_at: `${o.startedAt}T12:00:00Z`,
    updated_at: `${(o.endedAt ?? o.startedAt)}T12:00:00Z`,
    details: {
      title: o.title,
      started_at: `${o.startedAt}T00:00:00Z`,
      ended_at: o.endedAt ? `${o.endedAt}T00:00:00Z` : null,
      fact_ids: o.factIds,
      artifact_ids: o.artifactIds,
    },
  };
}

const EP_HTN = "ep_hypertension";
const EP_DM = "ep_prediabetes";
const EP_MSK = "ep_musculoskeletal";

// --- Facts (with supersession chains) ---

const bpChain: FactMemory[] = [
  fact({ id: "f_bp_1", text: "Blood pressure 148/92 mmHg — Stage 1 hypertension.", date: "2024-01-10", categories: ["vital-signs"], chain: "blood-pressure", status: "superseded", supersedes: null, episodeId: EP_HTN }),
  fact({ id: "f_bp_2", text: "Blood pressure 145/90 mmHg — not yet at goal on lifestyle changes.", date: "2024-02-22", categories: ["vital-signs"], chain: "blood-pressure", status: "superseded", supersedes: "f_bp_1", episodeId: EP_HTN }),
  fact({ id: "f_bp_3", text: "Blood pressure 132/84 mmHg — improving on losartan.", date: "2024-04-20", categories: ["vital-signs"], chain: "blood-pressure", status: "superseded", supersedes: "f_bp_2", episodeId: EP_HTN }),
  fact({ id: "f_bp_4", text: "Blood pressure 128/80 mmHg.", date: "2024-09-15", categories: ["vital-signs"], chain: "blood-pressure", status: "superseded", supersedes: "f_bp_3", episodeId: EP_HTN }),
  fact({ id: "f_bp_5", text: "Blood pressure 125/78 mmHg — hypertension well controlled.", date: "2025-01-15", categories: ["vital-signs"], chain: "blood-pressure", status: "active", supersedes: "f_bp_4", episodeId: EP_HTN }),
];

const a1cChain: FactMemory[] = [
  fact({ id: "f_a1c_1", text: "HbA1c 5.9% — prediabetic range.", date: "2024-01-12", categories: ["labs"], encounterType: "lab_result", chain: "hba1c", status: "superseded", supersedes: null, episodeId: EP_DM }),
  fact({ id: "f_a1c_2", text: "HbA1c 5.7% — trending down with lifestyle changes.", date: "2024-04-20", categories: ["labs"], chain: "hba1c", status: "superseded", supersedes: "f_a1c_1", episodeId: EP_DM }),
  fact({ id: "f_a1c_3", text: "HbA1c 5.5%.", date: "2024-09-15", categories: ["labs"], chain: "hba1c", status: "superseded", supersedes: "f_a1c_2", episodeId: EP_DM }),
  fact({ id: "f_a1c_4", text: "HbA1c 5.4%.", date: "2025-01-15", categories: ["labs"], chain: "hba1c", status: "superseded", supersedes: "f_a1c_3", episodeId: EP_DM }),
  fact({ id: "f_a1c_5", text: "HbA1c 5.3% — prediabetes essentially in remission.", date: "2025-06-01", categories: ["labs"], provider: "Dr. Patel", department: "endocrinology", chain: "hba1c", status: "active", supersedes: "f_a1c_4", episodeId: EP_DM }),
];

const antihypertensiveChain: FactMemory[] = [
  fact({ id: "f_aht_1", text: "Lisinopril 10mg daily started for hypertension.", date: "2024-02-22", categories: ["medications"], chain: "antihypertensive", status: "superseded", supersedes: null, episodeId: EP_HTN }),
  fact({ id: "f_aht_2", text: "Losartan 50mg daily — switched from lisinopril due to ACE-inhibitor cough.", date: "2024-03-15", categories: ["medications"], encounterType: "phone_triage", chain: "antihypertensive", status: "active", supersedes: "f_aht_1", episodeId: EP_HTN }),
];

const metforminChain: FactMemory[] = [
  fact({ id: "f_metf_1", text: "Metformin 500mg daily with dinner started for prediabetes.", date: "2024-06-20", categories: ["medications"], provider: "Dr. Patel", department: "endocrinology", chain: "metformin", status: "superseded", supersedes: null, episodeId: EP_DM }),
  fact({ id: "f_metf_2", text: "Metformin reduced to 250mg daily — mild muscle aches, CK normal.", date: "2025-01-15", categories: ["medications"], chain: "metformin", status: "active", supersedes: "f_metf_1", episodeId: EP_DM }),
];

const standaloneFacts: FactMemory[] = [
  fact({ id: "f_allergy", text: "No known drug allergies.", date: "2024-01-10", categories: ["allergies"] }),
  fact({ id: "f_coq10", text: "CoQ10 200mg daily added to support muscle symptoms.", date: "2025-01-15", categories: ["medications"], episodeId: EP_DM }),
  fact({ id: "f_nsaid", text: "Caution: avoid prolonged NSAID use given hypertension on losartan; prefer acetaminophen after acute phase.", date: "2025-04-10", categories: ["care-plan"], provider: "Dr. Kim", department: "urgent-care", encounterType: "urgent_care", episodeId: EP_MSK }),
  fact({ id: "f_ankle", text: "Grade 1 right ankle sprain after stumbling while running; no fracture on X-ray.", date: "2025-04-10", categories: ["diagnoses"], provider: "Dr. Kim", department: "urgent-care", encounterType: "urgent_care", episodeId: EP_MSK }),
  fact({ id: "f_referral", text: "Referral to endocrinology (Dr. Patel) for prediabetes co-management. Family history of T2DM.", date: "2024-06-05", categories: ["referrals"], encounterType: "referral", visibility: "provider_only", episodeId: EP_DM }),
];

const ALL_FACTS = [
  ...bpChain,
  ...a1cChain,
  ...antihypertensiveChain,
  ...metforminChain,
  ...standaloneFacts,
];

// --- Artifacts (synthesized summaries) ---

const ARTIFACTS: ArtifactMemory[] = [
  artifact({
    id: "art_medications",
    title: "Active medication list",
    text: "Active medications: losartan 50mg daily, metformin 250mg daily, CoQ10 200mg daily.",
    fullContent:
      "Losartan 50mg daily — hypertension (since 2024-03-15).\nMetformin 250mg daily with dinner — prediabetes prevention (reduced from 500mg on 2025-01-15).\nCoQ10 200mg daily — muscle symptom support (since 2025-01-15).",
    rationale: "Synthesized from medication-related facts, reflecting current dosing after supersessions.",
    date: "2025-06-01",
    categories: ["medications"],
    sourceFactIds: ["f_aht_2", "f_metf_2", "f_coq10"],
    episodeIds: [EP_HTN, EP_DM],
  }),
  artifact({
    id: "art_problems",
    title: "Problem list",
    text: "Problems: hypertension (Stage 1, well controlled); prediabetes (in remission).",
    fullContent:
      "Hypertension (Stage 1) — well controlled on losartan, BP 125/78.\nPrediabetes — essentially in remission, HbA1c 5.3%.",
    rationale: "Synthesized from diagnosis and vital-sign facts across the record.",
    date: "2025-06-01",
    categories: ["diagnoses"],
    sourceFactIds: ["f_bp_5", "f_a1c_5"],
    episodeIds: [EP_HTN, EP_DM],
  }),
];

// --- Episodes (time-bounded care chapters) ---

const EPISODES: EpisodeMemory[] = [
  episode({
    id: EP_HTN,
    title: "Hypertension management",
    text: "Diagnosis and control of Stage 1 hypertension, including the lisinopril-to-losartan switch.",
    startedAt: "2024-01-10",
    endedAt: null,
    factIds: [...bpChain, ...antihypertensiveChain].map((f) => f.id),
    artifactIds: ["art_medications", "art_problems"],
  }),
  episode({
    id: EP_DM,
    title: "Prediabetes management",
    text: "Prediabetes worked up and managed to remission with lifestyle changes and low-dose metformin.",
    startedAt: "2024-01-12",
    endedAt: "2025-06-01",
    factIds: [...a1cChain, ...metforminChain, "f_referral", "f_coq10"].map((f) =>
      typeof f === "string" ? f : f.id
    ),
    artifactIds: ["art_medications", "art_problems"],
  }),
  episode({
    id: EP_MSK,
    title: "Ankle injury (urgent care)",
    text: "Right ankle sprain evaluated in urgent care with NSAID caution given hypertension.",
    startedAt: "2025-04-10",
    endedAt: "2025-04-10",
    factIds: ["f_ankle", "f_nsaid"],
    artifactIds: [],
  }),
];

export const DEMO_MEMORIES: Memory[] = [...ALL_FACTS, ...ARTIFACTS, ...EPISODES];
