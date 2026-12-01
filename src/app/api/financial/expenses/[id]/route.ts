import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { financialExpenses } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";
import { financialExpensePatchSchema } from "@/lib/validators";
import { parseNumericInput } from "@/lib/format";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("financial:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da despesa inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = financialExpensePatchSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const amount =
    d.amount !== undefined ? parseNumericInput(d.amount) ?? undefined : undefined;

  const [updated] = await db
    .update(financialExpenses)
    .set({
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.expenseType !== undefined ? { expenseType: d.expenseType } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.projectId !== undefined ? { projectId: d.projectId } : {}),
      ...(amount !== undefined ? { amount } : {}),
      ...(d.dueDate !== undefined ? { dueDate: d.dueDate } : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.paidAt !== undefined
        ? { paidAt: d.paidAt || null }
        : d.status === "pago"
          ? { paidAt: new Date().toISOString().slice(0, 10) }
          : {}),
      ...(d.recurring !== undefined ? { recurring: d.recurring } : {}),
      ...(d.notes !== undefined ? { notes: d.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(financialExpenses.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Despesa não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ expense: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("financial:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da despesa inválido");

  const [deleted] = await db
    .delete(financialExpenses)
    .where(eq(financialExpenses.id, id))
    .returning({ id: financialExpenses.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Despesa não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
