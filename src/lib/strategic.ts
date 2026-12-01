import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  financialEntries,
  financialExpenses,
  leads,
  projects,
  proposals,
  recurringPayments,
  strategicGoals,
  strategicPlanningConfig,
  strategicPortfolio,
  tasks,
  users,
  type CommercialTargets,
  type MrrMilestone,
  type SimulatorDefaults,
} from "@/db/schema";
import {
  LEAD_STAGE_ORDER,
  PRIORITY_REGIONS_DEFAULT,
  PRIORITY_SEGMENTS_DEFAULT,
} from "@/lib/constants";

export const DEFAULT_MRR_MILESTONES_2027: MrrMilestone[] = [
  { month: "2026-12", label: "Atual", projected: 950, target: 950 },
  { month: "2027-01", label: "Jan/27", projected: 1200, target: 1250 },
  { month: "2027-02", label: "Fev/27", projected: 1550, target: 1550 },
  { month: "2027-03", label: "Mar/27", projected: 1900, target: 1900 },
  { month: "2027-04", label: "Abr/27", projected: 2050, target: 2050 },
  { month: "2027-05", label: "Mai/27", projected: 2150, target: 2150 },
  { month: "2027-06", label: "Jun/27", projected: 2300, target: 2300 },
  { month: "2027-07", label: "Jul/27", projected: 2450, target: 2450 },
  { month: "2027-08", label: "Ago/27", projected: 2550, target: 2550 },
  { month: "2027-09", label: "Set/27", projected: 2700, target: 2700 },
  { month: "2027-10", label: "Out/27", projected: 2850, target: 2850 },
  { month: "2027-11", label: "Nov/27", projected: 2950, target: 2950 },
  { month: "2027-12", label: "Dez/27", projected: 3100, target: 3100 },
];

export const DEFAULT_SIMULATOR_2027: SimulatorDefaults = {
  extraNewClients: 5,
  avgSetupTicket: 3000,
  avgMonthlyFee: 350,
  monthlyFixedCosts: 500,
  taxRatePct: 6,
  reserveTargetMonths: 6,
  newClientStartMonth: "2027-03",
  selectedLeadAssumptions: {},
};

export const DEFAULT_COMMERCIAL_TARGETS: CommercialTargets = {
  monthlyProspects: 40,
  monthlyConversations: 12,
  monthlyMeetings: 4,
  monthlyProposals: 2,
  monthlyWins: 1,
};

export async function getOrCreatePlanningConfig(year = 2027) {
  const [existing] = await db
    .select()
    .from(strategicPlanningConfig)
    .where(eq(strategicPlanningConfig.year, year))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(strategicPlanningConfig)
    .values({
      year,
      mrrMilestones: DEFAULT_MRR_MILESTONES_2027,
      simulatorDefaults: DEFAULT_SIMULATOR_2027,
      commercialTargets: DEFAULT_COMMERCIAL_TARGETS,
      prioritySegments: PRIORITY_SEGMENTS_DEFAULT,
      priorityRegions: PRIORITY_REGIONS_DEFAULT,
    })
    .onConflictDoNothing({ target: strategicPlanningConfig.year })
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(strategicPlanningConfig)
    .where(eq(strategicPlanningConfig.year, year))
    .limit(1);

  return fallback;
}

export async function computeStrategicData(year = 2027) {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const yearPrefix = `${year}-`;

  const [
    config,
    goals,
    portfolio,
    allClients,
    allProjects,
    allContracts,
    allEntries,
    allExpenses,
    allLeads,
    allProposals,
    allTasks,
  ] = await Promise.all([
    getOrCreatePlanningConfig(year),
    db
      .select({
        id: strategicGoals.id,
        code: strategicGoals.code,
        title: strategicGoals.title,
        description: strategicGoals.description,
        year: strategicGoals.year,
        periodType: strategicGoals.periodType,
        quarter: strategicGoals.quarter,
        month: strategicGoals.month,
        category: strategicGoals.category,
        metricKey: strategicGoals.metricKey,
        unit: strategicGoals.unit,
        targetValue: strategicGoals.targetValue,
        currentValue: strategicGoals.currentValue,
        status: strategicGoals.status,
        ownerId: strategicGoals.ownerId,
        ownerName: users.name,
        sortOrder: strategicGoals.sortOrder,
        createdAt: strategicGoals.createdAt,
        updatedAt: strategicGoals.updatedAt,
      })
      .from(strategicGoals)
      .leftJoin(users, eq(strategicGoals.ownerId, users.id))
      .where(eq(strategicGoals.year, year))
      .orderBy(asc(strategicGoals.sortOrder), asc(strategicGoals.createdAt)),
    db
      .select()
      .from(strategicPortfolio)
      .orderBy(asc(strategicPortfolio.sortOrder), asc(strategicPortfolio.name)),
    db.select().from(clients),
    db.select().from(projects),
    db
      .select({
        projectId: recurringPayments.projectId,
        totalSoldValue: recurringPayments.totalSoldValue,
        setupValue: recurringPayments.setupValue,
        monthlyFee: recurringPayments.monthlyFee,
        billingStartDate: recurringPayments.billingStartDate,
        active: recurringPayments.active,
        projectStatus: projects.status,
      })
      .from(recurringPayments)
      .innerJoin(projects, eq(recurringPayments.projectId, projects.id)),
    db.select().from(financialEntries),
    db.select().from(financialExpenses),
    db.select().from(leads),
    db.select().from(proposals),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        category: tasks.category,
        dueDate: tasks.dueDate,
        strategicGoalId: tasks.strategicGoalId,
        assigneeId: tasks.assigneeId,
        assigneeName: users.name,
      })
      .from(tasks)
      .leftJoin(users, eq(tasks.assigneeId, users.id)),
  ]);

  // Real metrics derived strictly from persisted DB records (never faked)
  const activeClientsCount = allClients.filter(
    (c) => c.status === "ativo" || c.status === "onboarding"
  ).length;

  const activeProjects = allProjects.filter((p) => p.status !== "encerrado");
  const contractMrr = allContracts
    .filter((c) => c.active && c.projectStatus !== "encerrado")
    .reduce((acc, c) => acc + Number(c.monthlyFee ?? 0), 0);
  const fallbackProjectMrr = activeProjects.reduce(
    (acc, p) => acc + Number(p.monthlyFee ?? 0),
    0
  );
  const currentRealMrr = contractMrr > 0 ? contractMrr : fallbackProjectMrr;

  // Realized revenue (strictly status === 'pago')
  let realizedRevenueYear = 0;
  let realizedRevenueAllTime = 0;
  let contractedRevenueYear = 0;
  const realizedMrrByMonth = new Map<string, number>();
  const realizedRevenueByMonth = new Map<string, number>();

  for (const e of allEntries) {
    if (e.status === "cancelado") continue;
    const amt = Number(e.amount ?? 0);
    const refMonth = e.referenceMonth || (e.paidAt || e.dueDate).slice(0, 7);

    if (e.status === "pago") {
      realizedRevenueAllTime += amt;
      const paidMonth = (e.paidAt || e.dueDate).slice(0, 7);
      realizedRevenueByMonth.set(
        paidMonth,
        (realizedRevenueByMonth.get(paidMonth) ?? 0) + amt
      );
      if (paidMonth.startsWith(yearPrefix)) {
        realizedRevenueYear += amt;
      }
      if (e.entryType === "recorrente") {
        realizedMrrByMonth.set(
          refMonth,
          (realizedMrrByMonth.get(refMonth) ?? 0) + amt
        );
      }
    }

    if (e.dueDate.startsWith(yearPrefix)) {
      contractedRevenueYear += amt;
    }
  }

  // Expenses & Financial Reserve (strictly from financial_expenses)
  const monthlyFixedCostsActual = allExpenses
    .filter(
      (ex) =>
        ex.expenseType === "fixo" &&
        ex.status !== "cancelado" &&
        ex.dueDate.startsWith(currentYm)
    )
    .reduce((acc, ex) => acc + Number(ex.amount ?? 0), 0);

  const recurringFixedCostsBaseline = allExpenses
    .filter((ex) => ex.expenseType === "fixo" && ex.recurring && ex.status !== "cancelado")
    .reduce((acc, ex) => acc + Number(ex.amount ?? 0), 0);

  const effectiveMonthlyFixedCost =
    monthlyFixedCostsActual > 0
      ? monthlyFixedCostsActual
      : recurringFixedCostsBaseline > 0
        ? recurringFixedCostsBaseline
        : config.simulatorDefaults.monthlyFixedCosts || 500;

  const reserveBalance = allExpenses
    .filter((ex) => ex.expenseType === "reserva" && ex.status === "pago")
    .reduce((acc, ex) => acc + Number(ex.amount ?? 0), 0);

  const reserveMonthsCovered =
    effectiveMonthlyFixedCost > 0
      ? Number((reserveBalance / effectiveMonthlyFixedCost).toFixed(2))
      : 0;

  // Replicable products count
  const replicableProductsCount = portfolio.filter(
    (p) => p.active && p.reusableProduct
  ).length;

  // Commercial monthly metrics (current month)
  const monthLeads = allLeads.filter((l) => {
    const ym = new Date(l.createdAt).toISOString().slice(0, 7);
    return ym === currentYm;
  });
  const monthlyProspectsReal = monthLeads.length;
  const monthlyConversationsReal = monthLeads.filter(
    (l) => LEAD_STAGE_ORDER[l.stage] >= LEAD_STAGE_ORDER.respondeu
  ).length;
  const monthlyMeetingsReal = monthLeads.filter(
    (l) => LEAD_STAGE_ORDER[l.stage] >= LEAD_STAGE_ORDER.reuniao
  ).length;
  const monthProposalsReal = allProposals.filter(
    (p) =>
      p.status !== "rascunho" &&
      new Date(p.createdAt).toISOString().slice(0, 7) === currentYm
  ).length;
  const monthlyProposalsReal = Math.max(
    monthProposalsReal,
    monthLeads.filter((l) => LEAD_STAGE_ORDER[l.stage] >= LEAD_STAGE_ORDER.proposta).length
  );
  const monthlyWinsReal = allLeads.filter(
    (l) =>
      l.stage === "fechado" &&
      l.convertedAt &&
      new Date(l.convertedAt).toISOString().slice(0, 7) === currentYm
  ).length;

  const autoMetricValueMap: Record<string, number> = {
    annual_revenue: realizedRevenueYear,
    mrr: currentRealMrr,
    active_clients: activeClientsCount,
    monthly_prospecting: monthlyProspectsReal,
    replicable_products: replicableProductsCount,
    financial_reserve: reserveMonthsCovered,
    monthly_conversations: monthlyConversationsReal,
    monthly_meetings: monthlyMeetingsReal,
    monthly_proposals: monthlyProposalsReal,
    monthly_closed: monthlyWinsReal,
  };

  // Tasks grouped by strategicGoalId
  const tasksByGoal = new Map<
    string,
    {
      total: number;
      completed: number;
      items: typeof allTasks;
    }
  >();

  for (const t of allTasks) {
    if (!t.strategicGoalId) continue;
    const bucket = tasksByGoal.get(t.strategicGoalId) ?? {
      total: 0,
      completed: 0,
      items: [],
    };
    bucket.total += 1;
    if (t.status === "concluido") bucket.completed += 1;
    bucket.items.push(t);
    tasksByGoal.set(t.strategicGoalId, bucket);
  }

  const enrichedGoals = goals.map((g) => {
    const linked = tasksByGoal.get(g.id) ?? { total: 0, completed: 0, items: [] };
    const targetNum = Number(g.targetValue ?? 0);
    const realizedNum =
      g.metricKey && g.metricKey in autoMetricValueMap
        ? autoMetricValueMap[g.metricKey]
        : g.periodType === "trimestral" && linked.total > 0 && targetNum === 100 && g.unit === "%"
          ? Math.round((linked.completed / linked.total) * 100)
          : Number(g.currentValue ?? 0);

    const progressPct =
      targetNum > 0
        ? Math.min(100, Math.round((realizedNum / targetNum) * 100))
        : linked.total > 0
          ? Math.round((linked.completed / linked.total) * 100)
          : 0;

    return {
      ...g,
      targetValueNum: targetNum,
      realizedValue: realizedNum,
      progressPct,
      isAutoMetric: Boolean(g.metricKey && g.metricKey in autoMetricValueMap),
      linkedTasksCount: linked.total,
      linkedTasksCompleted: linked.completed,
      linkedTasks: linked.items,
    };
  });

  // Build MRR evolution series with REALIZED vs PROJECTED vs TARGET
  const mrrSeries = (config.mrrMilestones.length > 0
    ? config.mrrMilestones
    : DEFAULT_MRR_MILESTONES_2027
  ).map((point) => {
    let realized: number | null = null;
    if (point.month <= currentYm) {
      const paidInMonth = realizedMrrByMonth.get(point.month) ?? 0;
      if (point.month === currentYm) {
        // Mês atual: exibe o MRR ativo contratado nos contratos reais
        realized = currentRealMrr;
      } else if (paidInMonth > 0) {
        realized = paidInMonth;
      }
    }
    return {
      ...point,
      realized,
    };
  });

  return {
    year,
    currentMonth: currentYm,
    config,
    portfolio: portfolio.map((cat) => ({
      ...cat,
      projectsCount: allProjects.filter((p) => p.portfolioCategoryId === cat.id).length,
      leadsCount: allLeads.filter((l) => l.portfolioCategoryId === cat.id).length,
    })),
    goals: enrichedGoals,
    mrrSeries,
    realizedSummary: {
      realizedRevenueYear,
      realizedRevenueAllTime,
      contractedRevenueYear,
      currentRealMrr,
      activeClientsCount,
      replicableProductsCount,
      reserveBalance,
      effectiveMonthlyFixedCost,
      reserveMonthsCovered,
      reserveTargetAmount:
        effectiveMonthlyFixedCost *
        (config.simulatorDefaults.reserveTargetMonths || 6),
      commercialCurrentMonth: {
        prospects: monthlyProspectsReal,
        conversations: monthlyConversationsReal,
        meetings: monthlyMeetingsReal,
        proposals: monthlyProposalsReal,
        wins: monthlyWinsReal,
      },
      realizedRevenueByMonth: Object.fromEntries(realizedRevenueByMonth),
    },
  };
}
