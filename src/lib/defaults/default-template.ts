import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { getDb, doctorProfiles, templates, templateVersions } from "@/db";
import { getDocumentProcessor } from "@/lib/documents";

const DEFAULT_TEMPLATE_SLUG = "ALTA_UROLOGIA";
const DEFAULT_TEMPLATE_NAME = "alta_urologia";
const DEFAULT_TEMPLATE_FILENAME = "alta_urologia.odt";

const DEFAULT_SURGEONS = [
  "FABIO MIRANDA",
  "GEORGE FIGUEIREDO",
  "ANDERSON BRAZ",
  "ANDERSON LOPES",
  "BRUNO ALBUQUERQUE",
  "BRUNO BALIO",
  "YEGOR DANTAS",
  "JARDEL MAGALHÃES",
  "HERON SCHOTS",
  "GUILHERME AMORIM",
  "DANILO LIMA",
  "LARA CANTARELLI",
  "EDUARDO RIBEIRO",
  "PAULO SALES",
  "LEÔNIDAS NOGUEIRA",
  "SÓSTENES RIBEIRO",
  "CARLOS MELO",
  "PEDRO HENRIQUE",
  "NAYRON ARTHUR",
  "JORGE HENRIQUE",
];

const DEFAULT_MEDICOS = [
  "RENATO LEAL / RODOLFO FARIAS",
  "RESIDENTES",
  "RENATO LEAL/ RODOLFO FARIAS + RESIDENTES",
];

const DEFAULT_DIAG_CID10 = ["Z54.0"];

let cachedOdtData: {
  base64: string;
  camposSchema: Awaited<
    ReturnType<ReturnType<typeof getDocumentProcessor>["extractTemplateInfo"]>
  >["fields"];
  temPrescricao: boolean;
} | null = null;

async function getDefaultOdtData() {
  if (cachedOdtData) return cachedOdtData;

  const filePath = path.join(
    process.cwd(),
    "src",
    "lib",
    "defaults",
    "alta_urologia.odt"
  );
  const buffer = fs.readFileSync(filePath);
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  );
  const processor = getDocumentProcessor("odt");
  const inspected = await processor.extractTemplateInfo(arrayBuffer);

  cachedOdtData = {
    base64: buffer.toString("base64"),
    camposSchema: inspected.fields,
    temPrescricao: inspected.hasPrescriptionLoop,
  };
  return cachedOdtData;
}

/**
 * Ensures every user has the default `alta_urologia` template and its
 * default suggestions for `nm_cirurgiao` and `medico`.
 */
export async function ensureDefaultTemplateForUser(userId: string): Promise<void> {
  const db = getDb();

  const existing = await db
    .select({ id: templates.id })
    .from(templates)
    .where(
      and(
        eq(templates.userId, userId),
        eq(templates.slug, DEFAULT_TEMPLATE_SLUG)
      )
    )
    .limit(1);

  const odt = await getDefaultOdtData();
  let templateId = existing[0]?.id;

  if (!templateId) {
    const [createdTemplate] = await db
      .insert(templates)
      .values({
        userId,
        nome: DEFAULT_TEMPLATE_NAME,
        slug: DEFAULT_TEMPLATE_SLUG,
        categoria: "urologia",
        versaoAtual: 1,
        formato: "odt",
      })
      .returning();

    await db.insert(templateVersions).values({
      templateId: createdTemplate.id,
      userId,
      versao: 1,
      nomeArquivo: DEFAULT_TEMPLATE_FILENAME,
      formato: "odt",
      conteudoBase64: odt.base64,
      camposSchema: odt.camposSchema,
      temPrescricao: odt.temPrescricao,
    });

    templateId = createdTemplate.id;
  } else {
    const existingV1 = await db
      .select({
        id: templateVersions.id,
        conteudoBase64: templateVersions.conteudoBase64,
        nomeArquivo: templateVersions.nomeArquivo,
      })
      .from(templateVersions)
      .where(
        and(
          eq(templateVersions.templateId, templateId),
          eq(templateVersions.versao, 1)
        )
      )
      .limit(1);

    if (
      existingV1[0] &&
      existingV1[0].nomeArquivo === DEFAULT_TEMPLATE_FILENAME &&
      existingV1[0].conteudoBase64 !== odt.base64
    ) {
      await db
        .update(templateVersions)
        .set({
          conteudoBase64: odt.base64,
          camposSchema: odt.camposSchema,
          temPrescricao: odt.temPrescricao,
        })
        .where(eq(templateVersions.id, existingV1[0].id));
    }
  }

  const surgeonKey = `${templateId}:nm_cirurgiao`;
  const medicoKey = `${templateId}:medico`;
  const medicoResponsavelKey = `${templateId}:medico_responsavel`;
  const diagCidKey = `${templateId}:diag_cid10`;

  const existingProfile = await db
    .select()
    .from(doctorProfiles)
    .where(eq(doctorProfiles.userId, userId))
    .limit(1);

  if (existingProfile[0]) {
    const currentPresets = existingProfile[0].customPresets || {};
    const needsSurgeon = !currentPresets[surgeonKey];
    const needsMedico = !currentPresets[medicoKey];
    const needsMedicoResp = !currentPresets[medicoResponsavelKey];
    const needsDiagCid = !currentPresets[diagCidKey];

    if (needsSurgeon || needsMedico || needsMedicoResp || needsDiagCid) {
      await db
        .update(doctorProfiles)
        .set({
          customPresets: {
            ...currentPresets,
            ...(needsSurgeon ? { [surgeonKey]: DEFAULT_SURGEONS } : {}),
            ...(needsMedico ? { [medicoKey]: DEFAULT_MEDICOS } : {}),
            ...(needsMedicoResp ? { [medicoResponsavelKey]: DEFAULT_MEDICOS } : {}),
            ...(needsDiagCid ? { [diagCidKey]: DEFAULT_DIAG_CID10 } : {}),
          },
          updatedAt: new Date(),
        })
        .where(eq(doctorProfiles.userId, userId));
    }
  } else {
    await db.insert(doctorProfiles).values({
      userId,
      crm: "",
      assinaturaExtenso: "",
      equipePadrao: {},
      customPresets: {
        [surgeonKey]: DEFAULT_SURGEONS,
        [medicoKey]: DEFAULT_MEDICOS,
        [medicoResponsavelKey]: DEFAULT_MEDICOS,
        [diagCidKey]: DEFAULT_DIAG_CID10,
      },
      snippetsPersonalizados: [],
    });
  }
}
