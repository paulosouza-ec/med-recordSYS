import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, templates, templateVersions } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; versao: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id, versao } = await context.params;
    const versaoNum = Number(versao);
    if (!Number.isInteger(versaoNum) || versaoNum < 1) {
      return NextResponse.json({ error: "Versão inválida." }, { status: 400 });
    }

    const db = getDb();
    const rows = await db
      .select({
        templateId: templateVersions.templateId,
        versao: templateVersions.versao,
        nomeArquivo: templateVersions.nomeArquivo,
        formato: templateVersions.formato,
        conteudoBase64: templateVersions.conteudoBase64,
        camposSchema: templateVersions.camposSchema,
        temPrescricao: templateVersions.temPrescricao,
        templateNome: templates.nome,
        templateSlug: templates.slug,
      })
      .from(templateVersions)
      .innerJoin(templates, eq(templateVersions.templateId, templates.id))
      .where(
        and(
          eq(templateVersions.templateId, id),
          eq(templateVersions.versao, versaoNum),
          eq(templateVersions.userId, user.userId)
        )
      )
      .limit(1);

    if (!rows[0]) {
      return NextResponse.json(
        { error: "Versão do modelo não encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ version: rows[0] });
  } catch (error) {
    return handleApiError(error);
  }
}
