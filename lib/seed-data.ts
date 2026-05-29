export interface Encounter {
  id: string;
  date: string;
  type: string;
  provider: string;
  department: string;
  facility: string;
  visibility: string;
  messages: { role: string; content: string }[];
  // For dashboard display
  title: string;
  summary: string;
}

export const PATIENT = {
  id: "patient_maria_santos",
  name: "Maria Santos",
  dob: "1979-03-22",
  mrn: "00847291",
  allergies: "No known drug allergies",
  problems: ["Hypertension (Stage 1)", "Prediabetes"],
};

export const ENCOUNTERS: Encounter[] = [
  {
    id: "enc_2024-01-10_initial-visit",
    date: "2024-01-10",
    type: "office_visit",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Initial Visit",
    summary: "Fatigue, elevated BP 148/92. Labs ordered.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-01-10]
Provider: Dr. Chen | Department: Primary Care

Chief Complaint: Persistent fatigue x3 months, occasional headaches.
Vitals: BP 148/92, HR 78, BMI 27.2.
Exam: Unremarkable except elevated BP.
Assessment: Stage 1 hypertension. Fatigue — r/o metabolic causes.
Plan: CBC, BMP, lipid panel, A1C. Lifestyle modifications (DASH diet, exercise 150 min/week). Follow-up 6 weeks. Hold on antihypertensives pending lifestyle trial.`,
      },
    ],
  },
  {
    id: "enc_2024-01-12_lab-results",
    date: "2024-01-12",
    type: "lab_result",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Lab Results",
    summary: "Glucose 108, A1C 5.9% (prediabetic), LDL 142.",
    messages: [
      {
        role: "assistant",
        content: `[Lab Results - 2024-01-12]
Ordered by: Dr. Chen

CBC: WNL
BMP: Glucose 108 mg/dL (H), BUN 14, Creatinine 0.9, K 4.1
Lipid Panel: Total cholesterol 228, LDL 142, HDL 48, Triglycerides 180
HbA1c: 5.9% (prediabetic range)`,
      },
    ],
  },
  {
    id: "enc_2024-02-22_followup",
    date: "2024-02-22",
    type: "office_visit",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Follow-up Visit",
    summary: "BP 145/90, starting lisinopril 10mg.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-02-22]
Provider: Dr. Chen | Department: Primary Care

Interval: Patient tried DASH diet, walking 3x/week. Fatigue slightly improved.
Vitals: BP 145/90.
Assessment: BP not at goal despite lifestyle changes. Prediabetes stable.
Plan: Start lisinopril 10mg daily. Continue lifestyle modifications. Recheck BP and labs in 6 weeks.`,
      },
    ],
  },
  {
    id: "enc_2024-03-15_phone-triage",
    date: "2024-03-15",
    type: "phone_triage",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Phone Triage — Cough",
    summary: "Dry cough from lisinopril. Switched to losartan 50mg.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-03-15 - Phone Triage]
Provider: Dr. Chen

Patient reports persistent dry cough x2 weeks since starting lisinopril. No fever, no shortness of breath. Cough is worse at night, non-productive.
Assessment: Likely ACE inhibitor-induced cough (common adverse effect).
Plan: Discontinue lisinopril. Switch to losartan 50mg daily (ARB class — no cough risk). Follow-up if symptoms persist beyond 1 week.`,
      },
    ],
  },
  {
    id: "enc_2024-04-20_followup-labs",
    date: "2024-04-20",
    type: "office_visit",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Follow-up + Labs",
    summary: "BP 132/84, cough resolved. Losartan tolerated. A1C 5.7.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-04-20]
Provider: Dr. Chen | Department: Primary Care

Vitals: BP 132/84. Cough resolved within 5 days of stopping lisinopril. Tolerating losartan well, no side effects.
Labs: Glucose 98 (improved), A1C 5.7, LDL 135.
Assessment: BP improving on losartan. Prediabetes trending favorably.
Plan: Continue losartan 50mg. Referral to endocrinology for prediabetes co-management. Recheck in 3 months.`,
      },
    ],
  },
  {
    id: "enc_2024-06-05_referral",
    date: "2024-06-05",
    type: "referral",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "provider_only",
    title: "Referral to Endocrinology",
    summary: "Referral to Dr. Patel for prediabetes management.",
    messages: [
      {
        role: "assistant",
        content: `[Referral Note - 2024-06-05]
From: Dr. Chen (Primary Care) → To: Dr. Patel (Endocrinology)

Referring Maria Santos for prediabetes management. A1C peaked at 5.9%, now 5.7% with lifestyle changes. Family history: mother with T2DM. Concurrent hypertension managed with losartan. Requesting evaluation for pharmacologic intervention to prevent progression to diabetes.`,
      },
    ],
  },
  {
    id: "enc_2024-06-20_endocrinology",
    date: "2024-06-20",
    type: "office_visit",
    provider: "Dr. Patel",
    department: "endocrinology",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Endocrinology Visit",
    summary: "Started metformin 500mg. Glucose monitoring plan.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-06-20]
Provider: Dr. Patel | Department: Endocrinology

New patient eval for prediabetes. Reviewed labs and PCP notes.
Assessment: Prediabetes with adverse family history. BMI 26.8 (improved).
Plan: Start metformin 500mg daily with dinner (GI tolerance). Continue lifestyle modifications. Home glucose monitoring 2x/week fasting. Recheck A1C in 3 months. Goal: A1C < 5.7.`,
      },
    ],
  },
  {
    id: "enc_2024-09-15_followup",
    date: "2024-09-15",
    type: "office_visit",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Follow-up",
    summary: "BP 128/80, A1C 5.5. Excellent progress.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2024-09-15]
Provider: Dr. Chen | Department: Primary Care

Vitals: BP 128/80. Weight down 4 lbs.
Labs: A1C 5.5, LDL 128, fasting glucose 94.
Patient reports good adherence to metformin and exercise.
Assessment: Excellent progress across all parameters.
Plan: Continue current regimen. Annual labs in December.`,
      },
    ],
  },
  {
    id: "enc_2024-12-01_patient-message",
    date: "2024-12-01",
    type: "patient_message",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Patient Message — Muscle Aches",
    summary: "Patient reports leg muscle aches, asks about metformin.",
    messages: [
      {
        role: "user",
        content:
          "Hi Dr. Chen, I've been having muscle aches in my legs for the past 2 weeks, especially after exercise. Could this be from the metformin? It's not severe but it's new and I wanted to ask before my next appointment.",
      },
      {
        role: "assistant",
        content:
          "Hi Maria, muscle aches can occasionally occur with metformin, though it's less common than GI side effects. Let's discuss at your January appointment. If the pain worsens or you notice any dark urine, please come in sooner. Continue the medication for now.",
      },
    ],
  },
  {
    id: "enc_2025-01-15_annual-physical",
    date: "2025-01-15",
    type: "office_visit",
    provider: "Dr. Chen",
    department: "primary-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Annual Physical",
    summary: "BP 125/78, A1C 5.4. Metformin reduced to 250mg, added CoQ10.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2025-01-15]
Provider: Dr. Chen | Department: Primary Care

Vitals: BP 125/78, BMI 26.1.
Labs: A1C 5.4, LDL 118, fasting glucose 91. CK level: normal (87 U/L).
Muscle aches: intermittent, no objective weakness, CK normal.
Assessment: Hypertension well-controlled. Prediabetes near remission. Muscle aches likely metformin-related, mild.
Plan: Reduce metformin to 250mg. Add CoQ10 200mg daily (may help with muscle symptoms). Continue losartan. Exercise: cleared for moderate intensity including running. Follow-up 3 months.`,
      },
    ],
  },
  {
    id: "enc_2025-04-10_urgent-care",
    date: "2025-04-10",
    type: "urgent_care",
    provider: "Dr. Kim",
    department: "urgent-care",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Urgent Care — Ankle Sprain",
    summary: "Grade 1 ankle sprain. NSAID caution due to HTN.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2025-04-10 - Urgent Care]
Provider: Dr. Kim | Department: Urgent Care

Chief Complaint: Right ankle pain after stumbling while running.
Exam: Mild swelling lateral malleolus. Tender over ATFL. Negative Ottawa rules.
X-ray: No fracture identified.
Assessment: Grade 1 ankle sprain, right.
Plan: RICE protocol x48 hours. Ibuprofen 400mg q6h PRN x5 days.
NOTE: Patient has hypertension managed with losartan — avoid prolonged NSAID use. Transition to acetaminophen after acute phase.
Return if not improving in 7 days.`,
      },
    ],
  },
  {
    id: "enc_2025-06-01_endo-followup",
    date: "2025-06-01",
    type: "office_visit",
    provider: "Dr. Patel",
    department: "endocrinology",
    facility: "Bay Area Medical Center",
    visibility: "all",
    title: "Endocrinology Follow-up",
    summary: "A1C 5.3 — prediabetes in remission. Metformin taper discussed.",
    messages: [
      {
        role: "assistant",
        content: `[Clinical Note - 2025-06-01]
Provider: Dr. Patel | Department: Endocrinology

Labs: A1C 5.3, fasting glucose 89.
Assessment: Prediabetes essentially in remission. Excellent response to lifestyle + low-dose metformin.
Plan: If next A1C (September) remains ≤5.4, will taper off metformin entirely. Continue lifestyle measures indefinitely. Patient very motivated. Discharge back to PCP for routine monitoring if next A1C stable.`,
      },
    ],
  },
];
