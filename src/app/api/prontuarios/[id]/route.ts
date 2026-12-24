import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, prontuarios, templates, templateVersions } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { prontuarioFormSchema, toIsoDateOrNull } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const db = getDb();

    const rows = await db
      .select({
        id: prontuarios.id,
        templateId: prontuarios.templateId,
        templateVersao: prontuarios.templateVersao,
        nomePct: prontuarios.nomePct,
        registro: prontuarios.registro,
        dataAdmissao: prontuarios.dataAdmissao,
        dataAlta: prontuarios.dataAlta,
        dadosJson: prontuarios.dadosJson,
        createdAt: prontuarios.createdAt,
        updatedAt: prontuarios.updatedAt,
        templateNome: templates.nome,
        templateSlug: templates.slug,
        conteudoBase64: templateVersions.conteudoBase64,
        camposSchema: templateVersions.camposSchema,
        temPrescricao: templateVersions.temPrescricao,
        nomeArquivo: templateVersions.nomeArquivo,
      })
      .from(prontuarios)
      .innerJoin(templates, eq(prontuarios.templateId, templates.id))
      .innerJoin(
        templateVersions,
        and(
          eq(templateVersions.templateId, prontuarios.templateId),
          eq(templateVersions.versao, prontuarios.templateVersao)
        )
      )
      .where(and(eq(prontuarios.id, id), eq(prontuarios.userId, user.userId)))
      .limit(1);

    if (!rows[0]) {
      return NextResponse.json(
        { error: "Prontuário não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ prontuario: rows[0] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = prontuarioFormSchema.parse(body);

    const nomePct = (parsed.campos.nome_pct || "SEM NOME").trim();
    const registro = (parsed.campos.registro || "SEM REGISTRO").trim();
    const dataAdmissao = toIsoDateOrNull(
      parsed.campos.data_admissao ?? parsed.campos.admissao
    );
    const dataAlta = toIsoDateOrNull(parsed.campos.data_alta ?? parsed.campos.alta);

    const db = getDb();
    const updated = await db
      .update(prontuarios)
      .set({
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
        updatedAt: new Date(),
      })
      .where(and(eq(prontuarios.id, id), eq(prontuarios.userId, user.userId)))
      .returning();

    if (!updated[0]) {
      return NextResponse.json(
        { error: "Prontuário não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ prontuario: updated[0] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const db = getDb();

    const deleted = await db
      .delete(prontuarios)
      .where(and(eq(prontuarios.id, id), eq(prontuarios.userId, user.userId)))
      .returning({ id: prontuarios.id });

    if (!deleted[0]) {
      return NextResponse.json(
        { error: "Prontuário não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
