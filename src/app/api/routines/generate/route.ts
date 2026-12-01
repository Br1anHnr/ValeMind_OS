import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { syncRecurringTaskRoutines } from "@/lib/routines";

export async function POST() {
  const authUser = await requireApiUser("tasks:write");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const generated = await syncRecurringTaskRoutines({ force: true });
  return NextResponse.json({ ok: true, generated });
}
