import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  recurringTaskRoutines,
  strategicGoals,
  users,
} from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import { recurringRoutineSchema } from "@/lib/validators";
import { syncRecurringTaskRoutines } from "@/lib/routines";

export async function GET() {
  const authUser = await requireApiUser("tasks:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const rows = await db
    .select({
      id: recurringTaskRoutines.id,
      code: recurringTaskRoutines.code,
      title: recurringTaskRoutines.title,
      description: recurringTaskRoutines.description,
      category: recurringTaskRoutines.category,
      priority: recurringTaskRoutines.priority,
      frequency: recurringTaskRoutines.frequency,
      dayOfWeek: recurringTaskRoutines.dayOfWeek,
      dayOfMonth: recurringTaskRoutines.dayOfMonth,
      assigneeId: recurringTaskRoutines.assigneeId,
      assigneeName: users.name,
      strategicGoalId: recurringTaskRoutines.strategicGoalId,
      strategicGoalTitle: strategicGoals.title,
      active: recurringTaskRoutines.active,
      createdAt: recurringTaskRoutines.createdAt,
    })
    .from(recurringTaskRoutines)
    .leftJoin(users, eq(recurringTaskRoutines.assigneeId, users.id))
    .leftJoin(
      strategicGoals,
      eq(recurringTaskRoutines.strategicGoalId, strategicGoals.id)
    )
    .orderBy(asc(recurringTaskRoutines.frequency), asc(recurringTaskRoutines.dayOfWeek));

  return NextResponse.json({ routines: rows });
}

export async function POST(request: Request) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = recurringRoutineSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [created] = await db
    .insert(recurringTaskRoutines)
    .values({
      title: d.title,
      description: d.description,
      category: d.category,
      priority: d.priority,
      frequency: d.frequency,
      dayOfWeek: d.frequency === "semanal" ? d.dayOfWeek ?? 1 : null,
      dayOfMonth: d.frequency === "mensal" ? d.dayOfMonth ?? 1 : null,
      assigneeId: d.assigneeId ?? null,
      strategicGoalId: d.strategicGoalId ?? null,
      active: d.active ?? true,
    })
    .returning();

  const generated = await syncRecurringTaskRoutines({ force: true });

  return NextResponse.json({ routine: created, generated }, { status: 201 });
}
