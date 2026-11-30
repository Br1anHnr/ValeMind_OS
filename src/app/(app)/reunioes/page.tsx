"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  FilePlus2,
  FileText,
  FolderKanban,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import { MEETING_TYPES, MEETING_TYPE_MAP } from "@/lib/constants";
import {
  MEETING_TEMPLATES,
  MEETING_TEMPLATE_MAP,
  type MeetingTemplateId,
} from "@/lib/meeting-templates";
import type { MeetingType } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { stripHtmlToPreview } from "@/lib/sanitize-html";
import { fetchJsonCached, getCachedJson, invalidateApiCache } from "@/lib/client-cache";
import { Modal } from "@/components/Modal";
import type { SimpleClient } from "@/components/ProjectFormModal";
import type { SimpleProject } from "@/components/TaskFormModal";

interface SimpleLead {
  id: string;
  company: string;
  contactName?: string | null;
}

interface MeetingItem {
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
  notes: string | null;
  createdByName: string | null;
}

const TEMPLATE_VISUALS: Record<
  MeetingTemplateId,
  {
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    iconBg: string;
  }
> = {
  comercial: {
    icon: Target,
    accent: "hover:border-amber-300 hover:bg-amber-50/40",
    iconBg: "bg-amber-100 text-amber-700",
  },
  cliente_alinhamento: {
    icon: Briefcase,
    accent: "hover:border-indigo-300 hover:bg-indigo-50/40",
    iconBg: "bg-indigo-100 text-indigo-700",
  },
  semanal_interna: {
    icon: Users,
    accent: "hover:border-emerald-300 hover:bg-emerald-50/40",
    iconBg: "bg-emerald-100 text-emerald-700",
  },
  em_branco: {
    icon: FilePlus2,
    accent: "hover:border-slate-400 hover:bg-slate-50",
    iconBg: "bg-slate-100 text-slate-700",
  },
};

export default function ReunioesPage() {
  const router = useRouter();
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [clients, setClients] = useState<SimpleClient[]>([]);
  const [projects, setProjects] = useState<SimpleProject[]>([]);
  const [leads, setLeads] = useState<SimpleLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [clientFilter, setClientFilter] = useState("all");

  const [creatingTemplate, setCreatingTemplate] =
    useState<MeetingTemplateId | null>(null);

  // Modal rápido de criação personalizada (opcional, 1 passo -> abre o Docs)
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTemplate, setNewTemplate] =
    useState<MeetingTemplateId>("cliente_alinhamento");
  const [newType, setNewType] = useState<MeetingType>("cliente");
  const [newClientId, setNewClientId] = useState("");
  const [newProjectId, setNewProjectId] = useState("");
  const [newLeadId, setNewLeadId] = useState("");
  const [newParticipants, setNewParticipants] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setSearch(q);

    const forClient = params.get("newForClient");
    const forProject = params.get("newForProject");
    if (forClient || forProject) {
      setNewTitle("");
      setNewDate(new Date().toISOString().slice(0, 10));
      setNewTemplate("cliente_alinhamento");
      setNewType("cliente");
      setNewClientId(forClient ?? "");
      setNewProjectId(forProject ?? "");
      setNewLeadId("");
      setNewParticipants("");
      setFormError(null);
      setModalOpen(true);
    }
  }, []);

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (typeFilter !== "all") qs.set("meetingType", typeFilter);
    if (clientFilter !== "all") qs.set("clientId", clientFilter);
    const url = `/api/meetings?${qs.toString()}`;

    const cached = getCachedJson<{ meetings: MeetingItem[] }>(url);
    if (cached) {
      setMeetings(cached.meetings ?? []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [mData, cData, pData, lData] = await Promise.all([
        fetchJsonCached<{ meetings: MeetingItem[] }>(url, {
          force: Boolean(cached),
        }),
        fetchJsonCached<{ clients: SimpleClient[] }>("/api/clients", {
          maxAgeMs: 45_000,
        }).catch(() => null),
        fetchJsonCached<{ projects: SimpleProject[] }>("/api/projects", {
          maxAgeMs: 45_000,
        }).catch(() => null),
        fetchJsonCached<{ leads: SimpleLead[] }>("/api/leads", {
          maxAgeMs: 45_000,
        }).catch(() => null),
      ]);

      setMeetings(mData.meetings ?? []);
      if (cData) setClients(cData.clients ?? []);
      if (pData) setProjects(pData.projects ?? []);
      if (lData) setLeads(lData.leads ?? []);
    } catch (err) {
      if (!cached) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar reuniões."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, clientFilter]);

  useEffect(() => {
    if (!search.trim()) {
      void loadData();
      return;
    }
    const timer = setTimeout(loadData, 150);
    return () => clearTimeout(timer);
  }, [loadData, search]);

  async function handleQuickCreateFromTemplate(tplId: MeetingTemplateId) {
    if (creatingTemplate) return;
    setCreatingTemplate(tplId);
    setError(null);
    try {
      const tpl = MEETING_TEMPLATE_MAP[tplId];
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayBr = new Date().toLocaleDateString("pt-BR");
      const title = tpl.defaultTitle.endsWith("— ")
        ? `${tpl.defaultTitle}${todayBr}`
        : `${tpl.defaultTitle} (${todayBr})`;

      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          meetingDate: todayIso,
          meetingType: tpl.defaultType,
          template: tpl.id,
          clientId: clientFilter !== "all" ? clientFilter : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.meeting?.id) {
        throw new Error(json.error ?? "Erro ao criar documento da reunião.");
      }
      router.push(`/reunioes/${json.meeting.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao criar documento da reunião."
      );
      setCreatingTemplate(null);
    }
  }

  function openNewModal() {
    setFormError(null);
    setNewTitle("");
    setNewDate(new Date().toISOString().slice(0, 10));
    setNewTemplate("cliente_alinhamento");
    setNewType("cliente");
    setNewClientId(clientFilter !== "all" ? clientFilter : "");
    setNewProjectId("");
    setNewLeadId("");
    setNewParticipants("");
    setModalOpen(true);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const tpl = MEETING_TEMPLATE_MAP[newTemplate];
      const fallbackTitle = `${tpl.shortLabel} — ${new Date().toLocaleDateString("pt-BR")}`;

      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim() || fallbackTitle,
          meetingDate: newDate || new Date().toISOString().slice(0, 10),
          meetingType: newType,
          template: newTemplate,
          clientId: newClientId || null,
          projectId: newProjectId || null,
          leadId: newLeadId || null,
          participants: newParticipants,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.meeting?.id) {
        setFormError(json.error ?? "Erro ao criar ata de reunião.");
        return;
      }
      setModalOpen(false);
      router.push(`/reunioes/${json.meeting.id}`);
    } catch {
      setFormError("Erro de conexão ao criar ata.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: MeetingItem) {
    if (!confirm(`Excluir a ata "${item.title}"?`)) return;
    const res = await fetch(`/api/meetings/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      invalidateApiCache("/api/meetings");
      loadData();
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reuniões e Atas
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Escreva atas completas estilo Docs com templates prontos e vincule a
            leads, clientes ou projetos quando quiser.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Nova Ata
        </button>
      </div>

      {/* Quick-Start Templates (1 clique -> abre Docs) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Começar documento em 1 clique
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Cria a ata e abre o editor automaticamente
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MEETING_TEMPLATES.map((tpl) => {
            const visual = TEMPLATE_VISUALS[tpl.id];
            const Icon = visual.icon;
            const isCreating = creatingTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={creatingTemplate !== null}
                onClick={() => handleQuickCreateFromTemplate(tpl.id)}
                className={`group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition disabled:opacity-60 ${visual.accent}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${visual.iconBg}`}
                    >
                      {isCreating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-600" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    {tpl.shortLabel}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {tpl.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filtros da Biblioteca */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar no título, conteúdo da ata, decisões, cliente ou lead..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Todos os tipos</option>
            {MEETING_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Todos os clientes</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista de Atas */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Carregando atas de reunião...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error}
        </div>
      ) : meetings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <MessageSquareText className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            Nenhuma ata registrada ainda
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Escolha um dos templates acima para abrir sua primeira ata estilo
            Docs com salvamento automático.
          </p>
          <button
            type="button"
            onClick={() => handleQuickCreateFromTemplate("cliente_alinhamento")}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Criar primeira ata agora
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {meetings.map((m) => {
            const typeMeta = MEETING_TYPE_MAP[m.meetingType];
            const preview = stripHtmlToPreview(
              m.content || m.topicsDiscussed || m.notes || "",
              240
            );
            const hasLink = Boolean(m.clientId || m.projectId || m.leadId);
            const tplLabel =
              m.template && m.template !== "em_branco"
                ? MEETING_TEMPLATE_MAP[m.template as MeetingTemplateId]
                    ?.shortLabel
                : null;

            return (
              <article
                key={m.id}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200 hover:shadow-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/reunioes/${m.id}`}
                        className="inline-flex items-center gap-2 text-base font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
                        <span>{m.title}</span>
                      </Link>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {tplLabel ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {tplLabel}
                        </span>
                      ) : null}
                      {!hasLink ? (
                        <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] text-slate-500">
                          Sem vínculo
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(m.meetingDate)}
                      </span>
                      {m.clientId && m.clientCompany ? (
                        <Link
                          href={`/clientes/${m.clientId}`}
                          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          {m.clientCompany}
                        </Link>
                      ) : null}
                      {m.projectId && m.projectName ? (
                        <Link
                          href={`/projetos/${m.projectId}`}
                          className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                        >
                          <FolderKanban className="h-3.5 w-3.5" />
                          {m.projectName}
                        </Link>
                      ) : null}
                      {m.leadId && m.leadCompany ? (
                        <Link
                          href={`/comercial/leads?q=${encodeURIComponent(m.leadCompany)}`}
                          className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline"
                        >
                          <Target className="h-3.5 w-3.5" />
                          {m.leadCompany}
                        </Link>
                      ) : null}
                      {m.participants ? (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {m.participants}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/reunioes/${m.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      Abrir ata
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      title="Excluir ata"
                      aria-label="Excluir ata"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {preview ? (
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {preview}
                  </p>
                ) : null}

                {m.decisions || m.nextActions ? (
                  <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {m.decisions ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                        <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Decisões-chave
                        </p>
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-emerald-950">
                          {m.decisions}
                        </p>
                      </div>
                    ) : null}
                    {m.nextActions ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                          Próximas ações
                        </p>
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-amber-950">
                          {m.nextActions}
                        </p>
                        {m.responsibles || m.dueDate ? (
                          <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                            {m.responsibles ? `Resp.: ${m.responsibles}` : ""}
                            {m.responsibles && m.dueDate ? " · " : ""}
                            {m.dueDate ? `Prazo: ${formatDate(m.dueDate)}` : ""}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal leve para configurar título/template/vínculos antes de abrir o Docs */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova Ata de Reunião"
        description="Escolha um template inicial. Você poderá escrever livremente e vincular ou alterar cliente/projeto depois."
        size="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Template do documento
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MEETING_TEMPLATES.map((tpl) => {
                const selected = newTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setNewTemplate(tpl.id);
                      setNewType(tpl.defaultType);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/20"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      {tpl.shortLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {tpl.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Título da reunião (opcional — você pode mudar no documento)
              </label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex.: Diagnóstico Comercial — Clínica Alfa"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Data
              </label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tipo
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as MeetingType)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {MEETING_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Projeto vinculado (opcional)
              </label>
              <select
                value={newProjectId}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewProjectId(val);
                  const found = projects.find((p) => p.id === val);
                  if (found) setNewClientId(found.clientId);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Cliente vinculado (opcional)
              </label>
              <select
                value={newClientId}
                onChange={(e) => setNewClientId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Lead vinculado (opcional)
              </label>
              <select
                value={newLeadId}
                onChange={(e) => setNewLeadId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Sem lead</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.company}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Participantes (opcional)
              </label>
              <input
                value={newParticipants}
                onChange={(e) => setNewParticipants(e.target.value)}
                placeholder="Ex.: Brian, Fabio, cliente"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {formError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
              {formError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? "Criando..." : "Criar e abrir documento"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
