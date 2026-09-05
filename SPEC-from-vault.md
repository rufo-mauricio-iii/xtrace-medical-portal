# XTrace Medical Portal — Hackathon Spec

**Concept:** A role-agnostic medical portal where all patient data (visit notes, labs, prescriptions, referrals, messages) is ingested into XTrace Memory. Both doctors and patients query the same memory pool through a unified chat + dashboard interface — the system adapts its language, scope, and citations based on who's asking.

**Stack:** Next.js (React) · XTrace Memory SDK · Claude API · Tailwind

---

## 1. XTrace Data Model

| Medical Concept | XTrace Field | Example |
|---|---|---|
| Patient | `user_id` | `patient_maria_santos` |
| Encounter | `conv_id` | `enc_2024-03-15_office-visit` |
| Provider | `metadata.provider` | `Dr. Chen` |
| Department | `metadata.department` | `primary-care` |
| Encounter type | `metadata.encounter_type` | `office_visit`, `lab_result`, `prescription`, `phone_triage`, `patient_message`, `referral`, `urgent_care` |
| Date | `metadata.encounter_date` | `2024-03-15` |
| Facility | `metadata.facility` | `Bay Area Medical Center` |
| Visibility | `metadata.visibility` | `all` (default), `provider_only` (for internal notes) |

**Why this mapping works:**
- `user_id` = patient → all facts accumulate in one namespace, searchable across all encounters
- `conv_id` = encounter → each visit/lab/message is a discrete unit for traceability ("per Dr. Chen's note from 3/15/24")
- `metadata` filters → structured queries like "all lab results" or "everything from cardiology" without vector search
- `metadata.visibility` → provider-only notes (differentials, risk assessments) are filterable out for patient-facing queries
- XTrace's fact extraction handles messy clinical text → structured claims automatically

**Message formatting per encounter type:**

```ts
// Office visit — doctor's note as assistant message
{ role: 'assistant', content: `[Clinical Note - ${date}]\nProvider: ${provider}\n\n${noteText}` }

// Lab results — system-generated
{ role: 'assistant', content: `[Lab Results - ${date}]\nOrdered by: ${provider}\n\n${labValues}` }

// Patient message — natural user/assistant pair
{ role: 'user', content: patientMessage }
{ role: 'assistant', content: providerResponse }

// Prescription — structured
{ role: 'assistant', content: `[Prescription - ${date}]\n${medication} ${dose} ${frequency}\nPrescriber: ${provider}\nReason: ${indication}` }
```

---

## 2. Role System

### Role Definition

```ts
type Role = 'provider' | 'patient';

interface Session {
  role: Role;
  userId: string;        // For provider: their provider ID. For patient: their patient ID.
  patientId?: string;    // Provider selects which patient to view. Patient: always self.
}
```

### How Role Affects Each Layer

| Layer | Provider | Patient |
|---|---|---|
| **XTrace filters** | `{ user_id: selectedPatientId }` — can query any of their patients | `{ user_id: ownPatientId }` — locked to self, hardcoded |
| **Visibility filter** | No filter (sees all memories including `provider_only`) | `{ visibility: { $ne: 'provider_only' } }` — internal notes excluded |
| **LLM system prompt** | Clinical persona: uses medical terminology, dosages, differentials. Cites sources with encounter type + date + provider. | Patient persona: plain language, no jargon. "Your doctor" instead of provider names. Explains *why* things matter. |
| **Dashboard labels** | "Active Medications: Losartan 50mg QD" | "Your Current Medications: Losartan (for blood pressure) — 1 pill daily" |
| **Chat placeholder** | "Ask about this patient's history..." | "Ask about your health records..." |
| **Ingest capability** | Can dictate/paste new clinical notes | Can send messages (routed as patient portal messages) |
| **Citations** | `[Office Visit — 2024-03-15 — Dr. Chen]` | `[From your visit on March 15, 2024]` |

### System Prompts

```ts
const SYSTEM_PROMPTS: Record<Role, string> = {
  provider: `You are a clinical assistant for a healthcare provider.
Answer using ONLY the patient records provided. Use precise medical terminology.
Cite every claim: [Source: encounter_type, date, provider].
Flag drug interactions, contraindications, and trends proactively.
If the records don't contain the answer, say so explicitly.
Never fabricate clinical information.`,

  patient: `You are a friendly, clear health assistant helping a patient 
understand their own medical records.
Answer using ONLY the patient records provided. Use plain language — 
no medical jargon without explanation. Say "your doctor" instead of provider names.
Cite sources naturally: "Based on your visit in March 2024..."
If something is concerning, gently suggest they discuss it with their doctor.
If the records don't contain the answer, say so and suggest asking their care team.
Never fabricate clinical information.`
};
```

---

## 3. Architecture

### Frontend (React / Next.js)

**Layout: Role toggle + two-panel view**

**Top bar:** Role switcher (Provider / Patient toggle — for demo purposes, not real auth). When provider: patient selector dropdown. When patient: shows "My Health Portal."

**Left: Dashboard (40% width)**

Provider view:
- Patient header: name, DOB, MRN, allergies, active problems
- Timeline: chronological encounter cards with type icons
- Active Medications: drug name + dose + frequency + start date
- Recent Labs: last 3 panels with values + reference ranges
- Provider notes badge on encounters with `provider_only` content

Patient view:
- "Welcome, Maria" header with next appointment
- Timeline: same encounters but labeled in plain language ("Doctor's Visit" not "Office Visit")
- Your Medications: drug name + what it's for + simple instructions
- Your Lab Results: key values with plain-language interpretation ("Your blood sugar is in the normal range")
- No provider-only badges visible

**Right: Chat Interface (60% width)**
- Same component for both roles — prompt and filter logic handled server-side
- Provider sees clinical citations. Patient sees friendly citations.
- "New Note" button (provider) or "Message Your Doctor" button (patient)

### Backend (Next.js API Routes)

```
/api/dashboard    GET   → list memories by patient + role-scoped filters
/api/query        POST  → search XTrace (role-scoped) → Claude (role-prompted) → response
/api/ingest       POST  → format note/message → XTrace ingest
/api/seed         POST  → load synthetic patient data (demo setup)
```

**Query endpoint flow:**

```ts
async function handleQuery(req: Request) {
  const { question, patientId, role } = await req.json();

  // 1. Build role-scoped filters
  const filters: any = { user_id: patientId };
  if (role === 'patient') {
    filters.visibility = { $ne: 'provider_only' };
  }

  // 2. Search XTrace
  const results = await xtrace.memories.search({
    query: question,
    filters,
    limit: 20,
  });

  // 3. Build context with role-appropriate formatting
  const context = results.data.map(m => {
    const source = role === 'provider'
      ? `[${m.metadata.encounter_type} — ${m.metadata.encounter_date} — ${m.metadata.provider}]`
      : `[From your visit on ${formatDateFriendly(m.metadata.encounter_date)}]`;
    return `${source}\n${m.text}`;
  }).join('\n\n');

  // 4. Call Claude with role-appropriate system prompt
  const answer = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    system: SYSTEM_PROMPTS[role],
    messages: [
      { role: 'user', content: `Patient records:\n${context}\n\nQuestion: ${question}` }
    ]
  });

  return answer;
}
```

---

## 4. Synthetic Patient: Maria Santos

**Demographics:** Maria Santos, 47F, DOB 1979-03-22, MRN 00847291. No known drug allergies. PMH: None significant prior to timeline.

### Encounter Timeline

**Enc 1 — 2024-01-10 — Initial Visit (Dr. Chen, Primary Care)**
```
Chief Complaint: Persistent fatigue x3 months, occasional headaches.
Vitals: BP 148/92, HR 78, BMI 27.2.
Exam: Unremarkable except elevated BP.
Assessment: Stage 1 hypertension. Fatigue — r/o metabolic causes.
Plan: CBC, BMP, lipid panel, A1C. Lifestyle modifications (DASH diet, 
exercise 150 min/week). Follow-up 6 weeks. Hold on antihypertensives 
pending lifestyle trial.
```

**Enc 2 — 2024-01-12 — Lab Results**
```
CBC: WNL
BMP: Glucose 108 mg/dL (H), BUN 14, Creatinine 0.9, K 4.1
Lipid Panel: Total cholesterol 228, LDL 142, HDL 48, Triglycerides 180
HbA1c: 5.9% (prediabetic range)
```

**Enc 3 — 2024-02-22 — Follow-up (Dr. Chen)**
```
Interval: Patient tried DASH diet, walking 3x/week. Fatigue slightly improved.
Vitals: BP 145/90.
Assessment: BP not at goal despite lifestyle changes. Prediabetes stable.
Plan: Start lisinopril 10mg daily. Continue lifestyle modifications. 
Recheck BP and labs in 6 weeks.
```

**Enc 4 — 2024-03-15 — Phone Triage (Dr. Chen)**
```
Patient reports persistent dry cough x2 weeks since starting lisinopril. 
No fever, no shortness of breath. Cough is worse at night, non-productive.
Assessment: Likely ACE inhibitor-induced cough (common adverse effect).
Plan: Discontinue lisinopril. Switch to losartan 50mg daily (ARB class — 
no cough risk). Follow-up if symptoms persist beyond 1 week.
```

**Enc 5 — 2024-04-20 — Follow-up + Labs (Dr. Chen)**
```
Vitals: BP 132/84. Cough resolved within 5 days of stopping lisinopril.
Tolerating losartan well, no side effects.
Labs: Glucose 98 (improved), A1C 5.7, LDL 135.
Assessment: BP improving on losartan. Prediabetes trending favorably.
Plan: Continue losartan 50mg. Referral to endocrinology for prediabetes 
co-management. Recheck in 3 months.
```

**Enc 6 — 2024-06-05 — Referral Note (Dr. Chen → Dr. Patel, Endocrinology)**
```
Referring Maria Santos for prediabetes management. A1C peaked at 5.9%, 
now 5.7% with lifestyle changes. Family history: mother with T2DM.
Concurrent hypertension managed with losartan. Requesting evaluation 
for pharmacologic intervention to prevent progression to diabetes.
```
*metadata.visibility: provider_only*

**Enc 7 — 2024-06-20 — Endocrinology Visit (Dr. Patel)**
```
New patient eval for prediabetes. Reviewed labs and PCP notes.
Assessment: Prediabetes with adverse family history. BMI 26.8 (improved).
Plan: Start metformin 500mg daily with dinner (GI tolerance). 
Continue lifestyle modifications. Home glucose monitoring 2x/week fasting.
Recheck A1C in 3 months. Goal: A1C < 5.7.
```

**Enc 8 — 2024-09-15 — Follow-up (Dr. Chen)**
```
Vitals: BP 128/80. Weight down 4 lbs.
Labs: A1C 5.5, LDL 128, fasting glucose 94.
Patient reports good adherence to metformin and exercise.
Assessment: Excellent progress across all parameters.
Plan: Continue current regimen. Annual labs in December.
```

**Enc 9 — 2024-12-01 — Patient Portal Message**
```
Patient: "Hi Dr. Chen, I've been having muscle aches in my legs for the 
past 2 weeks, especially after exercise. Could this be from the metformin? 
It's not severe but it's new and I wanted to ask before my next appointment."

Provider response: "Hi Maria, muscle aches can occasionally occur with 
metformin, though it's less common than GI side effects. Let's discuss at 
your January appointment. If the pain worsens or you notice any dark urine, 
please come in sooner. Continue the medication for now."
```

**Enc 10 — 2025-01-15 — Annual Physical (Dr. Chen)**
```
Vitals: BP 125/78, BMI 26.1.
Labs: A1C 5.4, LDL 118, fasting glucose 91. CK level: normal (87 U/L).
Muscle aches: intermittent, no objective weakness, CK normal.
Assessment: Hypertension well-controlled. Prediabetes near remission.
Muscle aches likely metformin-related, mild.
Plan: Reduce metformin to 250mg. Add CoQ10 200mg daily (may help with 
muscle symptoms). Continue losartan. Exercise: cleared for moderate 
intensity including running. Follow-up 3 months.
```

**Enc 11 — 2025-04-10 — Urgent Care Visit (Dr. Kim)**
```
Chief Complaint: Right ankle pain after stumbling while running.
Exam: Mild swelling lateral malleolus. Tender over ATFL. Negative Ottawa rules.
X-ray: No fracture identified.
Assessment: Grade 1 ankle sprain, right.
Plan: RICE protocol x48 hours. Ibuprofen 400mg q6h PRN x5 days.
**NOTE: Patient has hypertension managed with losartan — avoid prolonged 
NSAID use. Transition to acetaminophen after acute phase.**
Return if not improving in 7 days.
```

**Enc 12 — 2025-06-01 — Endocrinology Follow-up (Dr. Patel)**
```
Labs: A1C 5.3, fasting glucose 89.
Assessment: Prediabetes essentially in remission. Excellent response to 
lifestyle + low-dose metformin.
Plan: If next A1C (September) remains ≤5.4, will taper off metformin 
entirely. Continue lifestyle measures indefinitely. Patient very motivated.
Discharge back to PCP for routine monitoring if next A1C stable.
```

---

## 5. Demo Script (6 minutes)

### Setup (pre-demo)
Run `/api/seed` to ingest all 12 encounters. Takes ~30 seconds.

### Act 1: Provider View (3.5 min)

**Beat 1: Dashboard (30 sec)**
Open portal in Provider mode. Select Maria Santos. Dashboard shows timeline (12 encounters), active meds (losartan 50mg, metformin 250mg, CoQ10 200mg), recent labs. All rendered from XTrace `list()` — no separate database.

**Beat 2: Cross-Encounter Recall (60 sec)**
Type: *"What medications has this patient tried and were there any adverse reactions?"*

Expected answer cites four medication stories:
- Lisinopril → discontinued due to cough [Phone Triage — 2024-03-15 — Dr. Chen]
- Losartan → current, well-tolerated [Follow-up — 2024-04-20 — Dr. Chen]
- Metformin → dose reduced 500→250mg for muscle aches [Annual Physical — 2025-01-15 — Dr. Chen]
- Ibuprofen → short-term only, HTN contraindication [Urgent Care — 2025-04-10 — Dr. Kim]

**Beat 3: Safety Query (45 sec)**
Type: *"Patient is asking about taking ibuprofen regularly for knee pain. Is that safe?"*

Expected: Flags HTN contraindication from urgent care note, recommends acetaminophen as documented alternative, notes concurrent losartan.

**Beat 4: Cross-Provider Synthesis (45 sec)**
Type: *"What did endocrinology recommend and has it been working?"*

Expected: Pulls Dr. Patel's metformin plan + downstream A1C improvements (5.9→5.3), pending taper discussion. Cites both endocrine and PCP encounters.

### Act 2: Patient View (2 min)

**Beat 5: The Switch (15 sec)**
Toggle to Patient mode. Same patient, same data — watch the interface transform. Dashboard now says "Your Medications," "Your Lab Results" in plain language.

**Beat 6: Same Question, Different Lens (45 sec)**
Type: *"Have I had any bad reactions to my medications?"*

Expected: Same facts as Beat 2, but in plain language:
"Based on your records, you've had a couple of medication adjustments. In early 2024, you developed a cough from a blood pressure medication, so your doctor switched you to a different one that worked better. Later, you mentioned muscle aches, and your doctor lowered the dose of your diabetes prevention medication. Both issues were handled well."

No jargon. No drug class names unless explained. Friendly citations.

**Beat 7: Patient-Initiated Query (30 sec)**
Type: *"Can I stop taking any of my medications?"*

Expected: References Dr. Patel's plan to potentially taper metformin if next A1C is stable. Suggests discussing with care team. Does NOT give medical advice — frames as "your doctor mentioned..."

**Beat 8: Live Ingest (30 sec)**
From provider view, paste a new note. Switch to patient view. Query immediately returns the new information. Same memory, instant, both perspectives.

### Key Differentiators to Highlight

1. **One memory, two lenses** — same XTrace data pool, role-adapted retrieval + presentation. No duplicate storage.
2. **No chunking / no RAG pipeline** — XTrace extracts semantic *facts*, not text chunks. Answers are precise, not "here's a paragraph."
3. **Visibility scoping** — provider-only notes (referral rationale, differentials) are automatically excluded from patient queries via metadata filters.
4. **Contradiction tracking** — lisinopril→losartan is tracked via `memories_superseded_by`. The system *knows* one replaced the other.
5. **Instant queryability** — live ingest → facts available in seconds.

---

## 6. File Structure

```
xtrace-medical-portal/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                    # Main portal with role context
│   ├── api/
│   │   ├── dashboard/route.ts      # GET — list memories, role-scoped
│   │   ├── query/route.ts          # POST — search → Claude → role-adapted answer
│   │   ├── ingest/route.ts         # POST — format + ingest encounter/message
│   │   └── seed/route.ts           # POST — load synthetic patient data
│   └── components/
│       ├── RoleToggle.tsx          # Provider / Patient switcher
│       ├── PatientSelector.tsx     # Dropdown for provider to pick patient
│       ├── Dashboard.tsx           # Adaptive left panel
│       ├── Timeline.tsx            # Encounter timeline
│       ├── MedicationList.tsx      # Active meds (adapts labels by role)
│       ├── LabResults.tsx          # Recent labs (adapts interpretation by role)
│       ├── ChatInterface.tsx       # Right panel (same component, role-aware)
│       ├── ChatMessage.tsx         # Message with role-adapted citations
│       └── IngestForm.tsx          # New note (provider) / message (patient)
├── lib/
│   ├── xtrace.ts                   # MemoryClient singleton
│   ├── claude.ts                   # Anthropic client + role-based prompt templates
│   ├── roles.ts                    # Role definitions, prompts, filter builders
│   └── seed-data.ts                # Maria Santos encounter data
├── .env.local                      # XTRACE_API_KEY, XTRACE_ORG_ID, ANTHROPIC_API_KEY
├── package.json
└── tailwind.config.ts
```

---

## 7. Build Order (Hackathon Sequence)

| Phase | Task | Time |
|---|---|---|
| 0 | `npx create-next-app`, install deps, env setup | 15 min |
| 1 | Write `seed-data.ts` — all 12 encounters as XTrace messages with metadata | 45 min |
| 2 | Write `roles.ts` — role definitions, system prompts, filter builders | 20 min |
| 3 | Build `/api/seed` + `/api/ingest` — verify data lands in XTrace | 30 min |
| 4 | Build `/api/query` — role-scoped search + Claude pipeline | 45 min |
| 5 | Build `/api/dashboard` — list + group by encounter type, role-scoped | 20 min |
| 6 | Build ChatInterface — input + response + role-adapted citations | 60 min |
| 7 | Build Dashboard — timeline + meds + labs with role-adaptive labels | 50 min |
| 8 | Build RoleToggle + PatientSelector | 15 min |
| 9 | Build IngestForm — new note (provider) / message (patient) | 20 min |
| 10 | Polish: layout, loading states, demo dry run | 30 min |
| | **Total** | **~6 hrs** |

---

## 8. Environment Variables

```env
XTRACE_API_KEY=xtk_...
XTRACE_ORG_ID=org_...
ANTHROPIC_API_KEY=sk-ant-...
```

## 9. Key Dependencies

```json
{
  "@xtraceai/memory": "latest",
  "@anthropic-ai/sdk": "latest",
  "next": "14",
  "react": "18",
  "tailwindcss": "3",
  "lucide-react": "latest"
}
```

## 10. Future Extensions (Post-Hackathon)

- **Real auth** — OAuth + RBAC replacing the demo toggle
- **Multi-patient** — provider dashboard with patient roster
- **FHIR integration** — ingest from EHR systems via FHIR R4 resources
- **Audit trail** — log every query with role, timestamp, patient context for HIPAA
- **Care team scoping** — `metadata.care_team` filter so providers only see their patients
- **Notification layer** — alert providers when patient messages are ingested
- **Voice ingest** — Whisper → transcript → XTrace pipeline for dictated notes
