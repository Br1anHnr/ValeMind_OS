import { NextResponse } from "next/server";
import { db } from "@/db";
import { strategicGoals } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import { strategicGoalSchema } from "@/lib/validators";
import { parseNumericInput } from "@/lib/format";
import { logActivity } from "@/lib/activity";

export async function POST(request: Request) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = strategicGoalSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  try {
    const d = parsed.data;
    const [created] = await db
      .insert(strategicGoals)
      .values({
        title: d.title,
        description: d.description,
        year: d.year,
        periodType: d.periodType,
        quarter: d.quarter,
        month: d.month,
        category: d.category,
        metricKey: d.metricKey,
        unit: d.unit,
        targetValue: parseNumericInput(d.targetValue) ?? "0.00",
        currentValue: parseNumericInput(d.currentValue) ?? "0.00",
        status: d.status,
        ownerId: d.ownerId ?? null,
        sortOrder: d.sortOrder ?? 50,
      })
      .returning();

    await logActivity({
      userId: authUser.id,
      entityType: "system",
      entityId: created.id,
      action: "strategic_goal_created",
      description: `Meta estratégica "${created.title}" (${created.periodType}) criada para ${created.year}.`,
    });

    return NextResponse.json({ goal: created }, { status: 201 });
  } catch (err) {
    console.error("Erro ao criar meta estratégica:", err);
    return NextResponse.json(
      { error: "Erro ao criar meta estratégica" },
      { status: 500 }
    );
  }
}
