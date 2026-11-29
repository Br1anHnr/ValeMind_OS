import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, leads, meetings, projects, users } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { meetingPatchSchema } from "@/lib/validators";
import { sanitizeRichHtml } from "@/lib/sanitize-html";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";

async function loadMeetingById(id: string) {
  const [row] = await db
    .select({
      id: meetings.id,
      title: meetings.title,
      meetingDate: meetings.meetingDate,
      meetingType: meetings.meetingType,
      template: meetings.template,
      leadId: meetings.leadId,
      leadCompany: leads.company,
      clientId: meetings.clientId,
      clientCompany: clients.company,
      projectId: meetings.projectId,
      projectName: projects.name,
      participants: meetings.participants,
      content: meetings.content,
      topicsDiscussed: meetings.topicsDiscussed,
      decisions: meetings.decisions,
      nextActions: meetings.nextActions,
      responsibles: meetings.responsibles,
      dueDate: meetings.dueDate,
      externalUrl: meetings.externalUrl,
      notes: meetings.notes,
      createdById: meetings.createdById,
      createdByName: users.name,
      createdAt: meetings.createdAt,
      updatedAt: meetings.updatedAt,
    })
    .from(meetings)
    .leftJoin(leads, eq(meetings.leadId, leads.id))
    .leftJoin(clients, eq(meetings.clientId, clients.id))
    .leftJoin(projects, eq(meetings.projectId, projects.id))
    .leftJoin(users, eq(meetings.createdById, users.id))
    .where(eq(meetings.id, id))
    .limit(1);

  return row ?? null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("meetings:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da reunião inválido");

  const meeting = await loadMeetingById(id);
  if (!meeting) {
    return NextResponse.json(
      { error: "Reunião não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ meeting });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("meetings:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da reunião inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const parsed = meetingPatchSchema.safeParse(parsedBody.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let resolvedClientId = d.clientId;
    if (d.projectId && resolvedClientId === undefined) {
      const [proj] = await db
        .select({ clientId: projects.clientId })
        .from(projects)
        .where(eq(projects.id, d.projectId))
        .limit(1);
      if (proj) resolvedClientId = proj.clientId;
    }

    const [updated] = await db
      .update(meetings)
      .set({
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.meetingDate !== undefined
          ? {
              meetingDate: new Date(
                d.meetingDate.length === 10
                  ? `${d.meetingDate}T12:00:00`
                  : d.meetingDate
              ),
            }
          : {}),
        ...(d.meetingType !== undefined ? { meetingType: d.meetingType } : {}),
        ...(d.template !== undefined ? { template: d.template } : {}),
        ...(d.leadId !== undefined ? { leadId: d.leadId } : {}),
        ...(resolvedClientId !== undefined
          ? { clientId: resolvedClientId }
          : {}),
        ...(d.projectId !== undefined ? { projectId: d.projectId } : {}),
        ...(d.participants !== undefined
          ? { participants: d.participants }
          : {}),
        ...(d.content !== undefined
          ? { content: sanitizeRichHtml(d.content) }
          : {}),
        ...(d.topicsDiscussed !== undefined
          ? { topicsDiscussed: d.topicsDiscussed }
          : {}),
        ...(d.decisions !== undefined ? { decisions: d.decisions } : {}),
        ...(d.nextActions !== undefined ? { nextActions: d.nextActions } : {}),
        ...(d.responsibles !== undefined
          ? { responsibles: d.responsibles }
          : {}),
        ...(d.dueDate !== undefined ? { dueDate: d.dueDate || null } : {}),
        ...(d.externalUrl !== undefined ? { externalUrl: d.externalUrl } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(meetings.id, id))
      .returning({ id: meetings.id });

    if (!updated) {
      return NextResponse.json(
        { error: "Reunião não encontrada" },
        { status: 404 }
      );
    }

    const enriched = await loadMeetingById(id);
    return NextResponse.json({ meeting: enriched });
  } catch (err) {
    console.error("Erro ao atualizar reunião:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar reunião" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("meetings:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID da reunião inválido");
  const [deleted] = await db
    .delete(meetings)
    .where(eq(meetings.id, id))
    .returning({ id: meetings.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Reunião não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
