"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import {
  LEAD_SOURCES,
  LEAD_STAGES,
  PRIORITY_REGIONS_DEFAULT,
  PRIORITY_SEGMENTS_DEFAULT,
} from "@/lib/constants";
import type { LeadStage } from "@/db/schema";
import { toDateInputValue } from "@/lib/format";
import { fetchJsonCached } from "@/lib/client-cache";
import type { SimpleClient } from "@/components/ProjectFormModal";

export interface SimpleUser {
  id: string;
  name: string;
  email: string;
}

export interface SimplePortfolioCategory {
  id: string;
  name: string;
  priority2027?: boolean;
}

export interface LeadRecord {
  id: string;
  company: string;
  contactName: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  instagram: string | null;
  source: string | null;
  segment?: string | null;
  region?: string | null;
  ownerId: string | null;
  ownerName: string | null;
  portfolioCategoryId?: string | null;
  portfolioCategoryName?: string | null;
  existingClientId?: string | null;
  existingClientCompany?: string | null;
  stage: LeadStage;
  lastContactAt: string | null;
  nextAction: string | null;
  nextFollowUpAt: string | null;
  potentialValue: string | null;
  potentialSetupValue?: string | null;
  potentialMonthlyFee?: string | null;
  probability?: number | null;
  expectedCloseDate?: string | null;
  expectedRecurringStartDate?: string | null;
  notes: string | null;
  convertedClientId: string | null;
  convertedClientCompany: string | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  users: SimpleUser[];
  initialLead?: LeadRecord | null;
  defaultStage?: LeadStage;
}

export function LeadFormModal({
  open,
  onClose,
  onSaved,
  users,
  initialLead,
  defaultStage = "identificado",
}: LeadFormModalProps) {
  const isEditing = Boolean(initialLead);
  const [company, setCompany] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [source, setSource] = useState("");
  const [segment, setSegment] = useState("");
  const [region, setRegion] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [portfolioCategoryId, setPortfolioCategoryId] = useState("");
  const [existingClientId, setExistingClientId] = useState("");
  const [stage, setStage] = useState<LeadStage>(defaultStage);
  const [lastContactAt, setLastContactAt] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextFollowUpAt, setNextFollowUpAt] = useState("");
  const [potentialValue, setPotentialValue] = useState("");
  const [potentialSetupValue, setPotentialSetupValue] = useState("");
  const [potentialMonthlyFee, setPotentialMonthlyFee] = useState("");
  const [probability, setProbability] = useState("");
  const [expectedCloseDate, setExpectedCloseDate] = useState("");
  const [expectedRecurringStartDate, setExpectedRecurringStartDate] =
    useState("");
  const [notes, setNotes] = useState("");

  const [clients, setClients] = useState<SimpleClient[]>([]);
  const [portfolio, setPortfolio] = useState<SimplePortfolioCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void Promise.all([
      fetchJsonCached<{ clients: SimpleClient[] }>("/api/clients", {
        maxAgeMs: 45_000,
      }).catch(() => null),
      fetchJsonCached<{ portfolio: SimplePortfolioCategory[] }>(
        "/api/strategic/portfolio",
        { maxAgeMs: 60_000 }
      ).catch(() => null),
    ]).then(([cData, pData]) => {
      if (cData) setClients(cData.clients ?? []);
      if (pData) setPortfolio(pData.portfolio ?? []);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialLead) {
      setCompany(initialLead.company);
      setContactName(initialLead.contactName);
      setPhone(initialLead.phone ?? "");
      setEmail(initialLead.email ?? "");
      setWebsite(initialLead.website ?? "");
      setInstagram(initialLead.instagram ?? "");
      setSource(initialLead.source ?? "");
      setSegment(initialLead.segment ?? "");
      setRegion(initialLead.region ?? "");
      setOwnerId(initialLead.ownerId ?? "");
      setPortfolioCategoryId(initialLead.portfolioCategoryId ?? "");
      setExistingClientId(initialLead.existingClientId ?? "");
      setStage(initialLead.stage);
      setLastContactAt(toDateInputValue(initialLead.lastContactAt));
      setNextAction(initialLead.nextAction ?? "");
      setNextFollowUpAt(toDateInputValue(initialLead.nextFollowUpAt));
      setPotentialValue(initialLead.potentialValue ?? "");
      setPotentialSetupValue(initialLead.potentialSetupValue ?? "");
      setPotentialMonthlyFee(initialLead.potentialMonthlyFee ?? "");
      setProbability(
        initialLead.probability !== null && initialLead.probability !== undefined
          ? String(initialLead.probability)
          : ""
      );
      setExpectedCloseDate(initialLead.expectedCloseDate?.slice(0, 10) ?? "");
      setExpectedRecurringStartDate(
        initialLead.expectedRecurringStartDate?.slice(0, 10) ?? ""
      );
      setNotes(initialLead.notes ?? "");
    } else {
      setCompany("");
      setContactName("");
      setPhone("");
      setEmail("");
      setWebsite("");
      setInstagram("");
      setSource("");
      setSegment("");
      setRegion("");
      setOwnerId(users[0]?.id ?? "");
      setPortfolioCategoryId("");
      setExistingClientId("");
      setStage(defaultStage);
      setLastContactAt("");
      setNextAction("");
      setNextFollowUpAt("");
      setPotentialValue("");
      setPotentialSetupValue("");
      setPotentialMonthlyFee("");
      setProbability("30");
      setExpectedCloseDate("");
      setExpectedRecurringStartDate("");
      setNotes("");
    }
  }, [open, initialLead, defaultStage, users]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const url = isEditing ? `/api/leads/${initialLead!.id}` : "/api/leads";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company,
          contactName,
          phone,
          email,
          website,
          instagram,
          source,
          segment,
          region,
          ownerId: ownerId || null,
          portfolioCategoryId: portfolioCategoryId || null,
          existingClientId: existingClientId || null,
          stage,
          lastContactAt: lastContactAt || null,
          nextAction,
          nextFollowUpAt: nextFollowUpAt || null,
          potentialValue: potentialValue || null,
          potentialSetupValue: potentialSetupValue || null,
          potentialMonthlyFee: potentialMonthlyFee || null,
          probability: probability !== "" ? Number(probability) : null,
          expectedCloseDate: expectedCloseDate || null,
          expectedRecurringStartDate: expectedRecurringStartDate || null,
          notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao salvar lead");
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError("Erro de conexão ao salvar lead.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Editar Lead / Oportunidade" : "Novo Lead / Oportunidade"}
      description="Registre contato, implantação × mensalidade, probabilidade e previsão comercial."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Empresa / Oportunidade *
            </label>
            <input
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Ex.: Real Mercado Chat-Bot"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome do contato *
            </label>
            <input
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Ex.: João Silva"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cliente já cadastrado (opcional — evita duplicação)
            </label>
            <select
              value={existingClientId}
              onChange={(e) => setExistingClientId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">Novo cliente (ainda não cadastrado)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company}
                </option>
              ))}
            </select>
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
                  {p.priority2027 ? " (Prioridade 2027)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Segmento
            </label>
            <input
              list="valemind-segments-list"
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              placeholder="Ex.: Supermercados, Farmácias..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <datalist id="valemind-segments-list">
              {PRIORITY_SEGMENTS_DEFAULT.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cidade / Região
            </label>
            <input
              list="valemind-regions-list"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Ex.: Guaratinguetá, Lorena, Taubaté..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <datalist id="valemind-regions-list">
              {PRIORITY_REGIONS_DEFAULT.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Telefone / WhatsApp
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(12) 99999-9999"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              E-mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contato@empresa.com.br"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Origem do lead
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">Selecionar origem</option>
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Responsável
            </label>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">Sem responsável</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Etapa do funil
            </label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as LeadStage)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {LEAD_STAGES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Probabilidade de fechamento (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={probability}
              onChange={(e) => setProbability(e.target.value)}
              placeholder="Ex.: 60"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Bloco Financeiro da Oportunidade */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-indigo-800">
            Previsão Comercial & Valores Potenciais
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Implantação / Setup (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={potentialSetupValue}
                onChange={(e) => setPotentialSetupValue(e.target.value)}
                placeholder="3500.00"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mensalidade potencial (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={potentialMonthlyFee}
                onChange={(e) => setPotentialMonthlyFee(e.target.value)}
                placeholder="550.00"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Potencial total cadastrado (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={potentialValue}
                onChange={(e) => setPotentialValue(e.target.value)}
                placeholder="10100.00"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Previsão de fechamento
              </label>
              <input
                type="date"
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Início previsto da mensalidade
              </label>
              <input
                type="date"
                value={expectedRecurringStartDate}
                onChange={(e) => setExpectedRecurringStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Próximo follow-up
              </label>
              <input
                type="date"
                value={nextFollowUpAt}
                onChange={(e) => setNextFollowUpAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Site
            </label>
            <input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://empresa.com.br"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Instagram
            </label>
            <input
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@empresa"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Último contato
            </label>
            <input
              type="date"
              value={lastContactAt}
              onChange={(e) => setLastContactAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Próxima ação
            </label>
            <input
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Ex.: Enviar proposta comercial revisada"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Observações
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contexto comercial, dores identificadas, escopo discutido..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
          >
            {saving
              ? "Salvando..."
              : isEditing
                ? "Salvar alterações"
                : "Criar Lead"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
