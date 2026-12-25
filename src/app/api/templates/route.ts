import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { getDb, templates, templateVersions } from "@/db";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { ensureDefaultTemplateForUser } from "@/lib/defaults/default-template";

const fieldSchemaZod = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  occurrences: z.number().int().positive(),
  type: z.enum(["text", "textarea", "date", "number"]),
  required: z.boolean(),
  profileField: z
    .enum([
      "",
      "crm",
      "assinatura_extenso",
      "cirurgiao",
      "auxiliar_1",
      "auxiliar_2",
      "anestesista",
    ])
    .optional(),
});

const uploadTemplateSchema = z.object({
  templateId: z.string().uuid().optional(),
  nome: z.string().trim().min(2, "Informe o nome do modelo").max(120),
  categoria: z.string().trim().min(1).max(60).default("geral"),
  formato: z.enum(["odt", "docx"]).default("odt"),
  nomeArquivo: z.string().trim().min(1),
  conteudoBase64: z.string().min(10, "Conteúdo do arquivo inválido"),
  camposSchema: z.array(fieldSchemaZod),
  temPrescricao: z.boolean().default(false),
});

function toSlug(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "MODELO"
  );
}

export async function GET() {
  try {
    const user = await requireSessionUser();
    await ensureDefaultTemplateForUser(user.userId);
    const db = getDb();

    const userTemplates = await db
      .select()
      .from(templates)
      .where(eq(templates.userId, user.userId))
      .orderBy(desc(templates.updatedAt));

    const versions = await db
      .select({
        id: templateVersions.id,
        templateId: templateVersions.templateId,
        versao: templateVersions.versao,
        nomeArquivo: templateVersions.nomeArquivo,
        formato: templateVersions.formato,
        camposSchema: templateVersions.camposSchema,
        temPrescricao: templateVersions.temPrescricao,
        createdAt: templateVersions.createdAt,
      })
      .from(templateVersions)
      .where(eq(templateVersions.userId, user.userId))
      .orderBy(desc(templateVersions.versao));

    const versionByTemplate = new Map<string, (typeof versions)[number]>();
    for (const v of versions) {
      if (!versionByTemplate.has(v.templateId)) {
        versionByTemplate.set(v.templateId, v);
      }
    }

    const result = userTemplates.map((t) => {
      const latest = versionByTemplate.get(t.id);
      return {
        ...t,
        latestVersion: latest || null,
      };
    });

    return NextResponse.json({ templates: result });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json();
    const parsed = uploadTemplateSchema.parse(body);

    const db = getDb();

    // Update existing template with a new version (RF01 versioning)
    if (parsed.templateId) {
      const existingRows = await db
        .select()
        .from(templates)
        .where(
          and(eq(templates.id, parsed.templateId), eq(templates.userId, user.userId))
        )
        .limit(1);

      const existing = existingRows[0];
      if (!existing) {
        return NextResponse.json(
          { error: "Modelo não encontrado." },
          { status: 404 }
        );
      }

      const nextVersion = existing.versaoAtual + 1;
      await db
        .update(templates)
        .set({
          nome: parsed.nome,
          slug: toSlug(parsed.nome),
          categoria: parsed.categoria,
          versaoAtual: nextVersion,
          formato: parsed.formato,
          updatedAt: new Date(),
        })
        .where(and(eq(templates.id, existing.id), eq(templates.userId, user.userId)));

      const insertedVersion = await db
        .insert(templateVersions)
        .values({
          templateId: existing.id,
          userId: user.userId,
          versao: nextVersion,
          nomeArquivo: parsed.nomeArquivo,
          formato: parsed.formato,
          conteudoBase64: parsed.conteudoBase64,
          camposSchema: parsed.camposSchema,
          temPrescricao: parsed.temPrescricao,
        })
        .returning();

      return NextResponse.json(
        {
          templateId: existing.id,
          versao: nextVersion,
          version: insertedVersion[0],
        },
        { status: 201 }
      );
    }

    // Create a brand new template + version 1
    const insertedTemplate = await db
      .insert(templates)
      .values({
        userId: user.userId,
        nome: parsed.nome,
        slug: toSlug(parsed.nome),
        categoria: parsed.categoria,
        versaoAtual: 1,
        formato: parsed.formato,
      })
      .returning();

    const tpl = insertedTemplate[0];

    const insertedVersion = await db
      .insert(templateVersions)
      .values({
        templateId: tpl.id,
        userId: user.userId,
        versao: 1,
        nomeArquivo: parsed.nomeArquivo,
        formato: parsed.formato,
        conteudoBase64: parsed.conteudoBase64,
        camposSchema: parsed.camposSchema,
        temPrescricao: parsed.temPrescricao,
      })
      .returning();

    return NextResponse.json(
      {
        template: {
          ...tpl,
          latestVersion: insertedVersion[0],
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
