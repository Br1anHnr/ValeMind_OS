import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { strategicPortfolio } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import {
  invalidIdResponse,
  isValidUuid,
  parseJsonBody,
} from "@/lib/api-utils";
import { strategicPortfolioSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidIdResponse("ID do portfólio inválido");

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = strategicPortfolioSchema.partial().safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [updated] = await db
    .update(strategicPortfolio)
    .set({
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.priority2027 !== undefined ? { priority2027: d.priority2027 } : {}),
      ...(d.reusableProduct !== undefined
        ? { reusableProduct: d.reusableProduct }
        : {}),
      ...(d.active !== undefined ? { active: d.active } : {}),
      updatedAt: new Date(),
    })
    .where(eq(strategicPortfolio.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Linha de portfólio não encontrada" },
      { status: 404 }
    );
  }

  return NextResponse.json({ item: updated });
}
