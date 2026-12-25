import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, doctorProfiles } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { ensureDefaultTemplateForUser } from "@/lib/defaults/default-template";

const profileUpdateSchema = z.object({
  crm: z.string().trim().max(40).default(""),
  assinaturaExtenso: z.string().trim().max(200).default(""),
  equipePadrao: z.record(z.string(), z.string().optional()).default({}),
  customPresets: z
    .record(z.string(), z.union([z.string(), z.array(z.string())]))
    .default({}),
  snippetsPersonalizados: z
    .array(
      z.object({
        id: z.string().min(1),
        titulo: z.string().trim().min(1),
        nome_dose: z.string().trim().min(1),
        complemento: z.string().trim().optional().default(""),
        posologia: z.string().trim().min(1),
      })
    )
    .default([]),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    await ensureDefaultTemplateForUser(user.userId);
    const db = getDb();
    const rows = await db
      .select()
      .from(doctorProfiles)
      .where(eq(doctorProfiles.userId, user.userId))
      .limit(1);

    if (!rows[0]) {
      return NextResponse.json({
        profile: {
          crm: "",
          assinaturaExtenso: user.name || "",
          equipePadrao: {},
          customPresets: {},
          snippetsPersonalizados: [],
        },
      });
    }

    return NextResponse.json({ profile: rows[0] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json();
    const parsed = profileUpdateSchema.parse(body);

    const normalizedCustomPresets: Record<string, string[]> = {};
    for (const [key, rawVal] of Object.entries(parsed.customPresets)) {
      const cleanKey = key.trim();
      if (!cleanKey) continue;
      const values = Array.isArray(rawVal) ? rawVal : [rawVal];
      const unique = Array.from(
        new Set(values.map((v) => v.trim()).filter(Boolean))
      );
      if (unique.length > 0) {
        normalizedCustomPresets[cleanKey] = unique;
      }
    }

    const db = getDb();
    const existing = await db
      .select({ id: doctorProfiles.id })
      .from(doctorProfiles)
      .where(eq(doctorProfiles.userId, user.userId))
      .limit(1);

    if (existing[0]) {
      const updated = await db
        .update(doctorProfiles)
        .set({
          crm: parsed.crm,
          assinaturaExtenso: parsed.assinaturaExtenso,
          equipePadrao: parsed.equipePadrao,
          customPresets: normalizedCustomPresets,
          snippetsPersonalizados: parsed.snippetsPersonalizados,
          updatedAt: new Date(),
        })
        .where(eq(doctorProfiles.userId, user.userId))
        .returning();

      return NextResponse.json({ profile: updated[0] });
    }

    const inserted = await db
      .insert(doctorProfiles)
      .values({
        userId: user.userId,
        crm: parsed.crm,
        assinaturaExtenso: parsed.assinaturaExtenso,
        equipePadrao: parsed.equipePadrao,
        customPresets: normalizedCustomPresets,
        snippetsPersonalizados: parsed.snippetsPersonalizados,
      })
      .returning();

    return NextResponse.json({ profile: inserted[0] });
  } catch (error) {
    return handleApiError(error);
  }
}
