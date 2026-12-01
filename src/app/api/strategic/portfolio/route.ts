import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { strategicPortfolio } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import { strategicPortfolioSchema } from "@/lib/validators";

export async function GET() {
  const authUser = await requireApiUser("dashboard:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const items = await db
    .select()
    .from(strategicPortfolio)
    .orderBy(asc(strategicPortfolio.sortOrder), asc(strategicPortfolio.name));

  return NextResponse.json({ portfolio: items });
}

export async function POST(request: Request) {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = strategicPortfolioSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const slug =
    d.name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") +
    "-" +
    Date.now().toString(36).slice(-4);

  const [created] = await db
    .insert(strategicPortfolio)
    .values({
      slug,
      name: d.name,
      description: d.description,
      priority2027: d.priority2027 ?? false,
      reusableProduct: d.reusableProduct ?? false,
      active: d.active ?? true,
      sortOrder: 20,
    })
    .returning();

  return NextResponse.json({ item: created }, { status: 201 });
}
