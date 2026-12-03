import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recurringTaskRoutines, tasks } from "@/db/schema";

const ROUTINE_SYNC_TTL_MS = 5 * 60 * 1000;

const globalForRoutineSync = globalThis as unknown as {
  valemindRoutineSyncAt?: number;
  valemindRoutineSyncDay?: string;
  valemindRoutineSyncPromise?: Promise<number> | null;
};

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    12,
    0,
    0
  );
  const dow = d.getDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d;
}

function getDateForWeekdayInWeek(monday: Date, dayOfWeek: number): Date {
  // dayOfWeek: 1=Mon..6=Sat, 0=Sun
  const offset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const d = new Date(monday);
  d.setDate(monday.getDate() + offset);
  return d;
}

/**
 * Gera automaticamente as tarefas das rotinas recorrentes ativas para
 * a semana atual (e próxima) e mês atual de forma 100% idempotente
 * usando `tasks.occurrenceKey` único (sem duplicações).
 */
export async function syncRecurringTaskRoutines(options?: {
  force?: boolean;
}): Promise<number> {
  const now = new Date();
  const todayYmd = formatYmd(now);
  const nowMs = Date.now();

  if (
    !options?.force &&
    globalForRoutineSync.valemindRoutineSyncDay === todayYmd &&
    globalForRoutineSync.valemindRoutineSyncAt &&
    nowMs - globalForRoutineSync.valemindRoutineSyncAt < ROUTINE_SYNC_TTL_MS
  ) {
    return 0;
  }

  if (globalForRoutineSync.valemindRoutineSyncPromise && !options?.force) {
    return globalForRoutineSync.valemindRoutineSyncPromise;
  }

  const run = (async () => {
    const activeRoutines = await db
      .select()
      .from(recurringTaskRoutines)
      .where(eq(recurringTaskRoutines.active, true));

    if (activeRoutines.length === 0) {
      globalForRoutineSync.valemindRoutineSyncAt = Date.now();
      globalForRoutineSync.valemindRoutineSyncDay = todayYmd;
      return 0;
    }

    const thisMonday = getMondayOfWeek(now);
    const nextMonday = new Date(thisMonday);
    nextMonday.setDate(thisMonday.getDate() + 7);

    const rowsToInsert: (typeof tasks.$inferInsert)[] = [];

    for (const routine of activeRoutines) {
      if (routine.frequency === "semanal") {
        const targetDow = routine.dayOfWeek ?? 1;
        // Gera apenas 1 ocorrência (a próxima da semana atual ou, se já passou, da semana seguinte)
        const thisWeekDate = getDateForWeekdayInWeek(thisMonday, targetDow);
        const thisWeekYmd = formatYmd(thisWeekDate);
        const chosenMonday = thisWeekYmd >= todayYmd ? thisMonday : nextMonday;
        const occDate = getDateForWeekdayInWeek(chosenMonday, targetDow);
        const occYmd = formatYmd(occDate);
        const weekKey = formatYmd(chosenMonday);
        rowsToInsert.push({
          title: routine.title,
          description: routine.description,
          category: routine.category,
          priority: routine.priority,
          assigneeId: routine.assigneeId,
          strategicGoalId: routine.strategicGoalId,
          routineId: routine.id,
          dueDate: occYmd,
          status: "a_fazer",
          occurrenceKey: `routine:${routine.id}:w:${weekKey}`,
        });
      } else {
        // Mensal: gera apenas 1 ocorrência (mês atual se ainda não passou; senão próximo mês)
        const dayOfMonth = Math.min(Math.max(1, routine.dayOfMonth ?? 1), 28);
        const thisMonthTarget = new Date(
          now.getFullYear(),
          now.getMonth(),
          dayOfMonth,
          12,
          0,
          0
        );
        const thisMonthYmd = formatYmd(thisMonthTarget);
        const target =
          thisMonthYmd >= todayYmd
            ? thisMonthTarget
            : new Date(
                now.getFullYear(),
                now.getMonth() + 1,
                dayOfMonth,
                12,
                0,
                0
              );
        const ym = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
        const occYmd = formatYmd(target);
        rowsToInsert.push({
          title: routine.title,
          description: routine.description,
          category: routine.category,
          priority: routine.priority,
          assigneeId: routine.assigneeId,
          strategicGoalId: routine.strategicGoalId,
          routineId: routine.id,
          dueDate: occYmd,
          status: "a_fazer",
          occurrenceKey: `routine:${routine.id}:m:${ym}`,
        });
      }
    }

    let insertedCount = 0;
    if (rowsToInsert.length > 0) {
      const inserted = await db
        .insert(tasks)
        .values(rowsToInsert)
        .onConflictDoNothing({ target: tasks.occurrenceKey })
        .returning({ id: tasks.id });
      insertedCount = inserted.length;
    }

    globalForRoutineSync.valemindRoutineSyncAt = Date.now();
    globalForRoutineSync.valemindRoutineSyncDay = todayYmd;
    return insertedCount;
  })();

  globalForRoutineSync.valemindRoutineSyncPromise = run;
  try {
    return await run;
  } finally {
    if (globalForRoutineSync.valemindRoutineSyncPromise === run) {
      globalForRoutineSync.valemindRoutineSyncPromise = null;
    }
  }
}
