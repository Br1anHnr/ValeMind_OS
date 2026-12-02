import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/password";
import { createApiToken } from "@/lib/auth";
import { cliAuthSchema } from "@/lib/validators";
import { parseJsonBody } from "@/lib/api-utils";
import { logActivity } from "@/lib/activity";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(request: Request) {
  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = cliAuthSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const rateKey = `cli:${getClientIp(request)}:${email}`;
  const limit = checkLoginRateLimit(rateKey);

  if (!limit.allowed) {
    return NextResponse.json(
      {
        error:
          "Muitas tentativas inválidas. Aguarde alguns minutos e tente novamente.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (
      !user ||
      !user.active ||
      !verifyPassword(parsed.data.password, user.passwordHash)
    ) {
      recordLoginFailure(rateKey);
      return NextResponse.json(
        { error: "E-mail ou senha inválidos" },
        { status: 401 }
      );
    }

    clearLoginFailures(rateKey);

    const { tokenRecord, plainToken } = await createApiToken({
      userId: user.id,
      name: parsed.data.deviceName,
      accessLevel: parsed.data.accessLevel,
      expiresInDays: parsed.data.expiresInDays,
    });

    await logActivity({
      userId: user.id,
      entityType: "user",
      entityId: user.id,
      action: "cli_token_created",
      description: `Token CLI "${tokenRecord.name}" (${tokenRecord.tokenPrefix}…) emitido via login de terminal.`,
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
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
    console.error("Erro no login CLI:", err);
    return NextResponse.json(
      { error: "Erro interno ao autenticar CLI" },
      { status: 500 }
    );
  }
}
