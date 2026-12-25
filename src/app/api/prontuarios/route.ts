import { NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, lte, sql, SQL } from "drizzle-orm";
import { getDb, prontuarios, templates, templateVersions } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { prontuarioFormSchema, toIsoDateOrNull } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(request.url);

    const nomePct = searchParams.get("nome_pct")?.trim() || "";
    const registro = searchParams.get("registro")?.trim() || "";
    const templateId = searchParams.get("templateId")?.trim() || "";
    const dataInicio = searchParams.get("dataInicio")?.trim() || "";
    const dataFim = searchParams.get("dataFim")?.trim() || "";
    const camposFilterRaw = searchParams.get("camposFilter")?.trim() || "";

    const conditions: SQL[] = [eq(prontuarios.userId, user.userId)];

    if (nomePct) {
      conditions.push(ilike(prontuarios.nomePct, `%${nomePct}%`));
    }
    if (registro) {
      conditions.push(ilike(prontuarios.registro, `%${registro}%`));
    }
    if (templateId) {
      conditions.push(eq(prontuarios.templateId, templateId));
    }
    if (dataInicio) {
      conditions.push(gte(prontuarios.createdAt, new Date(`${dataInicio}T00:00:00.000Z`)));
    }
    if (dataFim) {
      conditions.push(lte(prontuarios.createdAt, new Date(`${dataFim}T23:59:59.999Z`)));
    }
    if (camposFilterRaw) {
      try {
        const parsedFilters = JSON.parse(camposFilterRaw) as Array<{
          key?: string;
          value?: string;
        }>;
        if (Array.isArray(parsedFilters)) {
          for (const f of parsedFilters) {
            const k = typeof f.key === "string" ? f.key.trim() : "";
            const v = typeof f.value === "string" ? f.value.trim() : "";
            if (k && v && /^[a-zA-Z0-9_.\-]+$/.test(k)) {
              conditions.push(
                sql`${prontuarios.dadosJson}->'campos'->>${k} ILIKE ${`%${v}%`}`
              );
            }
          }
        }
      } catch {
        // Ignore malformed camposFilter JSON
      }
    }

    const db = getDb();
    const rows = await db
      .select({
        id: prontuarios.id,
        templateId: prontuarios.templateId,
        templateVersao: prontuarios.templateVersao,
        templateNome: templates.nome,
        templateSlug: templates.slug,
        nomePct: prontuarios.nomePct,
        registro: prontuarios.registro,
        dataAdmissao: prontuarios.dataAdmissao,
        dataAlta: prontuarios.dataAlta,
        dadosJson: prontuarios.dadosJson,
        createdAt: prontuarios.createdAt,
        updatedAt: prontuarios.updatedAt,
      })
      .from(prontuarios)
      .innerJoin(templates, eq(prontuarios.templateId, templates.id))
      .where(and(...conditions))
      .orderBy(desc(prontuarios.updatedAt))
      .limit(100);

    return NextResponse.json({ prontuarios: rows });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json();
    const parsed = prontuarioFormSchema.parse(body);

    const db = getDb();

    // Verify template version ownership
    const tplVer = await db
      .select({ id: templateVersions.id })
      .from(templateVersions)
      .where(
        and(
          eq(templateVersions.templateId, parsed.templateId),
          eq(templateVersions.versao, parsed.templateVersao),
          eq(templateVersions.userId, user.userId)
        )
      )
      .limit(1);

    if (!tplVer[0]) {
      return NextResponse.json(
        { error: "Modelo ou versão não encontrada para este usuário." },
        { status: 404 }
      );
    }

    const nomePct = (parsed.campos.nome_pct || "SEM NOME").trim();
    const registro = (parsed.campos.registro || "SEM REGISTRO").trim();
    const dataAdmissao = toIsoDateOrNull(
      parsed.campos.data_admissao ?? parsed.campos.admissao
    );
    const dataAlta = toIsoDateOrNull(parsed.campos.data_alta ?? parsed.campos.alta);

    const inserted = await db
      .insert(prontuarios)
      .values({
        userId: user.userId,
        templateId: parsed.templateId,
        templateVersao: parsed.templateVersao,
        nomePct,
        registro,
        dataAdmissao,
        dataAlta,
        dadosJson: {
          campos: parsed.campos,
          medicamentos_oral: parsed.medicamentos_oral,
          normalizar_caixa_alta: parsed.normalizar_caixa_alta,
        },
      })
      .returning();

    return NextResponse.json({ prontuario: inserted[0] }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
