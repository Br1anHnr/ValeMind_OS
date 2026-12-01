"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Compass,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type {
  CommercialTargets,
  MrrMilestone,
  StrategicGoalCategory,
  StrategicGoalPeriod,
  StrategicGoalStatus,
} from "@/db/schema";
import {
  STRATEGIC_GOAL_CATEGORIES,
  STRATEGIC_GOAL_CATEGORY_MAP,
  STRATEGIC_GOAL_PERIODS,
  STRATEGIC_GOAL_STATUSES,
  STRATEGIC_GOAL_STATUS_MAP,
} from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import {
  fetchJsonCached,
  getCachedJson,
  invalidateApiCache,
} from "@/lib/client-cache";
import { Modal } from "@/components/Modal";
import {
  MrrEvolutionChart,
  type MrrChartPoint,
} from "@/components/MrrEvolutionChart";
import type { SimpleUser } from "@/components/LeadFormModal";

interface LinkedTaskSummary {
  id: string;
  title: string;
  status: "a_fazer" | "em_andamento" | "revisao" | "concluido";
  dueDate: string | null;
  assigneeName: string | null;
}

interface StrategicGoalItem {
  id: string;
  code: string | null;
  title: string;
  description: string | null;
  year: number;
  periodType: StrategicGoalPeriod;
  quarter: number | null;
  month: number | null;
  category: StrategicGoalCategory;
  metricKey: string | null;
  unit: string;
  targetValue: string;
  currentValue: string;
  targetValueNum: number;
  realizedValue: number;
  progressPct: number;
  isAutoMetric: boolean;
  status: StrategicGoalStatus;
  ownerId: string | null;
  ownerName: string | null;
  linkedTasksCount: number;
  linkedTasksCompleted: number;
  linkedTasks: LinkedTaskSummary[];
}

interface PortfolioItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priority2027: boolean;
  reusableProduct: boolean;
  active: boolean;
  projectsCount: number;
  leadsCount: number;
}

interface StrategicResponse {
  year: number;
  currentMonth: string;
  config: {
    mrrMilestones: MrrMilestone[];
    commercialTargets: CommercialTargets;
    prioritySegments: string[];
    priorityRegions: string[];
  };
  portfolio: PortfolioItem[];
  goals: StrategicGoalItem[];
  mrrSeries: MrrChartPoint[];
  realizedSummary: {
    realizedRevenueYear: number;
    realizedRevenueAllTime: number;
    contractedRevenueYear: number;
    currentRealMrr: number;
    activeClientsCount: number;
    replicableProductsCount: number;
    reserveBalance: number;
    effectiveMonthlyFixedCost: number;
    reserveMonthsCovered: number;
    reserveTargetAmount: number;
    commercialCurrentMonth: {
      prospects: number;
      conversations: number;
      meetings: number;
      proposals: number;
      wins: number;
    };
  };
}

function formatGoalValue(value: number, unit: string): string {
  if (unit === "BRL") return formatCurrency(value);
  if (unit === "%") return `${Math.round(value)}%`;
  if (unit === "meses") return `${value.toFixed(1).replace(".0", "")} meses`;
  return `${Number.isInteger(value) ? value : value.toFixed(1)}`;
}

export default function PlanejamentoEstrategicoPage() {
  const [data, setData] = useState<StrategicResponse | null>(null);
  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [periodTab, setPeriodTab] = useState<"all" | StrategicGoalPeriod>("all");

  // Goal modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<StrategicGoalItem | null>(null);
  const [gTitle, setGTitle] = useState("");
  const [gDesc, setGDesc] = useState("");
  const [gPeriod, setGPeriod] = useState<StrategicGoalPeriod>("anual");
  const [gQuarter, setGQuarter] = useState("");
  const [gMonth, setGMonth] = useState("");
  const [gCategory, setGCategory] = useState<StrategicGoalCategory>("financeiro");
  const [gUnit, setGUnit] = useState("un");
  const [gTarget, setGTarget] = useState("");
  const [gCurrent, setGCurrent] = useState("");
  const [gStatus, setGStatus] = useState<StrategicGoalStatus>("em_andamento");
  const [gOwnerId, setGOwnerId] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  // Portfolio edit modal
  const [portfolioModalOpen, setPortfolioModalOpen] = useState(false);
  const [editingPortfolio, setEditingPortfolio] = useState<PortfolioItem | null>(
    null
  );
  const [pName, setPName] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pPriority, setPPriority] = useState(false);
  const [pReusable, setPReusable] = useState(false);
  const [savingPortfolio, setSavingPortfolio] = useState(false);

  // MRR Projection modal
  const [mrrModalOpen, setMrrModalOpen] = useState(false);
  const [draftMilestones, setDraftMilestones] = useState<MrrMilestone[]>([]);
  const [savingMrr, setSavingMrr] = useState(false);

  // Quick task inside roadmap modal
  const [quickTaskGoal, setQuickTaskGoal] = useState<StrategicGoalItem | null>(
    null
  );
  const [qtTitle, setQtTitle] = useState("");
  const [qtDueDate, setQtDueDate] = useState("");
  const [qtAssigneeId, setQtAssigneeId] = useState("");
  const [savingQt, setSavingQt] = useState(false);

  const loadData = useCallback(async () => {
    const url = "/api/strategic?year=2027";
    const cached = getCachedJson<StrategicResponse>(url);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [strat, uData] = await Promise.all([
        fetchJsonCached<StrategicResponse>(url, { force: Boolean(cached) }),
        fetchJsonCached<{ users: SimpleUser[] }>("/api/users", {
          maxAgeMs: 60_000,
        }).catch(() => null),
      ]);
      setData(strat);
      if (uData) setUsers(uData.users ?? []);
    } catch (err) {
      if (!cached) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro ao carregar planejamento estratégico."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openNewGoal(defaultPeriod: StrategicGoalPeriod = "anual", quarter?: number) {
    setGoalError(null);
    setEditingGoal(null);
    setGTitle("");
    setGDesc("");
    setGPeriod(defaultPeriod);
    setGQuarter(quarter ? String(quarter) : "");
    setGMonth("");
    setGCategory("operacional");
    setGUnit("un");
    setGTarget("100");
    setGCurrent("0");
    setGStatus("em_andamento");
    setGOwnerId("");
    setGoalModalOpen(true);
  }

  function openEditGoal(goal: StrategicGoalItem) {
    setGoalError(null);
    setEditingGoal(goal);
    setGTitle(goal.title);
    setGDesc(goal.description ?? "");
    setGPeriod(goal.periodType);
    setGQuarter(goal.quarter ? String(goal.quarter) : "");
    setGMonth(goal.month ? String(goal.month) : "");
    setGCategory(goal.category);
    setGUnit(goal.unit);
    setGTarget(String(goal.targetValueNum));
    setGCurrent(String(goal.realizedValue));
    setGStatus(goal.status);
    setGOwnerId(goal.ownerId ?? "");
    setGoalModalOpen(true);
  }

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    setGoalError(null);
    setSavingGoal(true);
    try {
      const url = editingGoal
        ? `/api/strategic/goals/${editingGoal.id}`
        : "/api/strategic/goals";
      const method = editingGoal ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: gTitle,
          description: gDesc,
          year: 2027,
          periodType: gPeriod,
          quarter: gPeriod === "trimestral" && gQuarter ? Number(gQuarter) : null,
          month: gPeriod === "mensal" && gMonth ? Number(gMonth) : null,
          category: gCategory,
          unit: gUnit,
          targetValue: gTarget || 0,
          currentValue: gCurrent || 0,
          status: gStatus,
          ownerId: gOwnerId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setGoalError(json.error ?? "Erro ao salvar meta.");
        return;
      }
      setGoalModalOpen(false);
      invalidateApiCache("/api/strategic");
      invalidateApiCache("/api/dashboard");
      await loadData();
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleDeleteGoal(goal: StrategicGoalItem) {
    if (!confirm(`Excluir a meta "${goal.title}"?`)) return;
    const res = await fetch(`/api/strategic/goals/${goal.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      invalidateApiCache("/api/strategic");
      invalidateApiCache("/api/dashboard");
      await loadData();
    }
  }

  function openEditPortfolio(item: PortfolioItem) {
    setEditingPortfolio(item);
    setPName(item.name);
    setPDesc(item.description ?? "");
    setPPriority(item.priority2027);
    setPReusable(item.reusableProduct);
    setPortfolioModalOpen(true);
  }

  async function handleSavePortfolio(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPortfolio) return;
    setSavingPortfolio(true);
    try {
      const res = await fetch(`/api/strategic/portfolio/${editingPortfolio.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pName,
          description: pDesc,
          priority2027: pPriority,
          reusableProduct: pReusable,
        }),
      });
      if (res.ok) {
        setPortfolioModalOpen(false);
        invalidateApiCache("/api/strategic");
        invalidateApiCache("/api/dashboard");
        await loadData();
      }
    } finally {
      setSavingPortfolio(false);
    }
  }

  async function handleToggleReusable(item: PortfolioItem) {
    await fetch(`/api/strategic/portfolio/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reusableProduct: !item.reusableProduct }),
    });
    invalidateApiCache("/api/strategic");
    invalidateApiCache("/api/dashboard");
    await loadData();
  }

  function openMrrEditor() {
    if (!data) return;
    setDraftMilestones(data.config.mrrMilestones.map((m) => ({ ...m })));
    setMrrModalOpen(true);
  }

  async function handleSaveMrr(e: React.FormEvent) {
    e.preventDefault();
    setSavingMrr(true);
    try {
      const res = await fetch("/api/strategic", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: 2027,
          mrrMilestones: draftMilestones,
        }),
      });
      if (res.ok) {
        setMrrModalOpen(false);
        invalidateApiCache("/api/strategic");
        await loadData();
      }
    } finally {
      setSavingMrr(false);
    }
  }

  async function handleCreateQuickTask(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTaskGoal || !qtTitle.trim()) return;
    setSavingQt(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: qtTitle.trim(),
          category: "estrategia",
          priority: "media",
          dueDate: qtDueDate || null,
          assigneeId: qtAssigneeId || null,
          strategicGoalId: quickTaskGoal.id,
        }),
      });
      if (res.ok) {
        setQuickTaskGoal(null);
        setQtTitle("");
        setQtDueDate("");
        setQtAssigneeId("");
        invalidateApiCache("/api/strategic");
        invalidateApiCache("/api/tasks");
        await loadData();
      }
    } finally {
      setSavingQt(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Carregando Planejamento Estratégico 2027...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error ?? "Não foi possível carregar o planejamento."}
      </div>
    );
  }

  const annualGoals = data.goals.filter((g) => g.periodType === "anual");
  const roadmapQuarters = [1, 2, 3, 4].map((q) => {
    const goal = data.goals.find(
      (g) => g.periodType === "trimestral" && g.quarter === q
    );
    return { quarter: q, goal };
  });
  const filteredGoals =
    periodTab === "all"
      ? data.goals
      : data.goals.filter((g) => g.periodType === periodTab);

  const keyMilestones = data.mrrSeries.filter((m) =>
    ["2026-12", "2027-03", "2027-06", "2027-09", "2027-12"].includes(m.month)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              Ciclo 2027
            </span>
            <span className="text-xs text-slate-400">
              Valores realizados integrados ao Financeiro, Contratos e CRM
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Planejamento Estratégico
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Metas anuais, trimestrais e mensais, evolução projetada do MRR,
            roadmap Q1–Q4 e portfólio prioritário ValeMind.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/financeiro"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            Simulador 2027
          </Link>
          <button
            type="button"
            onClick={() => openNewGoal("anual")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Nova Meta
          </button>
        </div>
      </div>

      {/* 6 Cards das Metas Anuais 2027 */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {annualGoals.map((goal) => {
          const catMeta = STRATEGIC_GOAL_CATEGORY_MAP[goal.category];
          const isReserve = goal.metricKey === "financial_reserve";
          const isRevenue = goal.metricKey === "annual_revenue";
          return (
            <div
              key={goal.id}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${catMeta.badgeClass}`}
                  >
                    {catMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditGoal(goal)}
                    title="Editar meta"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h2 className="mt-2.5 text-sm font-semibold text-slate-900">
                  {goal.title}
                </h2>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatGoalValue(goal.realizedValue, goal.unit)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    Meta: {formatGoalValue(goal.targetValueNum, goal.unit)}
                  </span>
                </div>

                {/* Barra de progresso */}
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        goal.progressPct >= 80
                          ? "bg-emerald-500"
                          : goal.progressPct >= 35
                            ? "bg-indigo-600"
                            : "bg-amber-500"
                      }`}
                      style={{ width: `${Math.max(goal.progressPct, 3)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{goal.progressPct}% atingido</span>
                    {goal.isAutoMetric ? (
                      <span className="font-medium text-emerald-700">
                        Integrado ao banco
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {isRevenue ? (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                  Contratado 2027 (a receber):{" "}
                  <strong className="text-slate-700">
                    {formatCurrency(data.realizedSummary.contractedRevenueYear)}
                  </strong>
                </p>
              ) : isReserve ? (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                  Acumulado:{" "}
                  <strong className="text-slate-700">
                    {formatCurrency(data.realizedSummary.reserveBalance)}
                  </strong>{" "}
                  / Alvo:{" "}
                  <strong className="text-slate-700">
                    {formatCurrency(data.realizedSummary.reserveTargetAmount)}
                  </strong>
                </p>
              ) : goal.description ? (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 line-clamp-2">
                  {goal.description}
                </p>
              ) : null}
            </div>
          );
        })}
      </section>

      {/* Gráfico Evolução Projetada do MRR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <TrendingUp className="h-5 w-5 text-indigo-600" />
              Evolução Projetada do MRR — 2027
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Comparação entre MRR realizado (contratos/pagamentos reais),
              projeção trimestral e meta mensal até dezembro/2027.
            </p>
          </div>
          <button
            type="button"
            onClick={openMrrEditor}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar projeções
          </button>
        </div>

        {/* 5 Marcos-chave */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {keyMilestones.map((m) => (
            <div
              key={m.month}
              className={`rounded-xl border p-3 ${
                m.month === "2026-12"
                  ? "border-emerald-200 bg-emerald-50/50"
                  : m.month === "2027-12"
                    ? "border-indigo-200 bg-indigo-50/50"
                    : "border-slate-200 bg-slate-50/60"
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {m.label}
              </p>
              <p className="mt-1 text-base font-bold text-slate-900">
                {formatCurrency(m.projected)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {m.realized !== null
                  ? `Real: ${formatCurrency(m.realized)}`
                  : `Meta: ${formatCurrency(m.target)}`}
              </p>
            </div>
          ))}
        </div>

        <MrrEvolutionChart data={data.mrrSeries} />
      </section>

      {/* Roadmap Estratégico Q1–Q4 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Compass className="h-5 w-5 text-indigo-600" />
              Roadmap Estratégico 2027 (Q1–Q4)
            </h2>
            <p className="text-xs text-slate-500">
              Cada trimestre acompanha automaticamente as tarefas vinculadas a ele.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {roadmapQuarters.map(({ quarter, goal }) => {
            if (!goal) return null;
            const stMeta = STRATEGIC_GOAL_STATUS_MAP[goal.status];
            const pct =
              goal.linkedTasksCount > 0
                ? Math.round(
                    (goal.linkedTasksCompleted / goal.linkedTasksCount) * 100
                  )
                : goal.progressPct;
            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                      Q{quarter}
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${stMeta.badgeClass}`}
                      >
                        {stMeta.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditGoal(goal)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="mt-3 text-sm font-bold text-slate-900">
                    {goal.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {goal.description}
                  </p>

                  {/* Progresso das tarefas vinculadas */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>
                        {goal.linkedTasksCompleted}/{goal.linkedTasksCount}{" "}
                        tarefas concluídas
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Preview das tarefas vinculadas */}
                  {goal.linkedTasks.length > 0 ? (
                    <ul className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3">
                      {goal.linkedTasks.slice(0, 5).map((t) => {
                        const done = t.status === "concluido";
                        return (
                          <li
                            key={t.id}
                            className="flex items-start gap-1.5 text-xs"
                          >
                            <CheckCircle2
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                done ? "text-emerald-500" : "text-slate-300"
                              }`}
                            />
                            <span
                              className={`line-clamp-1 ${
                                done
                                  ? "text-slate-400 line-through"
                                  : "text-slate-700"
                              }`}
                            >
                              {t.title}
                            </span>
                          </li>
                        );
                      })}
                      {goal.linkedTasks.length > 5 ? (
                        <li className="text-[11px] font-medium text-indigo-600">
                          <Link
                            href="/tarefas"
                            className="hover:underline"
                          >
                            + {goal.linkedTasks.length - 5} tarefas vinculadas
                          </Link>
                        </li>
                      ) : null}
                    </ul>
                  ) : (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-400">
                      Nenhuma tarefa vinculada ainda.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setQuickTaskGoal(goal);
                    setQtTitle("");
                    setQtDueDate("");
                    setQtAssigneeId("");
                  }}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Vincular nova tarefa ao Q{quarter}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Portfólio Estratégico (4 categorias editáveis) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Layers className="h-5 w-5 text-indigo-600" />
              Portfólio Estratégico ValeMind
            </h2>
            <p className="text-xs text-slate-500">
              Categorias editáveis integradas aos projetos e oportunidades.
              Prioridade 2027: Commerce e Connect.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-600">
            Produtos replicáveis consolidados:{" "}
            <strong className="text-indigo-700">
              {data.realizedSummary.replicableProductsCount} / 2
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {data.portfolio.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                item.priority2027
                  ? "border-indigo-200 bg-indigo-50/30"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.priority2027 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Sparkles className="h-2.5 w-2.5" />
                        Prioridade 2027
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        Complementar
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditPortfolio(item)}
                    title="Editar linha de solução"
                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-slate-900">
                  {item.name}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-200/70 pt-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{item.projectsCount} projeto(s)</span>
                  <span>{item.leadsCount} lead(s)</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleReusable(item)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    item.reusableProduct
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {item.reusableProduct
                    ? "Produto replicável consolidado"
                    : "Marcar como base replicável"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tabela completa de Metas Anuais, Trimestrais e Mensais */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Target className="h-5 w-5 text-indigo-600" />
              Todas as Metas ({filteredGoals.length})
            </h2>
            <p className="text-xs text-slate-500">
              Gerencie metas anuais, trimestrais e mensais com progresso real.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "all", label: "Todas" },
                ...STRATEGIC_GOAL_PERIODS,
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setPeriodTab(tab.value)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  periodTab === tab.value
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Meta / Iniciativa</th>
                <th className="py-2.5 px-3">Período</th>
                <th className="py-2.5 px-3">Realizado / Meta</th>
                <th className="py-2.5 px-3">Progresso</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredGoals.map((g) => {
                const st = STRATEGIC_GOAL_STATUS_MAP[g.status];
                const cat = STRATEGIC_GOAL_CATEGORY_MAP[g.category];
                return (
                  <tr key={g.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900">
                          {g.title}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                        >
                          {cat.label}
                        </span>
                      </div>
                      {g.description ? (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                          {g.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {g.periodType === "anual"
                        ? `Anual ${g.year}`
                        : g.periodType === "trimestral"
                          ? `Q${g.quarter ?? "?"} ${g.year}`
                          : g.month
                            ? `Mês ${g.month}/${g.year}`
                            : "Mensal"}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span className="font-semibold text-slate-900">
                        {formatGoalValue(g.realizedValue, g.unit)}
                      </span>
                      <span className="text-slate-400">
                        {" "}
                        / {formatGoalValue(g.targetValueNum, g.unit)}
                      </span>
                      {g.linkedTasksCount > 0 ? (
                        <p className="text-[11px] text-slate-400">
                          {g.linkedTasksCompleted}/{g.linkedTasksCount} tarefas
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${g.progressPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-slate-700">
                          {g.progressPct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditGoal(g)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(g)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Foco Comercial: Segmentos & Regiões Prioritárias */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Tag className="h-4 w-4 text-amber-600" />
              Segmentos Prioritários 2027
            </h3>
            <Link
              href="/comercial/leads"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Abrir Leads
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.config.prioritySegments.map((seg) => (
              <span
                key={seg}
                className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900"
              >
                {seg}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin className="h-4 w-4 text-indigo-600" />
              Regiões Prioritárias (Vale do Paraíba)
            </h3>
            <span className="text-[11px] text-slate-400">
              Expansão gradual → SJC
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.config.priorityRegions.map((reg) => (
              <span
                key={reg}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  reg.toLowerCase().includes("josé")
                    ? "border-dashed border-slate-300 bg-slate-50 text-slate-600"
                    : "border-indigo-200 bg-indigo-50 text-indigo-800"
                }`}
              >
                {reg}
                {reg.toLowerCase().includes("josé") ? " (fase 2)" : ""}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Modal Criar/Editar Meta */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? "Editar Meta Estratégica" : "Nova Meta Estratégica"}
        description="Ajuste metas anuais, trimestrais ou mensais de 2027."
        size="lg"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Título da meta *
            </label>
            <input
              required
              value={gTitle}
              onChange={(e) => setGTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Período
              </label>
              <select
                value={gPeriod}
                onChange={(e) => setGPeriod(e.target.value as StrategicGoalPeriod)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {STRATEGIC_GOAL_PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {gPeriod === "trimestral" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Trimestre
                </label>
                <select
                  value={gQuarter}
                  onChange={(e) => setGQuarter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Selecionar</option>
                  <option value="1">Q1 (Jan–Mar)</option>
                  <option value="2">Q2 (Abr–Jun)</option>
                  <option value="3">Q3 (Jul–Set)</option>
                  <option value="4">Q4 (Out–Dez)</option>
                </select>
              </div>
            ) : gPeriod === "mensal" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Mês (opcional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={gMonth}
                  onChange={(e) => setGMonth(e.target.value)}
                  placeholder="Todos"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categoria
                </label>
                <select
                  value={gCategory}
                  onChange={(e) =>
                    setGCategory(e.target.value as StrategicGoalCategory)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {STRATEGIC_GOAL_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Status
              </label>
              <select
                value={gStatus}
                onChange={(e) => setGStatus(e.target.value as StrategicGoalStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {STRATEGIC_GOAL_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Unidade
              </label>
              <select
                value={gUnit}
                onChange={(e) => setGUnit(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="BRL">Reais (R$)</option>
                <option value="un">Unidade / Quantidade</option>
                <option value="meses">Meses</option>
                <option value="%">Percentual (%)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Valor Meta
              </label>
              <input
                type="number"
                step="any"
                value={gTarget}
                onChange={(e) => setGTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Valor Atual {editingGoal?.isAutoMetric ? "(auto)" : ""}
              </label>
              <input
                type="number"
                step="any"
                disabled={Boolean(editingGoal?.isAutoMetric)}
                value={gCurrent}
                onChange={(e) => setGCurrent(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Responsável (opcional)
            </label>
            <select
              value={gOwnerId}
              onChange={(e) => setGOwnerId(e.target.value)}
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
              Descrição / critérios
            </label>
            <textarea
              rows={3}
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {goalError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {goalError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingGoal}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {savingGoal ? "Salvando..." : "Salvar Meta"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Portfólio */}
      <Modal
        open={portfolioModalOpen}
        onClose={() => setPortfolioModalOpen(false)}
        title="Editar Linha de Portfólio"
        description="Os nomes e descrições são editáveis e refletem em projetos e leads."
        size="md"
      >
        <form onSubmit={handleSavePortfolio} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome da categoria *
            </label>
            <input
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Descrição
            </label>
            <textarea
              rows={3}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={pPriority}
              onChange={(e) => setPPriority(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Linha prioritária em 2027
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={pReusable}
              onChange={(e) => setPReusable(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            Base / produto replicável consolidado (conta na meta anual)
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setPortfolioModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingPortfolio}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {savingPortfolio ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Projeção de MRR */}
      <Modal
        open={mrrModalOpen}
        onClose={() => setMrrModalOpen(false)}
        title="Editar Projeção e Metas de MRR (2027)"
        description="Ajuste a curva projetada e a meta mês a mês. Os valores realizados continuam vindo automaticamente dos contratos e pagamentos."
        size="xl"
      >
        <form onSubmit={handleSaveMrr} className="space-y-4">
          <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Mês</th>
                  <th className="px-3 py-2">MRR Projetado (R$)</th>
                  <th className="px-3 py-2">Meta MRR (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftMilestones.map((m, idx) => (
                  <tr key={m.month}>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {m.label} ({m.month})
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        min={0}
                        step="50"
                        value={m.projected}
                        onChange={(e) => {
                          const val = Number(e.target.value || 0);
                          setDraftMilestones((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, projected: val } : row
                            )
                          );
                        }}
                        className="w-32 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        min={0}
                        step="50"
                        value={m.target}
                        onChange={(e) => {
                          const val = Number(e.target.value || 0);
                          setDraftMilestones((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, target: val } : row
                            )
                          );
                        }}
                        className="w-32 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setMrrModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingMrr}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {savingMrr ? "Salvando..." : "Salvar Projeção"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Rápido: Criar Tarefa vinculada a um Trimestre */}
      <Modal
        open={Boolean(quickTaskGoal)}
        onClose={() => setQuickTaskGoal(null)}
        title={`Nova Tarefa — ${quickTaskGoal?.title ?? ""}`}
        description="A tarefa será criada no módulo Tarefas e vinculada automaticamente a este trimestre."
        size="md"
      >
        <form onSubmit={handleCreateQuickTask} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Título da tarefa *
            </label>
            <input
              required
              value={qtTitle}
              onChange={(e) => setQtTitle(e.target.value)}
              placeholder="Ex.: Definir oferta de parceria regional"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Prazo
              </label>
              <input
                type="date"
                value={qtDueDate}
                onChange={(e) => setQtDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Responsável
              </label>
              <select
                value={qtAssigneeId}
                onChange={(e) => setQtAssigneeId(e.target.value)}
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
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setQuickTaskGoal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingQt}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {savingQt ? "Criando..." : "Criar Tarefa"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
