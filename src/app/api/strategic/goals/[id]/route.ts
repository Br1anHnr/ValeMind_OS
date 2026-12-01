import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { strategicGoals } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";
import { strategicGoalPatchSchema } from "@/lib/validators";
import { parseNumericInput } from "@/lib/format";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da meta inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = strategicGoalPatchSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [updated] = await db
    .update(strategicGoals)
    .set({
      ...(d.title !== undefined ? { title: d.title } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.year !== undefined ? { year: d.year } : {}),
      ...(d.periodType !== undefined ? { periodType: d.periodType } : {}),
      ...(d.quarter !== undefined ? { quarter: d.quarter } : {}),
      ...(d.month !== undefined ? { month: d.month } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.metricKey !== undefined ? { metricKey: d.metricKey } : {}),
      ...(d.unit !== undefined ? { unit: d.unit } : {}),
      ...(d.targetValue !== undefined
        ? { targetValue: parseNumericInput(d.targetValue) ?? "0.00" }
        : {}),
      ...(d.currentValue !== undefined
        ? { currentValue: parseNumericInput(d.currentValue) ?? "0.00" }
        : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.ownerId !== undefined ? { ownerId: d.ownerId } : {}),
      ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
      updatedAt: new Date(),
    })
    .where(eq(strategicGoals.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Meta não encontrada" }, { status: 404 });
  }

  return NextResponse.json({ goal: updated });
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
  if (!isValidUuid(id)) return invalidIdResponse("ID da meta inválido");

  const [deleted] = await db
    .delete(strategicGoals)
    .where(eq(strategicGoals.id, id))
    .returning({ id: strategicGoals.id });

  if (!deleted) {
    return NextResponse.json({ error: "Meta não encontrada" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
