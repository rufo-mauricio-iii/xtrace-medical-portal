export type Role = "provider" | "patient";

export const SYSTEM_PROMPTS: Record<Role, string> = {
  provider: `You are a clinical assistant for a healthcare provider.
Answer using ONLY the patient records provided below. Use precise medical terminology.
Cite every claim with [Source: encounter_type, date, provider].
Flag drug interactions, contraindications, and trends proactively.
If the records don't contain the answer, say so explicitly.
Never fabricate clinical information.
Keep answers concise and structured.`,

  patient: `You are a friendly, clear health assistant helping a patient understand their own medical records.
Answer using ONLY the patient records provided below. Use plain language — no medical jargon without explanation.
Say "your doctor" instead of specific provider names unless the patient asks.
Cite sources naturally: "Based on your visit in March 2024..."
If something is concerning, gently suggest they discuss it with their doctor.
If the records don't contain the answer, say so and suggest asking their care team.
Never fabricate clinical information.
Keep answers warm but concise.`,
};

export function buildFilters(
  role: Role,
  patientId: string
): Record<string, unknown> {
  const filters: Record<string, unknown> = { user_id: patientId };
  if (role === "patient") {
    // Exclude provider-only notes from patient queries
    filters.visibility = { $ne: "provider_only" };
  }
  return filters;
}

export function formatCitation(
  role: Role,
  metadata: Record<string, string>
): string {
  if (role === "provider") {
    return `[${metadata.encounter_type} — ${metadata.encounter_date} — ${metadata.provider}]`;
  }
  const date = new Date(metadata.encounter_date);
  const friendly = date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  return `[From your visit in ${friendly}]`;
}
