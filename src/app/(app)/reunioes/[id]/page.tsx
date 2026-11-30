"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Cloud,
  CloudOff,
  ExternalLink,
  FileDown,
  FileText,
  FolderKanban,
  Link2,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import type { MeetingType } from "@/db/schema";
import { MEETING_TYPES, MEETING_TYPE_MAP } from "@/lib/constants";
import {
  MEETING_TEMPLATES,
  getMeetingTemplateHtml,
  type MeetingTemplateId,
} from "@/lib/meeting-templates";
import { formatDate, toDateInputValue } from "@/lib/format";
import { stripHtmlToPreview } from "@/lib/sanitize-html";
import { fetchJsonCached, invalidateApiCache } from "@/lib/client-cache";
import { MeetingEditor } from "@/components/MeetingEditor";
import {
  TaskFormModal,
  type SimpleProject,
} from "@/components/TaskFormModal";
import type { SimpleClient } from "@/components/ProjectFormModal";
import type { SimpleUser } from "@/components/LeadFormModal";

interface SimpleLead {
  id: string;
  company: string;
  contactName?: string | null;
}

interface MeetingDetail {
  id: string;
  title: string;
  meetingDate: string;
  meetingType: MeetingType;
  template: string | null;
  leadId: string | null;
  leadCompany: string | null;
  clientId: string | null;
  clientCompany: string | null;
  projectId: string | null;
  projectName: string | null;
  participants: string | null;
  content: string | null;
  topicsDiscussed: string | null;
  decisions: string | null;
  nextActions: string | null;
  responsibles: string | null;
  dueDate: string | null;
  externalUrl: string | null;
  notes: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FormSnapshot {
  title: string;
  meetingDate: string;
  meetingType: MeetingType;
  template: MeetingTemplateId;
  leadId: string;
  clientId: string;
  projectId: string;
  participants: string;
  content: string;
  decisions: string;
  nextActions: string;
  responsibles: string;
  dueDate: string;
  externalUrl: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildLegacyContent(m: MeetingDetail): string {
  const existing = (m.content ?? "").trim();
  if (existing && existing !== "<p></p>") return existing;
  const blocks: string[] = [];
  if (m.topicsDiscussed?.trim()) {
    blocks.push(
      `<h2>Assuntos discutidos</h2><p>${escapeHtml(m.topicsDiscussed.trim()).replace(/\n/g, "<br>")}</p>`
    );
  }
  if (m.notes?.trim()) {
    blocks.push(
      `<h2>Observações</h2><p>${escapeHtml(m.notes.trim()).replace(/\n/g, "<br>")}</p>`
    );
  }
  return blocks.length > 0 ? blocks.join("") : "<p></p>";
}

function isSafeExternalUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed);
}

export default function MeetingDocumentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [clients, setClients] = useState<SimpleClient[]>([]);
  const [projects, setProjects] = useState<SimpleProject[]>([]);
  const [leads, setLeads] = useState<SimpleLead[]>([]);
  const [users, setUsers] = useState<SimpleUser[]>([]);

  const [title, setTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingType, setMeetingType] = useState<MeetingType>("cliente");
  const [template, setTemplate] = useState<MeetingTemplateId>("em_branco");
  const [leadId, setLeadId] = useState("");
  const [clientId, setClientId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [participants, setParticipants] = useState("");
  const [content, setContent] = useState("<p></p>");
  const [decisions, setDecisions] = useState("");
  const [nextActions, setNextActions] = useState("");
  const [responsibles, setResponsibles] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [createdByName, setCreatedByName] = useState<string | null>(null);

  const [saveState, setSaveState] = useState<
    "saved" | "pending" | "saving" | "error"
  >("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskToast, setTaskToast] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const snapshotRef = useRef<FormSnapshot | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const templateMenuRef = useRef<HTMLDivElement>(null);

  const persistSnapshot = useCallback(
    async (snap: FormSnapshot) => {
      if (!id) return;
      const safeTitle = snap.title.trim() || "Reunião sem título";
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/meetings/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: safeTitle,
            meetingDate: snap.meetingDate || new Date().toISOString().slice(0, 10),
            meetingType: snap.meetingType,
            template: snap.template,
            leadId: snap.leadId || null,
            clientId: snap.clientId || null,
            projectId: snap.projectId || null,
            participants: snap.participants,
            content: snap.content,
            decisions: snap.decisions,
            nextActions: snap.nextActions,
            responsibles: snap.responsibles,
            dueDate: snap.dueDate || null,
            externalUrl: snap.externalUrl,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Erro ao salvar alterações");
        }
        setSaveState("saved");
        setLastSavedAt(new Date());
        invalidateApiCache("/api/meetings");
      } catch (err) {
        setSaveState("error");
        setSaveError(
          err instanceof Error ? err.message : "Erro ao salvar alterações"
        );
      }
    },
    [id]
  );

  const scheduleAutoSave = useCallback(
    (next: FormSnapshot, immediate = false) => {
      snapshotRef.current = next;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (immediate) {
        void persistSnapshot(next);
        return;
      }
      setSaveState("pending");
      debounceRef.current = setTimeout(() => {
        if (snapshotRef.current) {
          void persistSnapshot(snapshotRef.current);
        }
      }, 900);
    },
    [persistSnapshot]
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        templateMenuRef.current &&
        !templateMenuRef.current.contains(e.target as Node)
      ) {
        setTemplateMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (snapshotRef.current) {
          scheduleAutoSave(snapshotRef.current, true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [scheduleAutoSave]);

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load() {
      setLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const [mRes, cData, pData, lData, uData] = await Promise.all([
          fetch(`/api/meetings/${id}`),
          fetchJsonCached<{ clients: SimpleClient[] }>("/api/clients", {
            maxAgeMs: 45_000,
          }).catch(() => null),
          fetchJsonCached<{ projects: SimpleProject[] }>("/api/projects", {
            maxAgeMs: 45_000,
          }).catch(() => null),
          fetchJsonCached<{ leads: SimpleLead[] }>("/api/leads", {
            maxAgeMs: 45_000,
          }).catch(() => null),
          fetchJsonCached<{ users: SimpleUser[] }>("/api/users", {
            maxAgeMs: 60_000,
          }).catch(() => null),
        ]);

        if (!active) return;

        if (mRes.status === 404 || mRes.status === 400) {
          setNotFound(true);
          return;
        }
        if (!mRes.ok) {
          throw new Error("Não foi possível carregar o documento da reunião.");
        }

        const mJson = (await mRes.json()) as { meeting: MeetingDetail };
        const m = mJson.meeting;
        const resolvedContent = buildLegacyContent(m);
        const resolvedTemplate = (
          ["comercial", "cliente_alinhamento", "semanal_interna", "em_branco"].includes(
            m.template ?? ""
          )
            ? m.template
            : "em_branco"
        ) as MeetingTemplateId;
        const resolvedDate = toDateInputValue(m.meetingDate);

        setTitle(m.title);
        setMeetingDate(resolvedDate);
        setMeetingType(m.meetingType);
        setTemplate(resolvedTemplate);
        setLeadId(m.leadId ?? "");
        setClientId(m.clientId ?? "");
        setProjectId(m.projectId ?? "");
        setParticipants(m.participants ?? "");
        setContent(resolvedContent);
        setDecisions(m.decisions ?? "");
        setNextActions(m.nextActions ?? "");
        setResponsibles(m.responsibles ?? "");
        setDueDate(m.dueDate?.slice(0, 10) ?? "");
        setExternalUrl(m.externalUrl ?? "");
        setCreatedByName(m.createdByName ?? null);
        setLastSavedAt(m.updatedAt ? new Date(m.updatedAt) : null);

        snapshotRef.current = {
          title: m.title,
          meetingDate: resolvedDate,
          meetingType: m.meetingType,
          template: resolvedTemplate,
          leadId: m.leadId ?? "",
          clientId: m.clientId ?? "",
          projectId: m.projectId ?? "",
          participants: m.participants ?? "",
          content: resolvedContent,
          decisions: m.decisions ?? "",
          nextActions: m.nextActions ?? "",
          responsibles: m.responsibles ?? "",
          dueDate: m.dueDate?.slice(0, 10) ?? "",
          externalUrl: m.externalUrl ?? "",
        };

        if (cData) setClients(cData.clients ?? []);
        if (pData) setProjects(pData.projects ?? []);
        if (lData) setLeads(lData.leads ?? []);
        if (uData) setUsers(uData.users ?? []);
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Erro ao carregar o documento."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  function getCurrentSnapshot(overrides: Partial<FormSnapshot> = {}): FormSnapshot {
    return {
      title,
      meetingDate,
      meetingType,
      template,
      leadId,
      clientId,
      projectId,
      participants,
      content,
      decisions,
      nextActions,
      responsibles,
      dueDate,
      externalUrl,
      ...overrides,
    };
  }

  function updateField<K extends keyof FormSnapshot>(
    field: K,
    value: FormSnapshot[K],
    immediate = false
  ) {
    switch (field) {
      case "title":
        setTitle(value as string);
        break;
      case "meetingDate":
        setMeetingDate(value as string);
        break;
      case "meetingType":
        setMeetingType(value as MeetingType);
        break;
      case "template":
        setTemplate(value as MeetingTemplateId);
        break;
      case "leadId":
        setLeadId(value as string);
        break;
      case "clientId":
        setClientId(value as string);
        break;
      case "projectId":
        setProjectId(value as string);
        break;
      case "participants":
        setParticipants(value as string);
        break;
      case "content":
        setContent(value as string);
        break;
      case "decisions":
        setDecisions(value as string);
        break;
      case "nextActions":
        setNextActions(value as string);
        break;
      case "responsibles":
        setResponsibles(value as string);
        break;
      case "dueDate":
        setDueDate(value as string);
        break;
      case "externalUrl":
        setExternalUrl(value as string);
        break;
    }
    const next = getCurrentSnapshot({ [field]: value } as Partial<FormSnapshot>);
    scheduleAutoSave(next, immediate);
  }

  function handleProjectChange(newProjectId: string) {
    let nextClientId = clientId;
    if (newProjectId) {
      const found = projects.find((p) => p.id === newProjectId);
      if (found) nextClientId = found.clientId;
    }
    setProjectId(newProjectId);
    setClientId(nextClientId);
    scheduleAutoSave(
      getCurrentSnapshot({ projectId: newProjectId, clientId: nextClientId }),
      true
    );
  }

  function handleApplyTemplate(tplId: MeetingTemplateId) {
    setTemplateMenuOpen(false);
    const hasWrittenText = stripHtmlToPreview(content, 40).length > 0;
    if (
      hasWrittenText &&
      !confirm(
        "Este documento já possui conteúdo. Deseja substituir o corpo pelo template selecionado?"
      )
    ) {
      return;
    }
    const html = getMeetingTemplateHtml(tplId);
    setTemplate(tplId);
    setContent(html);
    scheduleAutoSave(
      getCurrentSnapshot({ template: tplId, content: html }),
      true
    );
  }

  async function handleDelete() {
    if (!confirm(`Excluir permanentemente a ata "${title || "esta reunião"}"?`)) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/meetings/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/reunioes");
      }
    } finally {
      setDeleting(false);
    }
  }

  const linkedClient = clients.find((c) => c.id === clientId);
  const linkedProject = projects.find((p) => p.id === projectId);
  const linkedLead = leads.find((l) => l.id === leadId);
  const typeMeta = MEETING_TYPE_MAP[meetingType];

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Abrindo documento da reunião...
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <FileText className="mx-auto h-10 w-10 text-slate-300" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">
          Ata de reunião não encontrada
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Este documento pode ter sido excluído ou o link está incorreto.
        </p>
        <Link
          href="/reunioes"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Reuniões
        </Link>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {loadError}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Top Action Bar (oculto na impressão) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/reunioes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Reuniões
          </Link>

          {/* Status de Auto-save */}
          <div className="flex items-center gap-1.5 text-xs">
            {saveState === "saving" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                Salvando...
              </span>
            ) : saveState === "pending" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                <Cloud className="h-3.5 w-3.5" />
                Editando...
              </span>
            ) : saveState === "error" ? (
              <button
                type="button"
                onClick={() =>
                  snapshotRef.current &&
                  scheduleAutoSave(snapshotRef.current, true)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-100"
              >
                <CloudOff className="h-3.5 w-3.5" />
                {saveError ?? "Erro ao salvar"} · Tentar novamente
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                Salvo automaticamente
                {lastSavedAt
                  ? ` · ${lastSavedAt.toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Trocar / Aplicar Template */}
          <div ref={templateMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setTemplateMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Template
            </button>
            {templateMenuOpen ? (
              <div className="absolute right-0 top-full z-30 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Aplicar estrutura padrão
                </p>
                {MEETING_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.id)}
                    className={`flex w-full flex-col rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50 ${
                      template === tpl.id ? "bg-indigo-50/60" : ""
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-900">
                      {tpl.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      {tpl.description}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setTaskModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Criar Tarefa
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            Exportar PDF
          </button>

          <button
            type="button"
            onClick={() =>
              snapshotRef.current && scheduleAutoSave(snapshotRef.current, true)
            }
            disabled={saveState === "saving"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            Salvar
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            title="Excluir reunião"
            aria-label="Excluir reunião"
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 shadow-xs hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {taskToast ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 print:hidden">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Tarefa criada e vinculada com sucesso!
          </span>
          <Link
            href={projectId ? `/projetos/${projectId}` : "/tarefas"}
            className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-900"
          >
            Ver tarefas
          </Link>
        </div>
      ) : null}

      {/* Cabeçalho oficial visível apenas na impressão / PDF */}
      <div className="hidden items-center justify-between border-b-2 border-slate-900 pb-4 print:flex">
        <div className="flex items-center gap-3">
          <img
            src="/valemind-logo.png"
            alt="ValeMind"
            className="h-11 w-auto object-contain"
          />
        </div>
        <div className="text-right text-xs text-slate-600">
          <p className="font-bold uppercase tracking-wider text-slate-900">
            Ata de Reunião
          </p>
          <p className="mt-0.5">
            {meetingDate ? formatDate(meetingDate) : ""} · {typeMeta.label}
          </p>
          {linkedClient ? <p>Cliente: {linkedClient.company}</p> : null}
          {linkedProject ? <p>Projeto: {linkedProject.name}</p> : null}
          {linkedLead && !linkedClient ? (
            <p>Lead: {linkedLead.company}</p>
          ) : null}
        </div>
      </div>

      {/* Layout Principal: Documento (8 cols) + Painel Resumo & Decisões (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Folha do Documento estilo Docs */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs print:col-span-12 print:overflow-visible print:rounded-none print:border-0 print:shadow-none lg:col-span-8">
          {/* Título + Metadados compactos */}
          <div className="border-b border-slate-100 px-6 pb-5 pt-6 sm:px-10 print:border-b print:border-slate-200 print:px-0 print:pb-3 print:pt-2">
            <div className="mb-2 flex flex-wrap items-center gap-2 print:hidden">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
              >
                {typeMeta.label}
              </span>
              {createdByName ? (
                <span className="text-xs text-slate-400">
                  Criado por {createdByName}
                </span>
              ) : null}
            </div>

            <input
              value={title}
              onChange={(e) => updateField("title", e.target.value)}
              placeholder="Título da reunião..."
              className="w-full border-none bg-transparent text-2xl font-bold tracking-tight text-slate-900 placeholder:text-slate-300 focus:outline-none sm:text-3xl print:hidden"
            />
            <h1 className="hidden text-2xl font-bold tracking-tight text-slate-900 print:block">
              {title || "Ata de Reunião"}
            </h1>
            {participants ? (
              <p className="mt-1 hidden text-xs text-slate-600 print:block">
                <strong>Participantes:</strong> {participants}
              </p>
            ) : null}

            {/* Barra de metadados e vínculos flexíveis */}
            <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 sm:grid-cols-2 xl:grid-cols-3 print:hidden">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Calendar className="h-3 w-3" />
                  Data
                </label>
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) =>
                    updateField("meetingDate", e.target.value, true)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Tipo de reunião
                </label>
                <select
                  value={meetingType}
                  onChange={(e) =>
                    updateField(
                      "meetingType",
                      e.target.value as MeetingType,
                      true
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  {MEETING_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Building2 className="h-3 w-3" />
                  Cliente (opcional)
                </label>
                <select
                  value={clientId}
                  onChange={(e) => updateField("clientId", e.target.value, true)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Sem cliente (vincular depois)</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <FolderKanban className="h-3 w-3" />
                  Projeto (opcional)
                </label>
                <select
                  value={projectId}
                  onChange={(e) => handleProjectChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Sem projeto</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Target className="h-3 w-3" />
                  Lead / Comercial (opcional)
                </label>
                <select
                  value={leadId}
                  onChange={(e) => updateField("leadId", e.target.value, true)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Sem lead vinculado</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.company}
                      {l.contactName ? ` (${l.contactName})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Users className="h-3 w-3" />
                  Participantes
                </label>
                <input
                  value={participants}
                  onChange={(e) => updateField("participants", e.target.value)}
                  placeholder="Ex.: Brian, Fabio, João"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 xl:col-span-3">
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Link2 className="h-3 w-3" />
                  Link externo (Google Meet, gravação, transcrição ou Drive)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    value={externalUrl}
                    onChange={(e) => updateField("externalUrl", e.target.value)}
                    placeholder="https://meet.google.com/... ou link da gravação"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  {isSafeExternalUrl(externalUrl) ? (
                    <a
                      href={externalUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                    >
                      Abrir
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {/* Editor Rico estilo Docs */}
          <MeetingEditor
            content={content}
            onChange={(html) => updateField("content", html)}
          />
        </section>

        {/* Painel Lateral: Resumo, Decisões-Chave & Próximas Ações */}
        <aside className="space-y-4 lg:col-span-4 print:col-span-12">
          {/* Card Decisões-chave */}
          <div
            className={`rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs print:rounded-xl print:bg-emerald-50/40 ${
              !decisions.trim() ? "print:hidden" : ""
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Decisões-chave
            </div>
            <p className="mt-1 text-[11px] text-emerald-800/80 print:hidden">
              Este resumo aparece destacado automaticamente no cadastro do
              cliente, no projeto e na lista de reuniões.
            </p>
            <textarea
              rows={5}
              value={decisions}
              onChange={(e) => updateField("decisions", e.target.value)}
              placeholder="Liste de forma objetiva o que foi aprovado, combinado ou alterado..."
              className="mt-2.5 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none print:hidden"
            />
            {decisions.trim() ? (
              <p className="mt-2 hidden whitespace-pre-wrap text-xs text-emerald-950 print:block">
                {decisions}
              </p>
            ) : null}
          </div>

          {/* Card Próximas Ações */}
          <div
            className={`rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs print:rounded-xl ${
              !nextActions.trim() && !responsibles.trim() && !dueDate
                ? "print:hidden"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
                <CheckSquare className="h-4 w-4 text-amber-600" />
                Próximas ações
              </span>
            </div>

            <textarea
              rows={4}
              value={nextActions}
              onChange={(e) => updateField("nextActions", e.target.value)}
              placeholder="O que precisa acontecer depois dessa reunião?"
              className="mt-2.5 w-full rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none print:hidden"
            />
            {nextActions.trim() ? (
              <p className="mt-2 hidden whitespace-pre-wrap text-xs text-amber-950 print:block">
                {nextActions}
              </p>
            ) : null}

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 print:hidden">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-amber-900">
                  Responsáveis
                </label>
                <input
                  value={responsibles}
                  onChange={(e) => updateField("responsibles", e.target.value)}
                  placeholder="Ex.: Brian / Fabio"
                  className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-amber-900">
                  Prazo
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => updateField("dueDate", e.target.value, true)}
                  className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            {responsibles.trim() || dueDate ? (
              <p className="mt-2 hidden text-xs font-medium text-amber-900 print:block">
                {responsibles.trim() ? `Responsáveis: ${responsibles.trim()}` : ""}
                {responsibles.trim() && dueDate ? " · " : ""}
                {dueDate ? `Prazo: ${formatDate(dueDate)}` : ""}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => setTaskModalOpen(true)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/70 print:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              Transformar em tarefa no Kanban
            </button>
          </div>

          {/* Card Vínculos Ativos */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print:hidden">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Onde esta ata aparece
            </p>
            {linkedClient || linkedProject || linkedLead ? (
              <div className="mt-3 space-y-2">
                {linkedClient ? (
                  <Link
                    href={`/clientes/${linkedClient.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate">{linkedClient.company}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">Cliente</span>
                  </Link>
                ) : null}

                {linkedProject ? (
                  <Link
                    href={`/projetos/${linkedProject.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:border-emerald-200 hover:bg-emerald-50/50 hover:text-emerald-700"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FolderKanban className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">{linkedProject.name}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">Projeto</span>
                  </Link>
                ) : null}

                {linkedLead ? (
                  <Link
                    href={`/comercial/leads?q=${encodeURIComponent(linkedLead.company)}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:border-amber-200 hover:bg-amber-50/50 hover:text-amber-800"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Target className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">{linkedLead.company}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">Lead</span>
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Esta ata está salva como documento avulso. Selecione um{" "}
                <strong>Cliente</strong>, <strong>Projeto</strong> ou{" "}
                <strong>Lead</strong> acima quando quiser anexá-la ao histórico.
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* Modal para criar tarefa direto da reunião */}
      <TaskFormModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSaved={() => {
          setTaskToast(true);
          setTimeout(() => setTaskToast(false), 5000);
        }}
        users={users}
        projects={projects}
        clients={clients}
        defaultProjectId={projectId || undefined}
        defaultClientId={clientId || undefined}
      />
    </div>
  );
}
