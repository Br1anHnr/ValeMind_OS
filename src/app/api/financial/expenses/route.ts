import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { financialExpenses, projects } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { financialExpenseSchema } from "@/lib/validators";
import { parseNumericInput } from "@/lib/format";
import { parseJsonBody } from "@/lib/api-utils";
import { logActivity } from "@/lib/activity";

export async function GET() {
  const authUser = await requireApiUser("financial:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const rows = await db
    .select({
      id: financialExpenses.id,
      description: financialExpenses.description,
      expenseType: financialExpenses.expenseType,
      category: financialExpenses.category,
      projectId: financialExpenses.projectId,
      projectName: projects.name,
      amount: financialExpenses.amount,
      dueDate: financialExpenses.dueDate,
      paidAt: financialExpenses.paidAt,
      status: financialExpenses.status,
      recurring: financialExpenses.recurring,
      notes: financialExpenses.notes,
      createdAt: financialExpenses.createdAt,
    })
    .from(financialExpenses)
    .leftJoin(projects, eq(financialExpenses.projectId, projects.id))
    .orderBy(asc(financialExpenses.dueDate), desc(financialExpenses.createdAt));

  return NextResponse.json({ expenses: rows });
}

export async function POST(request: Request) {
  const authUser = await requireApiUser("financial:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = financialExpenseSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const amount = parseNumericInput(d.amount);
  if (!amount) {
    return NextResponse.json(
      { error: "Informe um valor válido para a despesa" },
      { status: 400 }
    );
  }

  try {
    const [created] = await db
      .insert(financialExpenses)
      .values({
        description: d.description,
        expenseType: d.expenseType,
        category: d.category,
        projectId: d.projectId ?? null,
        amount,
        dueDate: d.dueDate,
        paidAt:
          d.status === "pago"
            ? d.paidAt || new Date().toISOString().slice(0, 10)
            : d.paidAt || null,
        status: d.status,
        recurring: d.recurring,
        notes: d.notes,
      })
      .returning();

    await logActivity({
      userId: authUser.id,
      entityType: "financial",
      entityId: created.id,
      action: "expense_created",
      description: `Despesa/saída "${created.description}" (${created.expenseType}) registrada: R$ ${created.amount}.`,
    });

    return NextResponse.json({ expense: created }, { status: 201 });
  } catch (err) {
    console.error("Erro ao criar despesa:", err);
    return NextResponse.json(
      { error: "Erro ao registrar despesa" },
      { status: 500 }
    );
  }
}
