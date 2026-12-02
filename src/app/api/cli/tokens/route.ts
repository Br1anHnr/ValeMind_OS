import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { apiTokens } from "@/db/schema";
import { createApiToken, getCurrentAuthContext } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import { createApiTokenSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export async function GET() {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const rows = await db
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      tokenPrefix: apiTokens.tokenPrefix,
      accessLevel: apiTokens.accessLevel,
      lastUsedAt: apiTokens.lastUsedAt,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .where(eq(apiTokens.userId, ctx.user.id))
    .orderBy(desc(apiTokens.createdAt));

  return NextResponse.json(
    { tokens: rows },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}

export async function POST(request: Request) {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  if (
    ctx.authMethod === "api_token" &&
    ctx.token?.accessLevel === "read_only"
  ) {
    return NextResponse.json(
      { error: "Tokens somente leitura não podem criar novos tokens" },
      { status: 403 }
    );
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = createApiTokenSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  try {
    const { tokenRecord, plainToken } = await createApiToken({
      userId: ctx.user.id,
      name: parsed.data.name,
      accessLevel: parsed.data.accessLevel,
      expiresInDays: parsed.data.expiresInDays,
    });

    await logActivity({
      userId: ctx.user.id,
      entityType: "user",
      entityId: ctx.user.id,
      action: "cli_token_created",
      description: `Token de API/CLI "${tokenRecord.name}" (${tokenRecord.tokenPrefix}…) criado.`,
    });

    return NextResponse.json(
      {
        token: plainToken,
        tokenMeta: tokenRecord,
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
      }
    );
  } catch (err) {
    console.error("Erro ao gerar token de API:", err);
    return NextResponse.json(
      { error: "Erro ao gerar token de API" },
      { status: 500 }
    );
  }
}
