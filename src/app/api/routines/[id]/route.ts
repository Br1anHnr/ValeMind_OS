import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recurringTaskRoutines } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";
import { recurringRoutinePatchSchema } from "@/lib/validators";
import { syncRecurringTaskRoutines } from "@/lib/routines";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da rotina inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = recurringRoutinePatchSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [updated] = await db
    .update(recurringTaskRoutines)
    .set({
      ...(d.title !== undefined ? { title: d.title } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.priority !== undefined ? { priority: d.priority } : {}),
      ...(d.frequency !== undefined ? { frequency: d.frequency } : {}),
      ...(d.dayOfWeek !== undefined ? { dayOfWeek: d.dayOfWeek } : {}),
      ...(d.dayOfMonth !== undefined ? { dayOfMonth: d.dayOfMonth } : {}),
      ...(d.assigneeId !== undefined ? { assigneeId: d.assigneeId } : {}),
      ...(d.strategicGoalId !== undefined
        ? { strategicGoalId: d.strategicGoalId }
        : {}),
      ...(d.active !== undefined ? { active: d.active } : {}),
      updatedAt: new Date(),
    })
    .where(eq(recurringTaskRoutines.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Rotina não encontrada" },
      { status: 404 }
    );
  }

  if (updated.active) {
    await syncRecurringTaskRoutines({ force: true });
  }

  return NextResponse.json({ routine: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da rotina inválido");

  const [deleted] = await db
    .delete(recurringTaskRoutines)
    .where(eq(recurringTaskRoutines.id, id))
    .returning({ id: recurringTaskRoutines.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Rotina não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
