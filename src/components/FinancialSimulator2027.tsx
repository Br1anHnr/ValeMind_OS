"use client";

import { useMemo, useState } from "react";
import {
  Calculator,
  Check,
  Info,
  RotateCcw,
  Save,
  TrendingUp,
} from "lucide-react";
import type {
  SimulatorDefaults,
  SimulatorLeadAssumption,
} from "@/db/schema";
import { formatCurrency } from "@/lib/format";
import { invalidateApiCache } from "@/lib/client-cache";

export interface SimulatorOpenLead {
  id: string;
  company: string;
  contactName: string;
  stage: string;
  potentialValue: string | null;
  potentialSetupValue: string | null;
  potentialMonthlyFee: string | null;
  probability: number | null;
  expectedCloseDate: string | null;
  expectedRecurringStartDate: string | null;
}

interface FinancialSimulator2027Props {
  currentActiveMrr: number;
  openLeads: SimulatorOpenLead[];
  initialDefaults: SimulatorDefaults;
}

const MONTHS_2027 = [
  { ym: "2027-01", label: "Jan" },
  { ym: "2027-02", label: "Fev" },
  { ym: "2027-03", label: "Mar" },
  { ym: "2027-04", label: "Abr" },
  { ym: "2027-05", label: "Mai" },
  { ym: "2027-06", label: "Jun" },
  { ym: "2027-07", label: "Jul" },
  { ym: "2027-08", label: "Ago" },
  { ym: "2027-09", label: "Set" },
  { ym: "2027-10", label: "Out" },
  { ym: "2027-11", label: "Nov" },
  { ym: "2027-12", label: "Dez" },
];

function buildInitialLeadAssumptions(
  openLeads: SimulatorOpenLead[],
  savedMap: Record<string, SimulatorLeadAssumption> | undefined
): Record<string, SimulatorLeadAssumption> {
  const result: Record<string, SimulatorLeadAssumption> = {};
  for (const l of openLeads) {
    if (savedMap?.[l.id]) {
      result[l.id] = { ...savedMap[l.id] };
      continue;
    }
    const isChatbot =
      l.company.toLowerCase().includes("real mercado") &&
      l.company.toLowerCase().includes("chat");
    const defaultSetup =
      Number(l.potentialSetupValue ?? 0) ||
      (isChatbot ? 3500 : Number(l.potentialValue ?? 0));
    const defaultMonthly =
      Number(l.potentialMonthlyFee ?? 0) || (isChatbot ? 550 : 0);
    const closeMonth = l.expectedCloseDate?.startsWith("2027-")
      ? l.expectedCloseDate.slice(0, 7)
      : "2027-01";
    const recurringStartMonth = l.expectedRecurringStartDate?.startsWith("2027-")
      ? l.expectedRecurringStartDate.slice(0, 7)
      : isChatbot
        ? "2027-03"
        : closeMonth;

    result[l.id] = {
      included: true,
      setupValue: defaultSetup,
      monthlyFee: defaultMonthly,
      closeMonth,
      recurringStartMonth,
    };
  }
  return result;
}

export function FinancialSimulator2027({
  currentActiveMrr,
  openLeads,
  initialDefaults,
}: FinancialSimulator2027Props) {
  const [extraNewClients, setExtraNewClients] = useState(
    initialDefaults.extraNewClients ?? 5
  );
  const [avgSetupTicket, setAvgSetupTicket] = useState(
    initialDefaults.avgSetupTicket ?? 3000
  );
  const [avgMonthlyFee, setAvgMonthlyFee] = useState(
    initialDefaults.avgMonthlyFee ?? 350
  );
  const [monthlyFixedCosts, setMonthlyFixedCosts] = useState(
    initialDefaults.monthlyFixedCosts ?? 500
  );
  const [taxRatePct, setTaxRatePct] = useState(
    initialDefaults.taxRatePct ?? 6
  );
  const [newClientStartMonth, setNewClientStartMonth] = useState(
    initialDefaults.newClientStartMonth || "2027-03"
  );
  const [leadAssumptions, setLeadAssumptions] = useState<
    Record<string, SimulatorLeadAssumption>
  >(() =>
    buildInitialLeadAssumptions(openLeads, initialDefaults.selectedLeadAssumptions)
  );
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  function updateLead(
    id: string,
    patch: Partial<SimulatorLeadAssumption>
  ) {
    setLeadAssumptions((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }

  function resetToDefault() {
    setExtraNewClients(5);
    setAvgSetupTicket(3000);
    setAvgMonthlyFee(350);
    setMonthlyFixedCosts(500);
    setTaxRatePct(6);
    setNewClientStartMonth("2027-03");
    setLeadAssumptions(buildInitialLeadAssumptions(openLeads, {}));
  }

  async function saveAssumptions() {
    setSaving(true);
    try {
      const res = await fetch("/api/strategic", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: 2027,
          simulatorDefaults: {
            extraNewClients,
            avgSetupTicket,
            avgMonthlyFee,
            monthlyFixedCosts,
            taxRatePct,
            reserveTargetMonths: initialDefaults.reserveTargetMonths ?? 6,
            newClientStartMonth,
            selectedLeadAssumptions: leadAssumptions,
          },
        }),
      });
      if (res.ok) {
        invalidateApiCache("/api/financial");
        invalidateApiCache("/api/strategic");
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  }

  // Simulação mês a mês de 2027 (ZERO escrita em lançamentos reais)
  const simulation = useMemo(() => {
    const startIdx = Math.max(
      0,
      MONTHS_2027.findIndex((m) => m.ym === newClientStartMonth)
    );
    const availableMonths = 12 - startIdx;
    // Distribui os novos clientes uniformemente a partir de newClientStartMonth até Dez/2027
    const newClientsPerMonth: number[] = Array(12).fill(0);
    if (extraNewClients > 0 && availableMonths > 0) {
      for (let c = 0; c < extraNewClients; c++) {
        const offset = Math.min(
          availableMonths - 1,
          Math.floor((c * availableMonths) / extraNewClients)
        );
        newClientsPerMonth[startIdx + offset] += 1;
      }
    }

    let cumulativeExtraClients = 0;
    let totalSetupRevenue = 0;
    let totalRecurringRevenue = 0;

    const monthlyRows = MONTHS_2027.map((m, idx) => {
      // 1. Base recorrente já contratada (ex.: Real Mercado R$550 + Tobacco Hemp R$400 = R$950)
      let monthRecurring = currentActiveMrr;
      let monthSetup = 0;

      // 2. Oportunidades selecionadas do pipeline
      for (const lead of openLeads) {
        const a = leadAssumptions[lead.id];
        if (!a || !a.included) continue;
        if (a.closeMonth === m.ym) {
          monthSetup += a.setupValue;
        }
        if (a.monthlyFee > 0 && a.recurringStartMonth <= m.ym) {
          monthRecurring += a.monthlyFee;
        }
      }

      // 3. Novos clientes além do pipeline
      const closedThisMonth = newClientsPerMonth[idx];
      if (closedThisMonth > 0) {
        monthSetup += closedThisMonth * avgSetupTicket;
        cumulativeExtraClients += closedThisMonth;
      }
      monthRecurring += cumulativeExtraClients * avgMonthlyFee;

      const grossRevenue = monthSetup + monthRecurring;
      const taxProvision = grossRevenue * (taxRatePct / 100);
      const netBalance = grossRevenue - monthlyFixedCosts - taxProvision;

      totalSetupRevenue += monthSetup;
      totalRecurringRevenue += monthRecurring;

      return {
        ...m,
        setup: monthSetup,
        recurring: monthRecurring,
        grossRevenue,
        fixedCosts: monthlyFixedCosts,
        taxProvision,
        netBalance,
      };
    });

    const totalAnnualRevenue = totalSetupRevenue + totalRecurringRevenue;
    const totalAnnualCosts = monthlyFixedCosts * 12;
    const totalTaxProvision = totalAnnualRevenue * (taxRatePct / 100);
    const totalNetEstimated =
      totalAnnualRevenue - totalAnnualCosts - totalTaxProvision;
    const decMrr = monthlyRows[11]?.recurring ?? currentActiveMrr;
    const maxMonthGross = Math.max(
      1000,
      ...monthlyRows.map((r) => r.grossRevenue)
    );

    return {
      monthlyRows,
      totalSetupRevenue,
      totalRecurringRevenue,
      totalAnnualRevenue,
      totalAnnualCosts,
      totalTaxProvision,
      totalNetEstimated,
      decMrr,
      maxMonthGross,
    };
  }, [
    currentActiveMrr,
    openLeads,
    leadAssumptions,
    extraNewClients,
    avgSetupTicket,
    avgMonthlyFee,
    monthlyFixedCosts,
    taxRatePct,
    newClientStartMonth,
  ]);

  const annualGoalPct = Math.min(
    100,
    Math.round((simulation.totalAnnualRevenue / 50000) * 100)
  );
  const mrrGoalPct = Math.min(
    100,
    Math.round((simulation.decMrr / 3100) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Aviso de segurança: simulação pura */}
      <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs text-indigo-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <div>
            <p className="font-semibold">
              Simulador Financeiro 2027 (Ambiente de Projeção)
            </p>
            <p className="mt-0.5 text-indigo-800/80">
              Ajuste oportunidades comerciais, novos clientes, ticket médio,
              custos e tributos à vontade. As simulações{" "}
              <strong>nunca geram lançamentos financeiros reais</strong>.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={resetToDefault}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar padrão
          </button>
          <button
            type="button"
            onClick={saveAssumptions}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
          >
            {savedToast ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Premissas salvas!
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                {saving ? "Salvando..." : "Salvar premissas"}
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPIs de Resultado da Simulação */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Faturamento Projetado 2027
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">
            {formatCurrency(simulation.totalAnnualRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-indigo-700">
            {annualGoalPct}% da meta anual (R$ 50 mil)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            MRR Final (Dez/2027)
          </p>
          <p className="mt-1.5 text-xl font-bold text-indigo-700">
            {formatCurrency(simulation.decMrr)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {mrrGoalPct}% da meta MRR (R$ 3.100)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Setup × Recorrência
          </p>
          <p className="mt-1.5 text-sm font-semibold text-slate-900">
            Setup: {formatCurrency(simulation.totalSetupRevenue)}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-emerald-700">
            Recorr.: {formatCurrency(simulation.totalRecurringRevenue)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Custos + Provisão ({taxRatePct}%)
          </p>
          <p className="mt-1.5 text-sm font-semibold text-rose-700">
            Custos: {formatCurrency(simulation.totalAnnualCosts)}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-amber-700">
            Impostos: {formatCurrency(simulation.totalTaxProvision)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            Saldo Líquido Estimado
          </p>
          <p className="mt-1.5 text-xl font-bold text-emerald-800">
            {formatCurrency(simulation.totalNetEstimated)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-700">
            Média mensal: {formatCurrency(simulation.totalNetEstimated / 12)}
          </p>
        </div>
      </div>

      {/* Parâmetros Editáveis + Oportunidades do Pipeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Parâmetros Gerais */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Calculator className="h-4 w-4 text-indigo-600" />
            Premissas de Crescimento & Custos
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Base recorrente atual já incluída:{" "}
            <strong>{formatCurrency(currentActiveMrr)}/mês</strong> (contratos
            ativos).
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Novos clientes (além do pipeline)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={extraNewClients}
                onChange={(e) =>
                  setExtraNewClients(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Início das novas entradas
              </label>
              <select
                value={newClientStartMonth}
                onChange={(e) => setNewClientStartMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {MONTHS_2027.map((m) => (
                  <option key={m.ym} value={m.ym}>
                    {m.label}/2027
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ticket médio implantação (R$)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={avgSetupTicket}
                onChange={(e) =>
                  setAvgSetupTicket(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mensalidade média (R$)
              </label>
              <input
                type="number"
                min={0}
                step={50}
                value={avgMonthlyFee}
                onChange={(e) =>
                  setAvgMonthlyFee(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Custos operacionais/mês (R$)
              </label>
              <input
                type="number"
                min={0}
                step={50}
                value={monthlyFixedCosts}
                onChange={(e) =>
                  setMonthlyFixedCosts(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Provisão tributária (%)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={taxRatePct}
                onChange={(e) =>
                  setTaxRatePct(
                    Math.min(40, Math.max(0, Number(e.target.value || 0)))
                  )
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
              />
            </div>
          </div>
        </div>

        {/* Oportunidades Comerciais Selecionáveis */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            Oportunidades do Pipeline na Simulação ({openLeads.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Marque quais leads entram no cenário e ajuste setup, mensalidade,
            fechamento e início da recorrência.
          </p>

          {openLeads.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Nenhuma oportunidade aberta no pipeline no momento.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {openLeads.map((lead) => {
                const a = leadAssumptions[lead.id];
                if (!a) return null;
                return (
                  <div
                    key={lead.id}
                    className={`rounded-xl border p-3.5 transition ${
                      a.included
                        ? "border-indigo-200 bg-indigo-50/25"
                        : "border-slate-200 bg-slate-50/60 opacity-70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <input
                          type="checkbox"
                          checked={a.included}
                          onChange={(e) =>
                            updateLead(lead.id, { included: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        {lead.company}
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Cadastrado:{" "}
                        {formatCurrency(lead.potentialValue ?? 0)}
                      </span>
                    </div>

                    {a.included ? (
                      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-500">
                            Setup (R$)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={a.setupValue}
                            onChange={(e) =>
                              updateLead(lead.id, {
                                setupValue: Math.max(
                                  0,
                                  Number(e.target.value || 0)
                                ),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-500">
                            Mensal (R$)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={a.monthlyFee}
                            onChange={(e) =>
                              updateLead(lead.id, {
                                monthlyFee: Math.max(
                                  0,
                                  Number(e.target.value || 0)
                                ),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-500">
                            Fechamento
                          </label>
                          <select
                            value={a.closeMonth}
                            onChange={(e) =>
                              updateLead(lead.id, { closeMonth: e.target.value })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                          >
                            {MONTHS_2027.map((m) => (
                              <option key={m.ym} value={m.ym}>
                                {m.label}/27
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-500">
                            Início MRR
                          </label>
                          <select
                            value={a.recurringStartMonth}
                            onChange={(e) =>
                              updateLead(lead.id, {
                                recurringStartMonth: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                          >
                            {MONTHS_2027.map((m) => (
                              <option key={m.ym} value={m.ym}>
                                {m.label}/27
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Projeção Mês a Mês de 2027 (Gráfico + Tabela) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">
          Curva Mensal Simulada — 2027 (Setup + Recorrência)
        </h3>
        <div className="mt-4 grid grid-cols-12 items-end gap-2 h-44 pt-4">
          {simulation.monthlyRows.map((row) => {
            const totalPct = Math.round(
              (row.grossRevenue / simulation.maxMonthGross) * 100
            );
            const recPct =
              row.grossRevenue > 0
                ? Math.round((row.recurring / row.grossRevenue) * 100)
                : 0;
            return (
              <div
                key={row.ym}
                className="flex h-full flex-col items-center justify-end gap-1.5"
                title={`${row.label}/27 — Total: ${formatCurrency(row.grossRevenue)} (Setup: ${formatCurrency(row.setup)} | MRR: ${formatCurrency(row.recurring)} | Líquido: ${formatCurrency(row.netBalance)})`}
              >
                <span className="text-[10px] font-medium text-slate-500">
                  {row.grossRevenue >= 1000
                    ? `${(row.grossRevenue / 1000).toFixed(1)}k`
                    : Math.round(row.grossRevenue)}
                </span>
                <div
                  className="flex w-full flex-col justify-end overflow-hidden rounded-t-lg bg-indigo-500/85"
                  style={{ height: `${Math.max(8, totalPct)}%` }}
                >
                  <div
                    className="w-full bg-emerald-500"
                    style={{ height: `${recPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-600">
                  {row.label}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Recorrência (MRR)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500/85" />
            Implantação (Setup)
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">Mês</th>
                <th className="py-2 px-2 text-right">Setup</th>
                <th className="py-2 px-2 text-right">MRR</th>
                <th className="py-2 px-2 text-right">Bruto</th>
                <th className="py-2 px-2 text-right">Custos</th>
                <th className="py-2 px-2 text-right">Impostos</th>
                <th className="py-2 pl-2 text-right">Saldo Est.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {simulation.monthlyRows.map((row) => (
                <tr key={row.ym} className="hover:bg-slate-50/70">
                  <td className="py-2 pr-3 font-medium text-slate-900">
                    {row.label}/2027
                  </td>
                  <td className="py-2 px-2 text-right text-indigo-700">
                    {formatCurrency(row.setup)}
                  </td>
                  <td className="py-2 px-2 text-right text-emerald-700">
                    {formatCurrency(row.recurring)}
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-slate-900">
                    {formatCurrency(row.grossRevenue)}
                  </td>
                  <td className="py-2 px-2 text-right text-rose-600">
                    -{formatCurrency(row.fixedCosts)}
                  </td>
                  <td className="py-2 px-2 text-right text-amber-700">
                    -{formatCurrency(row.taxProvision)}
                  </td>
                  <td className="py-2 pl-2 text-right font-semibold text-emerald-700">
                    {formatCurrency(row.netBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
