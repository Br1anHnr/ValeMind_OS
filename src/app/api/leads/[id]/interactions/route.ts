import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { leadInteractions, leads, users } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";
import { leadInteractionSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("leads:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID do lead inválido");

  const items = await db
    .select({
      id: leadInteractions.id,
      leadId: leadInteractions.leadId,
      channel: leadInteractions.channel,
      summary: leadInteractions.summary,
      nextStep: leadInteractions.nextStep,
      interactionDate: leadInteractions.interactionDate,
      userName: users.name,
      createdAt: leadInteractions.createdAt,
    })
    .from(leadInteractions)
    .leftJoin(users, eq(leadInteractions.userId, users.id))
    .where(eq(leadInteractions.leadId, id))
    .orderBy(desc(leadInteractions.interactionDate), desc(leadInteractions.createdAt));

  return NextResponse.json({ interactions: items });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("leads:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID do lead inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = leadInteractionSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const [lead] = await db
    .select({ id: leads.id, company: leads.company })
    .from(leads)
    .where(eq(leads.id, id))
    .limit(1);

  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado" }, { status: 404 });
  }

  const d = parsed.data;
  const dateObj = d.interactionDate
    ? new Date(
        d.interactionDate.length === 10
          ? `${d.interactionDate}T12:00:00`
          : d.interactionDate
      )
    : new Date();

  const [created] = await db
    .insert(leadInteractions)
    .values({
      leadId: id,
      userId: authUser.id,
      channel: d.channel,
      summary: d.summary,
      nextStep: d.nextStep,
      interactionDate: Number.isNaN(dateObj.getTime()) ? new Date() : dateObj,
    })
    .returning();

  // Atualiza último contato e próxima ação no lead
  await db
    .update(leads)
    .set({
      lastContactAt: created.interactionDate,
      ...(d.nextStep ? { nextAction: d.nextStep } : {}),
      updatedAt: new Date(),
    })
    .where(eq(leads.id, id));

  await logActivity({
    userId: authUser.id,
    entityType: "lead",
    entityId: id,
    action: "lead_interaction_logged",
    description: `Interação (${created.channel}) registrada com "${lead.company}": ${created.summary.slice(0, 120)}`,
  });

  return NextResponse.json({ interaction: created }, { status: 201 });
}
