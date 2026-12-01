import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { strategicPlanningConfig } from "@/db/schema";
import { requireApiUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api-utils";
import {
  computeStrategicData,
  getOrCreatePlanningConfig,
} from "@/lib/strategic";

const mrrMilestoneSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  label: z.string().trim().min(1),
  projected: z.coerce.number().min(0),
  target: z.coerce.number().min(0),
});

const configPatchSchema = z.object({
  year: z.coerce.number().int().min(2024).max(2035).optional().default(2027),
  mrrMilestones: z.array(mrrMilestoneSchema).optional(),
  simulatorDefaults: z
    .object({
      extraNewClients: z.coerce.number().int().min(0).max(500),
      avgSetupTicket: z.coerce.number().min(0),
      avgMonthlyFee: z.coerce.number().min(0),
      monthlyFixedCosts: z.coerce.number().min(0),
      taxRatePct: z.coerce.number().min(0).max(60),
      reserveTargetMonths: z.coerce.number().int().min(1).max(36),
      newClientStartMonth: z.string().regex(/^\d{4}-\d{2}$/).default("2027-03"),
      selectedLeadAssumptions: z
        .record(
          z.string(),
          z.object({
            included: z.boolean(),
            setupValue: z.coerce.number().min(0),
            monthlyFee: z.coerce.number().min(0),
            closeMonth: z.string().regex(/^\d{4}-\d{2}$/),
            recurringStartMonth: z.string().regex(/^\d{4}-\d{2}$/),
          })
        )
        .default({}),
    })
    .optional(),
  commercialTargets: z
    .object({
      monthlyProspects: z.coerce.number().int().min(0),
      monthlyConversations: z.coerce.number().int().min(0),
      monthlyMeetings: z.coerce.number().int().min(0),
      monthlyProposals: z.coerce.number().int().min(0),
      monthlyWins: z.coerce.number().int().min(0),
    })
    .optional(),
  prioritySegments: z.array(z.string().trim().min(1)).optional(),
  priorityRegions: z.array(z.string().trim().min(1)).optional(),
});

export async function GET(request: Request) {
  const authUser = await requireApiUser("dashboard:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = Number(searchParams.get("year") ?? "2027");
  const year =
    Number.isInteger(yearParam) && yearParam >= 2024 && yearParam <= 2035
      ? yearParam
      : 2027;

  const data = await computeStrategicData(year);
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const authUser = await requireApiUser("dashboard:read");
  if (!authUser) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = configPatchSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const existing = await getOrCreatePlanningConfig(d.year);

  const [updated] = await db
    .update(strategicPlanningConfig)
    .set({
      ...(d.mrrMilestones !== undefined ? { mrrMilestones: d.mrrMilestones } : {}),
      ...(d.simulatorDefaults !== undefined
        ? { simulatorDefaults: d.simulatorDefaults }
        : {}),
      ...(d.commercialTargets !== undefined
        ? { commercialTargets: d.commercialTargets }
        : {}),
      ...(d.prioritySegments !== undefined
        ? { prioritySegments: d.prioritySegments }
        : {}),
      ...(d.priorityRegions !== undefined
        ? { priorityRegions: d.priorityRegions }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(strategicPlanningConfig.id, existing.id))
    .returning();

  return NextResponse.json({ config: updated });
}
