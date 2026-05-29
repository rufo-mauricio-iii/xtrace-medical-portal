"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Activity,
  Pill,
  FlaskConical,
  Clock,
  AlertTriangle,
  Send,
  Plus,
  Stethoscope,
  User,
  Loader2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  X,
  TrendingUp,
  Pencil,
  Trash2,
  ClipboardList,
} from "lucide-react";

type Role = "provider" | "patient";

interface Source {
  id: string;
  type: string;
  text: string;
  metadata: Record<string, string>;
  categories: string[];
  score: number;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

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

interface EpisodeCard {
  id: string;
  title: string;
  text: string;
  startedAt: string | null;
  endedAt: string | null;
  items: Card[];
}

interface HistoryStep {
  id: string;
  text: string;
  date: string | null;
  status: string;
  provider: string | null;
}

interface HistoryChain {
  id: string;
  title: string;
  category: string;
  steps: HistoryStep[];
}

interface Patient {
  id: string;
  name: string;
  dob: string;
  mrn: string;
  allergies: string;
  problems: string[];
}

const CATEGORY_COLORS: Record<string, string> = {
  "vital-signs": "border-l-blue-500",
  medications: "border-l-purple-500",
  labs: "border-l-teal-500",
  diagnoses: "border-l-amber-500",
  "care-plan": "border-l-green-500",
  referrals: "border-l-gray-500",
  allergies: "border-l-red-500",
  "clinical-note": "border-l-blue-400",
};

function visibleToRole(visibility: string, role: Role): boolean {
  return role === "provider" || visibility !== "provider_only";
}

export default function MedPortal() {
  const [role, setRole] = useState<Role>("provider");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [showIngest, setShowIngest] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [demoMode, setDemoMode] = useState(true);

  // Dashboard data (derived from XTrace memories)
  const [patient, setPatient] = useState<Patient | null>(null);
  const [medications, setMedications] = useState<Card[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [labs, setLabs] = useState<Card[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeCard[]>([]);
  const [chains, setChains] = useState<HistoryChain[]>([]);

  const [expandedEp, setExpandedEp] = useState<string | null>(null);
  const [expandedChain, setExpandedChain] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  // Ingest form
  const [ingestNote, setIngestNote] = useState("");
  const [ingestProvider, setIngestProvider] = useState("Dr. Chen");
  const [ingestType, setIngestType] = useState("office_visit");

  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchDashboard = useCallback(async () => {
    const res = await fetch(`/api/dashboard?demo=${demoMode ? 1 : 0}`);
    if (!res.ok) return;
    const data = await res.json();
    setPatient(data.patient);
    setMedications(data.medications ?? []);
    setProblems(data.problems ?? []);
    setLabs(data.labs ?? []);
    setEpisodes(data.episodes ?? []);
  }, [demoMode]);

  const fetchHistory = useCallback(async () => {
    const res = await fetch(`/api/history?role=${role}&demo=${demoMode ? 1 : 0}`);
    if (!res.ok) return;
    const data = await res.json();
    setChains(data.chains ?? []);
  }, [role, demoMode]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSeed() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demo: demoMode }),
      });
      const data = await res.json();
      setSeeded(true);
      await Promise.all([fetchDashboard(), fetchHistory()]);
      setMessages([
        {
          id: "seed",
          role: "assistant",
          content: `Loaded ${data.totalMemoriesCreated} memories from ${data.encountersProcessed} encounters${
            data.supersededCount
              ? `, including ${data.supersededCount} facts that superseded earlier ones`
              : ""
          }. ${data.demo ? "(Demo mode — synthetic data.)" : ""} Ready to query.`,
        },
      ]);
    } catch {
      setMessages([
        {
          id: "seed-err",
          role: "assistant",
          content: "Failed to seed data. Check your XTrace credentials.",
        },
      ]);
    }
    setSeeding(false);
  }

  async function handleSend() {
    if (!input.trim() || loading) return;
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: input,
          patientId: patient?.id ?? "patient_maria_santos",
          role,
          demo: demoMode,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.answer,
          sources: data.sources,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: "Error querying. Please try again.",
        },
      ]);
    }
    setLoading(false);
  }

  async function handleIngest() {
    if (!ingestNote.trim()) return;
    setIngesting(true);
    const today = new Date().toISOString().split("T")[0];
    try {
      await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient?.id ?? "patient_maria_santos",
          note: ingestNote,
          encounterType: ingestType,
          provider: ingestProvider,
          department: "primary-care",
          date: today,
          demo: demoMode,
        }),
      });
      await fetchDashboard();
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: `New ${ingestType.replace(/_/g, " ")} note ingested and memorized. You can query it immediately.`,
        },
      ]);
      setIngestNote("");
      setShowIngest(false);
    } catch {
      // ignore
    }
    setIngesting(false);
  }

  async function handleRetract(id: string) {
    await fetch(`/api/memory/${id}?role=${role}&demo=${demoMode ? 1 : 0}`, {
      method: "DELETE",
    });
    await Promise.all([fetchDashboard(), fetchHistory()]);
  }

  async function handleEditSave(id: string) {
    await fetch(`/api/memory/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: editText, role, demo: demoMode }),
    });
    setEditingId(null);
    setEditText("");
    await Promise.all([fetchDashboard(), fetchHistory()]);
  }

  const allCategories = Array.from(
    new Set(episodes.flatMap((ep) => ep.items.map((i) => i.category).filter(Boolean)))
  ) as string[];

  return (
    <div className="h-screen flex flex-col" style={{ background: "var(--bg)" }}>
      {/* Header */}
      <header
        className="flex items-center justify-between px-6 py-3 border-b"
        style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}
      >
        <div className="flex items-center gap-3">
          <Activity size={24} style={{ color: "var(--accent)" }} />
          <h1 className="text-lg font-semibold" style={{ color: "var(--text)" }}>
            MedMemory
          </h1>
          <span
            className="text-xs px-2 py-0.5 rounded-full"
            style={{ background: "var(--accent-light)", color: "var(--accent)" }}
          >
            Powered by XTrace
          </span>
          <button
            onClick={() => setDemoMode((v) => !v)}
            className="text-xs px-2 py-0.5 rounded-full transition-colors"
            style={{
              background: demoMode ? "var(--warning-light)" : "var(--bg-tertiary)",
              color: demoMode ? "var(--warning)" : "var(--text-secondary)",
            }}
            title="Toggle between synthetic demo data and live XTrace"
          >
            {demoMode ? "Demo data" : "Live XTrace"}
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: "var(--border)" }}>
            <button
              onClick={() => setRole("provider")}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors"
              style={{
                background: role === "provider" ? "var(--accent)" : "var(--bg)",
                color: role === "provider" ? "#fff" : "var(--text-secondary)",
              }}
            >
              <Stethoscope size={14} /> Provider
            </button>
            <button
              onClick={() => setRole("patient")}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors"
              style={{
                background: role === "patient" ? "var(--accent)" : "var(--bg)",
                color: role === "patient" ? "#fff" : "var(--text-secondary)",
              }}
            >
              <User size={14} /> Patient
            </button>
          </div>

          {!seeded ? (
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors"
              style={{
                background: seeding ? "var(--bg-tertiary)" : "var(--success)",
                color: seeding ? "var(--text-muted)" : "#fff",
              }}
            >
              {seeding ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Seeding...
                </>
              ) : (
                <>
                  <Plus size={14} /> Load Demo Data
                </>
              )}
            </button>
          ) : (
            <span className="flex items-center gap-1 text-sm" style={{ color: "var(--success)" }}>
              <CheckCircle2 size={14} /> Data Loaded
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel — Dashboard */}
        <aside
          className="w-[440px] border-r overflow-y-auto"
          style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}
        >
          {patient && (
            <div className="p-4 space-y-5">
              {/* Patient Header */}
              <div className="rounded-xl p-4 border" style={{ background: "var(--bg)", borderColor: "var(--border)" }}>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: "var(--text)" }}>
                      {role === "patient" ? `Welcome, ${patient.name.split(" ")[0]}` : patient.name}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {role === "provider"
                        ? `DOB: ${patient.dob} · MRN: ${patient.mrn}`
                        : `Date of Birth: ${new Date(patient.dob).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`}
                    </p>
                  </div>
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold"
                    style={{ background: "var(--accent-light)", color: "var(--accent)" }}
                  >
                    MS
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {role === "provider" && (
                    <span
                      className="text-xs px-2 py-0.5 rounded-full"
                      style={{ background: "var(--warning-light)", color: "var(--warning)" }}
                    >
                      <AlertTriangle size={10} className="inline mr-1" />
                      {patient.allergies}
                    </span>
                  )}
                  {problems.map((p) => (
                    <span
                      key={p}
                      className="text-xs px-2 py-0.5 rounded-full"
                      style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)" }}
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              {/* Changes over time (Feature 2) */}
              {chains.length > 0 && (
                <section>
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <TrendingUp size={12} />
                    {role === "provider" ? "Changes over time" : "How things have changed"}
                  </h3>
                  <div className="space-y-2">
                    {chains.map((chain) => {
                      const latest = chain.steps[chain.steps.length - 1];
                      const open = expandedChain === chain.id;
                      return (
                        <div
                          key={chain.id}
                          className="rounded-lg border"
                          style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          <button
                            onClick={() => setExpandedChain(open ? null : chain.id)}
                            className="w-full text-left p-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium" style={{ color: "var(--text)" }}>
                                {chain.title}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className="text-xs px-1.5 py-0.5 rounded-full"
                                  style={{ background: "var(--accent-light)", color: "var(--accent)" }}
                                >
                                  {chain.steps.length - 1} change{chain.steps.length - 1 > 1 ? "s" : ""}
                                </span>
                                {open ? (
                                  <ChevronUp size={12} style={{ color: "var(--text-muted)" }} />
                                ) : (
                                  <ChevronDown size={12} style={{ color: "var(--text-muted)" }} />
                                )}
                              </div>
                            </div>
                            <p className="text-xs mt-1" style={{ color: "var(--success)" }}>
                              Now: {latest.text}
                            </p>
                          </button>
                          {open && (
                            <div className="px-3 pb-3 space-y-2 border-t pt-2" style={{ borderColor: "var(--border)" }}>
                              {chain.steps.map((step) => (
                                <div key={step.id} className="flex items-start gap-2">
                                  <span
                                    className="text-xs px-1.5 py-0.5 rounded-full shrink-0"
                                    style={{
                                      background:
                                        step.status === "active" ? "var(--success-light)" : "var(--bg-tertiary)",
                                      color:
                                        step.status === "active" ? "var(--success)" : "var(--text-muted)",
                                    }}
                                  >
                                    {step.date ?? "—"}
                                  </span>
                                  <p
                                    className="text-xs"
                                    style={{
                                      color:
                                        step.status === "active" ? "var(--text)" : "var(--text-muted)",
                                      textDecoration:
                                        step.status === "superseded" ? "line-through" : "none",
                                    }}
                                  >
                                    {step.text}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Medications (from artifacts/facts) */}
              {medications.filter((m) => visibleToRole(m.visibility, role)).length > 0 && (
                <section>
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Pill size={12} />
                    {role === "provider" ? "Active Medications" : "Your Medications"}
                  </h3>
                  <div className="space-y-2">
                    {medications
                      .filter((m) => visibleToRole(m.visibility, role))
                      .map((med) => (
                        <div
                          key={med.id}
                          className="rounded-lg p-3 border"
                          style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          <span className="text-sm font-medium" style={{ color: "var(--text)" }}>
                            {med.title}
                          </span>
                          {med.detail && (
                            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                              {med.detail}
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Recent labs (current facts) */}
              {labs.filter((l) => visibleToRole(l.visibility, role)).length > 0 && (
                <section>
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FlaskConical size={12} />
                    {role === "provider" ? "Latest Labs" : "Your Latest Results"}
                  </h3>
                  <div className="space-y-2">
                    {labs
                      .filter((l) => visibleToRole(l.visibility, role))
                      .slice(0, 4)
                      .map((lab) => (
                        <div
                          key={lab.id}
                          className="rounded-lg p-3 border flex justify-between items-center"
                          style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          <span className="text-sm" style={{ color: "var(--text)" }}>
                            {lab.title}
                          </span>
                          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                            {lab.date}
                          </span>
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Timeline grouped by episode (Feature 3) */}
              <section>
                <h3
                  className="text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Clock size={12} />
                  {role === "provider" ? "Care Episodes" : "Your Care Journey"}
                </h3>

                {/* Category filter (Feature 5) */}
                {allCategories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <button
                      onClick={() => setCategoryFilter(null)}
                      className="text-xs px-2 py-0.5 rounded-full border"
                      style={{
                        borderColor: "var(--border)",
                        background: categoryFilter === null ? "var(--accent)" : "var(--bg)",
                        color: categoryFilter === null ? "#fff" : "var(--text-secondary)",
                      }}
                    >
                      All
                    </button>
                    {allCategories.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCategoryFilter(c)}
                        className="text-xs px-2 py-0.5 rounded-full border"
                        style={{
                          borderColor: "var(--border)",
                          background: categoryFilter === c ? "var(--accent)" : "var(--bg)",
                          color: categoryFilter === c ? "#fff" : "var(--text-secondary)",
                        }}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-3">
                  {episodes.map((ep) => {
                    const items = ep.items
                      .filter((i) => visibleToRole(i.visibility, role))
                      .filter((i) => !categoryFilter || i.category === categoryFilter);
                    if (items.length === 0) return null;
                    const open = expandedEp === ep.id;
                    return (
                      <div key={ep.id}>
                        <button
                          onClick={() => setExpandedEp(open ? null : ep.id)}
                          className="w-full text-left flex items-center justify-between"
                        >
                          <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: "var(--text)" }}>
                            <ClipboardList size={13} style={{ color: "var(--accent)" }} />
                            {ep.title}
                          </span>
                          {open ? (
                            <ChevronUp size={12} style={{ color: "var(--text-muted)" }} />
                          ) : (
                            <ChevronDown size={12} style={{ color: "var(--text-muted)" }} />
                          )}
                        </button>
                        {open && (
                          <div className="mt-1.5 space-y-1.5">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className={`rounded-lg p-2.5 border border-l-[3px] ${
                                  CATEGORY_COLORS[item.category ?? ""] ?? "border-l-gray-400"
                                }`}
                                style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                              >
                                {editingId === item.id ? (
                                  <div className="space-y-1.5">
                                    <textarea
                                      value={editText}
                                      onChange={(e) => setEditText(e.target.value)}
                                      rows={2}
                                      className="w-full text-xs rounded px-2 py-1 border"
                                      style={{ background: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text)" }}
                                    />
                                    <div className="flex gap-2">
                                      <button
                                        onClick={() => handleEditSave(item.id)}
                                        className="text-xs px-2 py-0.5 rounded"
                                        style={{ background: "var(--success)", color: "#fff" }}
                                      >
                                        Save
                                      </button>
                                      <button
                                        onClick={() => setEditingId(null)}
                                        className="text-xs px-2 py-0.5 rounded"
                                        style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)" }}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="text-xs font-medium" style={{ color: "var(--text)" }}>
                                        {item.title}
                                      </span>
                                      <span className="text-xs shrink-0" style={{ color: "var(--text-muted)" }}>
                                        {item.date}
                                      </span>
                                    </div>
                                    {item.detail && (
                                      <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                                        {item.detail}
                                      </p>
                                    )}
                                    <div className="flex items-center justify-between mt-1">
                                      {item.category && (
                                        <span
                                          className="text-xs px-1.5 py-0.5 rounded-full"
                                          style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}
                                        >
                                          {item.category}
                                        </span>
                                      )}
                                      {role === "provider" && (
                                        <div className="flex gap-2">
                                          <button
                                            onClick={() => {
                                              setEditingId(item.id);
                                              setEditText(item.detail ? `${item.title} — ${item.detail}` : item.title);
                                            }}
                                            title="Edit"
                                            style={{ color: "var(--text-muted)" }}
                                          >
                                            <Pencil size={12} />
                                          </button>
                                          <button
                                            onClick={() => handleRetract(item.id)}
                                            title="Retract"
                                            style={{ color: "var(--danger)" }}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </aside>

        {/* Right Panel — Chat */}
        <main className="flex-1 flex flex-col" style={{ background: "var(--bg)" }}>
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <Activity size={48} style={{ color: "var(--text-muted)" }} className="mb-4 opacity-30" />
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  {!seeded
                    ? 'Click "Load Demo Data" to load patient records into XTrace, then start querying.'
                    : role === "provider"
                    ? "Ask about this patient's history, medications, trends, or safety concerns."
                    : "Ask about your health records, medications, or test results."}
                </p>
                {seeded && (
                  <div className="mt-4 flex flex-wrap gap-2 max-w-md justify-center">
                    {(role === "provider"
                      ? [
                          "What medications has this patient tried?",
                          "How has BP trended over the past year?",
                          "Is ibuprofen safe for this patient?",
                          "What did endocrinology recommend?",
                        ]
                      : [
                          "Have I had any bad reactions to my medications?",
                          "How are my blood sugar levels doing?",
                          "Can I stop taking any of my medications?",
                          "What happened at my last visit?",
                        ]
                    ).map((q) => (
                      <button
                        key={q}
                        onClick={() => setInput(q)}
                        className="text-xs px-3 py-1.5 rounded-full border transition-colors hover:opacity-80"
                        style={{ borderColor: "var(--border)", color: "var(--accent)", background: "var(--accent-light)" }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className="max-w-[85%] rounded-xl px-4 py-3"
                  style={{
                    background: msg.role === "user" ? "var(--accent)" : "var(--bg-secondary)",
                    color: msg.role === "user" ? "#fff" : "var(--text)",
                    border: msg.role === "assistant" ? "1px solid var(--border)" : "none",
                  }}
                >
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <details className="mt-2">
                      <summary
                        className="text-xs cursor-pointer opacity-60 hover:opacity-100"
                        style={{ color: msg.role === "user" ? "#fff" : "var(--text-muted)" }}
                      >
                        {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""} referenced
                      </summary>
                      <div className="mt-1 space-y-1.5">
                        {msg.sources.slice(0, 5).map((s, i) => (
                          <div key={i}>
                            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                              [{Math.round(s.score * 100)}%] {s.metadata.encounter_date ?? ""}: {s.text.slice(0, 90)}
                              {s.text.length > 90 ? "..." : ""}
                            </p>
                            {s.categories && s.categories.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {s.categories.map((c) => (
                                  <span
                                    key={c}
                                    className="text-xs px-1.5 py-0.5 rounded-full"
                                    style={{ background: "var(--accent-light)", color: "var(--accent)" }}
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 border" style={{ background: "var(--bg-secondary)", borderColor: "var(--border)" }}>
                  <div className="flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin" style={{ color: "var(--accent)" }} />
                    <span className="text-sm" style={{ color: "var(--text-muted)" }}>
                      Searching records &amp; generating answer...
                    </span>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Ingest Panel */}
          {showIngest && (
            <div className="border-t p-4" style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium" style={{ color: "var(--text)" }}>
                  {role === "provider" ? "New Clinical Note" : "Message Your Doctor"}
                </h3>
                <button onClick={() => setShowIngest(false)}>
                  <X size={16} style={{ color: "var(--text-muted)" }} />
                </button>
              </div>
              {role === "provider" && (
                <div className="flex gap-2 mb-2">
                  <select
                    value={ingestType}
                    onChange={(e) => setIngestType(e.target.value)}
                    className="text-xs rounded-md px-2 py-1 border"
                    style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }}
                  >
                    <option value="office_visit">Office Visit</option>
                    <option value="phone_triage">Phone Triage</option>
                    <option value="lab_result">Lab Result</option>
                    <option value="urgent_care">Urgent Care</option>
                  </select>
                  <input
                    value={ingestProvider}
                    onChange={(e) => setIngestProvider(e.target.value)}
                    placeholder="Provider"
                    className="text-xs rounded-md px-2 py-1 border flex-1"
                    style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }}
                  />
                </div>
              )}
              <div className="flex gap-2">
                <textarea
                  value={ingestNote}
                  onChange={(e) => setIngestNote(e.target.value)}
                  placeholder={
                    role === "provider"
                      ? "Paste or dictate clinical note..."
                      : "Type your message to your care team..."
                  }
                  rows={3}
                  className="flex-1 text-sm rounded-lg px-3 py-2 border resize-none"
                  style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                <button
                  onClick={handleIngest}
                  disabled={ingesting || !ingestNote.trim()}
                  className="self-end px-3 py-2 rounded-lg text-sm font-medium"
                  style={{
                    background: ingesting ? "var(--bg-tertiary)" : "var(--success)",
                    color: ingesting ? "var(--text-muted)" : "#fff",
                  }}
                >
                  {ingesting ? <Loader2 size={14} className="animate-spin" /> : "Submit"}
                </button>
              </div>
            </div>
          )}

          {/* Input Bar */}
          <div className="border-t p-4" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
            <div className="flex gap-2">
              <button
                onClick={() => setShowIngest(!showIngest)}
                className="shrink-0 p-2 rounded-lg border transition-colors"
                style={{
                  borderColor: "var(--border)",
                  color: showIngest ? "var(--accent)" : "var(--text-muted)",
                  background: showIngest ? "var(--accent-light)" : "var(--bg)",
                }}
                title={role === "provider" ? "New Clinical Note" : "Message Doctor"}
              >
                <Plus size={18} />
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
                placeholder={
                  role === "provider"
                    ? "Ask about this patient's history..."
                    : "Ask about your health records..."
                }
                disabled={!seeded}
                className="flex-1 text-sm rounded-lg px-4 py-2 border outline-none"
                style={{ background: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text)" }}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || loading || !seeded}
                className="shrink-0 p-2 rounded-lg transition-colors"
                style={{
                  background: input.trim() && seeded ? "var(--accent)" : "var(--bg-tertiary)",
                  color: input.trim() && seeded ? "#fff" : "var(--text-muted)",
                }}
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
