import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, prontuarios, templates } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const db = getDb();

    const linked = await db
      .select({ id: prontuarios.id })
      .from(prontuarios)
      .where(and(eq(prontuarios.templateId, id), eq(prontuarios.userId, user.userId)))
      .limit(1);

    if (linked[0]) {
      return NextResponse.json(
        {
          error:
            "Este modelo já possui prontuários salvos. Envie uma nova versão dele em vez de excluí-lo para preservar o histórico.",
        },
        { status: 409 }
      );
    }

    const deleted = await db
      .delete(templates)
      .where(and(eq(templates.id, id), eq(templates.userId, user.userId)))
      .returning({ id: templates.id });

    if (!deleted[0]) {
      return NextResponse.json({ error: "Modelo não encontrado." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
