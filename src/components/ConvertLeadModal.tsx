"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Building2, FolderKanban } from "lucide-react";
import { Modal } from "@/components/Modal";
import { CLIENT_STATUSES, PROJECT_STATUSES } from "@/lib/constants";
import type { ClientStatus, ProjectStatus } from "@/db/schema";
import type {
  LeadRecord,
  SimplePortfolioCategory,
  SimpleUser,
} from "@/components/LeadFormModal";
import type { SimpleClient } from "@/components/ProjectFormModal";
import { fetchJsonCached, invalidateApiCache } from "@/lib/client-cache";

interface ConvertLeadModalProps {
  open: boolean;
  onClose: () => void;
  onConverted: () => void;
  lead: LeadRecord | null;
  users: SimpleUser[];
}

export function ConvertLeadModal({
  open,
  onClose,
  onConverted,
  lead,
  users,
}: ConvertLeadModalProps) {
  const router = useRouter();
  const [clients, setClients] = useState<SimpleClient[]>([]);
  const [portfolio, setPortfolio] = useState<SimplePortfolioCategory[]>([]);

  const [useExistingClient, setUseExistingClient] = useState(false);
  const [existingClientId, setExistingClientId] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientStatus, setClientStatus] = useState<ClientStatus>("onboarding");
  const [ownerId, setOwnerId] = useState("");
  const [portfolioCategoryId, setPortfolioCategoryId] = useState("");
  const [createProject, setCreateProject] = useState(true);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>("planejamento");
  const [soldValue, setSoldValue] = useState("");
  const [monthlyFee, setMonthlyFee] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [nextDelivery, setNextDelivery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !lead) return;
    void Promise.all([
      fetchJsonCached<{ clients: SimpleClient[] }>("/api/clients", {
        maxAgeMs: 45_000,
      }).catch(() => null),
      fetchJsonCached<{ portfolio: SimplePortfolioCategory[] }>(
        "/api/strategic/portfolio",
        { maxAgeMs: 60_000 }
      ).catch(() => null),
    ]).then(([cData, pData]) => {
      const clientList = cData?.clients ?? [];
      setClients(clientList);
      if (pData) setPortfolio(pData.portfolio ?? []);

      // Detecta automaticamente se o lead já pertence a um cliente cadastrado
      const matched =
        lead.existingClientId ||
        clientList.find((c) =>
          lead.company.toLowerCase().includes(c.company.toLowerCase())
        )?.id ||
        "";

      if (matched) {
        setUseExistingClient(true);
        setExistingClientId(matched);
      } else {
        setUseExistingClient(false);
        setExistingClientId("");
      }
    });
  }, [open, lead]);

  useEffect(() => {
    if (!open || !lead) return;
    setError(null);
    setClientName(lead.contactName);
    setClientCompany(lead.company);
    setClientStatus("onboarding");
    setOwnerId(lead.ownerId ?? users[0]?.id ?? "");
    setPortfolioCategoryId(lead.portfolioCategoryId ?? "");
    setCreateProject(true);
    setProjectName(lead.company);
    setProjectDescription(lead.notes ?? "");
    setProjectStatus("planejamento");
    setSoldValue(lead.potentialSetupValue ?? lead.potentialValue ?? "");
    setMonthlyFee(lead.potentialMonthlyFee ?? "");
    setStartDate(new Date().toISOString().slice(0, 10));
    setDueDate("");
    setNextDelivery("");
  }, [open, lead, users]);

  if (!lead) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (useExistingClient && !existingClientId) {
      setError("Selecione o cliente já cadastrado para vincular o projeto.");
      return;
    }
    setSaving(true);

    try {
      const res = await fetch(`/api/leads/${lead!.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          existingClientId: useExistingClient ? existingClientId : null,
          clientName: useExistingClient ? null : clientName,
          clientCompany: useExistingClient ? null : clientCompany,
          clientStatus,
          ownerId: ownerId || null,
          portfolioCategoryId: portfolioCategoryId || null,
          createProject,
          projectName: createProject ? projectName : null,
          projectDescription: createProject ? projectDescription : null,
          projectStatus,
          soldValue: createProject ? soldValue || null : null,
          monthlyFee: createProject ? monthlyFee || null : null,
          startDate: createProject ? startDate || null : null,
          dueDate: createProject ? dueDate || null : null,
          nextDelivery: createProject ? nextDelivery || null : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao converter lead");
        return;
      }

      invalidateApiCache("/api/leads");
      invalidateApiCache("/api/clients");
      invalidateApiCache("/api/projects");
      invalidateApiCache("/api/dashboard");
      invalidateApiCache("/api/strategic");
      onConverted();
      onClose();

      if (data.project?.id) {
        router.push(`/projetos/${data.project.id}`);
      } else if (data.client?.id) {
        router.push(`/clientes/${data.client.id}`);
      }
    } catch {
      setError("Erro de conexão ao converter lead.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Converter Oportunidade em Cliente / Projeto"
      description={`Aproveite os dados de "${lead.company}" ou vincule diretamente a um cliente já existente sem duplicar cadastros.`}
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              <span>Destino do Cliente</span>
            </div>
            {clients.length > 0 ? (
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setUseExistingClient(false)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    !useExistingClient
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Criar novo cliente
                </button>
                <button
                  type="button"
                  onClick={() => setUseExistingClient(true)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    useExistingClient
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Vincular a cliente existente
                </button>
              </div>
            ) : null}
          </div>

          {useExistingClient ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Selecione o cliente já cadastrado *
              </label>
              <select
                required
                value={existingClientId}
                onChange={(e) => setExistingClientId(e.target.value)}
                className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
              >
                <option value="">Selecionar cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-emerald-700">
                O novo projeto será vinculado diretamente a este cadastro, sem
                criar cliente duplicado.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Empresa *
                </label>
                <input
                  required={!useExistingClient}
                  value={clientCompany}
                  onChange={(e) => setClientCompany(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Contato principal *
                </label>
                <input
                  required={!useExistingClient}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Responsável interno
                </label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Selecionar responsável</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Status do cliente
                </label>
                <select
                  value={clientStatus}
                  onChange={(e) =>
                    setClientStatus(e.target.value as ClientStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {CLIENT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FolderKanban className="h-4 w-4 text-emerald-600" />
              <span>Projeto Inicial</span>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={createProject}
                onChange={(e) => setCreateProject(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Criar projeto agora
            </label>
          </div>

          {createProject ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome do projeto *
                </label>
                <input
                  required={createProject}
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Ex.: Chatbot Real Mercado"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Linha de Portfólio
                </label>
                <select
                  value={portfolioCategoryId}
                  onChange={(e) => setPortfolioCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Selecionar linha ValeMind</option>
                  {portfolio.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Status inicial
                </label>
                <select
                  value={projectStatus}
                  onChange={(e) =>
                    setProjectStatus(e.target.value as ProjectStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Valor de implantação (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={soldValue}
                  onChange={(e) => setSoldValue(e.target.value)}
                  placeholder="3500.00"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Mensalidade / Recorrência (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  placeholder="550.00"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Data de início
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Prazo previsto
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Próxima entrega
                </label>
                <input
                  value={nextDelivery}
                  onChange={(e) => setNextDelivery(e.target.value)}
                  placeholder="Ex.: Kickoff e arquitetura"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Descrição do projeto
                </label>
                <textarea
                  rows={2}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="Resumo do escopo contratado..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>
              {saving
                ? "Convertendo..."
                : useExistingClient
                  ? "Vincular Projeto ao Cliente"
                  : createProject
                    ? "Converter em Cliente + Projeto"
                    : "Converter em Cliente"}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
