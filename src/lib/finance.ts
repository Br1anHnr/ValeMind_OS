import { and, eq, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { financialEntries, projects, recurringPayments } from "@/db/schema";

const SYNC_TTL_MS = 5 * 60 * 1000; // 5 minutos

const globalForFinanceSync = globalThis as unknown as {
  valemindFinanceSyncAt?: number;
  valemindFinanceSyncDay?: string;
  valemindFinanceSyncPromise?: Promise<void> | null;
};

function formatDateYmd(year: number, monthIndex: number, day: number): string {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), maxDay);
  const mm = String(monthIndex + 1).padStart(2, "0");
  const dd = String(safeDay).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export function getTodayYmd(): string {
  const now = new Date();
  return formatDateYmd(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getCurrentWeekStartYmd(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return formatDateYmd(monday.getFullYear(), monday.getMonth(), monday.getDate());
}

/**
 * Gera automaticamente os lançamentos de mensalidades recorrentes
 * (mês atual + próximos 3 meses) de forma idempotente, suportando
 * cobrança mensal simples ou parcelada em 2 dias no mês (ex.: dia 05 e dia 20).
 *
 * - Não recria meses anteriores já removidos (começa no mês atual ou início futuro).
 * - Respeita alterações manuais para "pendente" (só marca automaticamente como
 *   atrasado lançamentos ainda no estado automático "previsto").
 */
export async function syncRecurringFinancialEntries(options?: {
  force?: boolean;
}): Promise<void> {
  const todayYmd = getTodayYmd();
  const nowMs = Date.now();

  if (
    !options?.force &&
    globalForFinanceSync.valemindFinanceSyncDay === todayYmd &&
    globalForFinanceSync.valemindFinanceSyncAt &&
    nowMs - globalForFinanceSync.valemindFinanceSyncAt < SYNC_TTL_MS
  ) {
    return;
  }

  if (globalForFinanceSync.valemindFinanceSyncPromise && !options?.force) {
    return globalForFinanceSync.valemindFinanceSyncPromise;
  }

  const run = (async () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11

    const activeContracts = await db
      .select({
        id: recurringPayments.id,
        projectId: recurringPayments.projectId,
        clientId: recurringPayments.clientId,
        monthlyFee: recurringPayments.monthlyFee,
        billingStartDate: recurringPayments.billingStartDate,
        dueDay: recurringPayments.dueDay,
        secondDueDay: recurringPayments.secondDueDay,
        paymentMethod: recurringPayments.paymentMethod,
        projectName: projects.name,
        projectStatus: projects.status,
      })
      .from(recurringPayments)
      .innerJoin(projects, eq(recurringPayments.projectId, projects.id))
      .where(
        and(
          eq(recurringPayments.active, true),
          ne(projects.status, "encerrado")
        )
      );

    const monthsHorizon = 1; // apenas mês atual + próximo mês (mantém a lista limpa)
    const allRowsToInsert: (typeof financialEntries.$inferInsert)[] = [];

    for (const contract of activeContracts) {
      const fee = Number(contract.monthlyFee ?? 0);
      if (!Number.isFinite(fee) || fee <= 0) continue;

      let startYear = currentYear;
      let startMonth = currentMonth;

      if (contract.billingStartDate) {
        const [sy, sm] = contract.billingStartDate.split("-").map(Number);
        if (sy && sm) {
          startYear = sy;
          startMonth = sm - 1;
        }
      }

      const startMonthSerial = startYear * 12 + startMonth;
      const currentMonthSerial = currentYear * 12 + currentMonth;
      // Começa no mês atual (ou no início futuro do contrato) — nunca recria retroativos
      const firstSerial = Math.max(startMonthSerial, currentMonthSerial);
      const endMonthSerial = Math.max(
        currentMonthSerial + monthsHorizon,
        startMonthSerial + monthsHorizon
      );

      const hasSplitBilling =
        contract.secondDueDay !== null &&
        contract.secondDueDay !== undefined &&
        contract.secondDueDay !== contract.dueDay;

      const billingDays = hasSplitBilling
        ? [contract.dueDay || 5, contract.secondDueDay!].sort((a, b) => a - b)
        : [contract.dueDay || 10];

      for (let serial = firstSerial; serial <= endMonthSerial; serial++) {
        const y = Math.floor(serial / 12);
        const m = serial % 12;
        const baseRefMonth = `${y}-${String(m + 1).padStart(2, "0")}`;

        if (billingDays.length === 2) {
          const halfFirst = Math.round((fee / 2) * 100) / 100;
          const halfSecond = Math.round((fee - halfFirst) * 100) / 100;
          const parts = [
            { idx: 1, day: billingDays[0], amount: halfFirst },
            { idx: 2, day: billingDays[1], amount: halfSecond },
          ];

          for (const part of parts) {
            const dueDate = formatDateYmd(y, m, part.day);
            const status: "previsto" | "pendente" =
              serial === currentMonthSerial ? "pendente" : "previsto";

            allRowsToInsert.push({
              clientId: contract.clientId,
              projectId: contract.projectId,
              recurringPaymentId: contract.id,
              description: `Mensalidade ${baseRefMonth} (${part.idx}/2) — ${contract.projectName}`,
              entryType: "recorrente",
              referenceMonth: `${baseRefMonth}-p${part.idx}`,
              amount: part.amount.toFixed(2),
              dueDate,
              status,
              paymentMethod: contract.paymentMethod,
            });
          }
        } else {
          const dueDate = formatDateYmd(y, m, billingDays[0]);
          const status: "previsto" | "pendente" =
            serial === currentMonthSerial ? "pendente" : "previsto";

          allRowsToInsert.push({
            clientId: contract.clientId,
            projectId: contract.projectId,
            recurringPaymentId: contract.id,
            description: `Mensalidade ${baseRefMonth} — ${contract.projectName}`,
            entryType: "recorrente",
            referenceMonth: baseRefMonth,
            amount: fee.toFixed(2),
            dueDate,
            status,
            paymentMethod: contract.paymentMethod,
          });
        }
      }
    }

    const ops: Promise<unknown>[] = [];

    if (allRowsToInsert.length > 0) {
      ops.push(
        db
          .insert(financialEntries)
          .values(allRowsToInsert)
          .onConflictDoNothing({
            target: [
              financialEntries.recurringPaymentId,
              financialEntries.referenceMonth,
            ],
          })
      );
    }

    // Só promove "previsto" vencido para "atrasado", respeitando quem alterou manualmente para "pendente"
    ops.push(
      db
        .update(financialEntries)
        .set({ status: "atrasado", updatedAt: new Date() })
        .where(
          and(
            eq(financialEntries.status, "previsto"),
            lt(financialEntries.dueDate, todayYmd)
          )
        )
    );

    await Promise.all(ops);

    globalForFinanceSync.valemindFinanceSyncAt = Date.now();
    globalForFinanceSync.valemindFinanceSyncDay = todayYmd;
  })();

  globalForFinanceSync.valemindFinanceSyncPromise = run;
  try {
    await run;
  } finally {
    if (globalForFinanceSync.valemindFinanceSyncPromise === run) {
      globalForFinanceSync.valemindFinanceSyncPromise = null;
    }
  }
}
