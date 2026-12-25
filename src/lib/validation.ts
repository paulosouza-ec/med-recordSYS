import { z } from "zod";
import type { TemplateFieldSchema } from "@/db/schema";

export const medicamentoOralSchema = z.object({
  nome_dose: z.string().trim().min(1, "Informe o nome e a dose do medicamento"),
  complemento: z.string().trim().optional(),
  posologia: z.string().trim().min(1, "Informe a posologia"),
});

export const prontuarioFormSchema = z.object({
  templateId: z.string().uuid("Selecione um modelo válido"),
  templateVersao: z.number().int().positive(),
  campos: z.record(z.string(), z.string()),
  medicamentos_oral: z.array(medicamentoOralSchema),
  normalizar_caixa_alta: z.boolean(),
});

export type ProntuarioFormValues = z.infer<typeof prontuarioFormSchema>;

export interface PreExportWarning {
  code: "REQUIRED_EMPTY" | "DATE_INCONSISTENT" | "UNFILLED_TAG";
  message: string;
  field?: string;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into Brazilian DD/MM/YYYY format
 * for consistent display inside medical records.
 */
export function formatDateBr(isoOrBr: string): string {
  const trimmed = isoOrBr.trim();
  if (!trimmed) return "";
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}

/**
 * Parses either YYYY-MM-DD or DD/MM/YYYY into a comparable UTC timestamp (or null).
 */
export function parseFlexibleDate(value: string | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const t = Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(t) ? null : t;
  }

  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (br) {
    const t = Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
    return Number.isNaN(t) ? null : t;
  }

  return null;
}

/**
 * Normalizes a date string to ISO YYYY-MM-DD for PostgreSQL `date` columns.
 */
export function toIsoDateOrNull(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (br) {
    return `${br[3]}-${br[2]}-${br[1]}`;
  }
  return null;
}

const UPPERCASE_NAME_KEYS = new Set([
  "nome_pct",
  "cirurgiao",
  "auxiliar_1",
  "auxiliar_2",
  "anestesista",
  "assinatura_extenso",
]);

export function numberToPortugueseWords(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "";
  const n = Math.floor(value);
  if (n === 0) return "zero";
  if (n === 100) return "cem";

  const units = [
    "",
    "um",
    "dois",
    "três",
    "quatro",
    "cinco",
    "seis",
    "sete",
    "oito",
    "nove",
  ];
  const teens = [
    "dez",
    "onze",
    "doze",
    "treze",
    "quatorze",
    "quinze",
    "dezesseis",
    "dezessete",
    "dezoito",
    "dezenove",
  ];
  const tens = [
    "",
    "",
    "vinte",
    "trinta",
    "quarenta",
    "cinquenta",
    "sessenta",
    "setenta",
    "oitenta",
    "noventa",
  ];
  const hundreds = [
    "",
    "cento",
    "duzentos",
    "trezentos",
    "quatrocentos",
    "quinhentos",
    "seiscentos",
    "setecentos",
    "oitocentos",
    "novecentos",
  ];

  if (n < 10) return units[n];
  if (n < 20) return teens[n - 10];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    return u === 0 ? tens[t] : `${tens[t]} e ${units[u]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return rem === 0 ? hundreds[h] : `${hundreds[h]} e ${numberToPortugueseWords(rem)}`;
  }
  return String(n);
}

/**
 * Normalizes field values before export/save:
 * - Optional uppercase for patient/team names
 * - Consistent DD/MM/YYYY formatting for date fields in the ODT output
 * - Auto-computes `dias_afast_ext` from `dias_afast`
 */
export function normalizeCamposForExport(
  campos: Record<string, string>,
  schema: TemplateFieldSchema[],
  uppercaseNames: boolean
): Record<string, string> {
  const typeByKey = new Map(schema.map((f) => [f.key, f.type]));
  const normalized: Record<string, string> = {};

  for (const [key, rawVal] of Object.entries(campos)) {
    let val = (rawVal ?? "").trim();
    if (uppercaseNames && UPPERCASE_NAME_KEYS.has(key.toLowerCase())) {
      val = val.toUpperCase();
    }
    if ((typeByKey.get(key) === "date" || /^(dt_|data_)/i.test(key)) && val) {
      val = formatDateBr(val);
    }
    normalized[key] = val;
  }

  const diasAfastRaw = (normalized.dias_afast ?? "").trim();
  if (diasAfastRaw && /^\d+$/.test(diasAfastRaw)) {
    normalized.dias_afast_ext = numberToPortugueseWords(Number(diasAfastRaw));
  } else {
    normalized.dias_afast_ext = "";
  }

  return normalized;
}

/**
 * Runs pre-export validations (RF03):
 * 1. Empty required fields
 * 2. Inconsistent dates (alta < admissao)
 * 3. Remaining unfilled `{{...}}` tags
 */
export function validateBeforeExport(
  campos: Record<string, string>,
  schema: TemplateFieldSchema[]
): PreExportWarning[] {
  const warnings: PreExportWarning[] = [];

  for (const field of schema) {
    if (field.key === "dias_afast_ext") continue;
    const val = (campos[field.key] ?? "").trim();
    if (field.required && !val) {
      warnings.push({
        code: "REQUIRED_EMPTY",
        field: field.key,
        message: `Campo obrigatório vazio: ${field.label} ({{${field.key}}}).`,
      });
    } else if (!val) {
      warnings.push({
        code: "UNFILLED_TAG",
        field: field.key,
        message: `Tag {{${field.key}}} (${field.label}) está vazia e será removida no documento.`,
      });
    }
  }

  const admissaoRaw = campos.data_admissao ?? campos.admissao;
  const altaRaw = campos.data_alta ?? campos.alta;
  const admissaoTs = parseFlexibleDate(admissaoRaw);
  const altaTs = parseFlexibleDate(altaRaw);

  if (admissaoTs !== null && altaTs !== null && altaTs < admissaoTs) {
    warnings.push({
      code: "DATE_INCONSISTENT",
      field: "data_alta",
      message: "Data de alta é anterior à data de admissão.",
    });
  }

  return warnings;
}
