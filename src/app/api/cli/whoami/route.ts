import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/lib/auth";

export async function GET() {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  return NextResponse.json(
    {
      apiVersion: "1.0.0",
      serverTime: new Date().toISOString(),
      authMethod: ctx.authMethod,
      user: {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.user.role,
      },
      token: ctx.token,
    },
    {
      headers: {
        "Cache-Control": "no-store, private",
      },
    }
  );
}
