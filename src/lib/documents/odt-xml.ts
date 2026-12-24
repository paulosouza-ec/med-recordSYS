import type { MedicamentoOralItem, TemplateFieldSchema } from "@/db/schema";

/**
 * Escapes special XML characters in text values before injecting into ODT XML.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Escapes XML and converts newlines into ODT <text:line-break/> elements
 * so multi-line textarea inputs preserve line breaks in LibreOffice Writer.
 */
export function formatOdtValue(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return normalized.split("\n").map(escapeXml).join("<text:line-break/>");
}

/**
 * Normalizes fragmented placeholders in LibreOffice ODT XML.
 *
 * LibreOffice Writer frequently splits `{{chave}}` or `{#medicamentos_oral}`
 * across multiple `<text:span>` or bookmark tags when editing.
 * This function repairs those fragments while preserving XML tag balance.
 */
export function normalizeOdtXml(xml: string): string {
  // Process paragraph-by-paragraph and heading-by-heading so we never cross block boundaries
  return xml.replace(
    /(<text:(?:p|h)\b[^>]*>)([\s\S]*?)(<\/text:(?:p|h)>)/g,
    (_full, openBlock: string, inner: string, closeBlock: string) => {
      return `${openBlock}${normalizeBlockTokens(inner)}${closeBlock}`;
    }
  );
}

function normalizeBlockTokens(blockXml: string): string {
  let result = "";
  let i = 0;

  while (i < blockXml.length) {
    // Skip XML tags outside tokens verbatim
    if (blockXml[i] === "<") {
      const closeIdx = blockXml.indexOf(">", i);
      if (closeIdx === -1) {
        result += blockXml.slice(i);
        break;
      }
      result += blockXml.slice(i, closeIdx + 1);
      i = closeIdx + 1;
      continue;
    }

    if (blockXml[i] === "{") {
      const extracted = tryExtractFragmentedToken(blockXml, i);
      if (extracted) {
        result += extracted.normalized;
        i = extracted.nextIndex;
        continue;
      }
    }

    result += blockXml[i];
    i += 1;
  }

  return result;
}

interface TokenExtraction {
  normalized: string;
  nextIndex: number;
}

/**
 * Attempts to read a `{...}` or `{{...}}` token starting at `startIdx`,
 * collecting any intervening XML tags and balancing unmatched open/close tags.
 */
function tryExtractFragmentedToken(xml: string, startIdx: number): TokenExtraction | null {
  let i = startIdx + 1;
  const openTagsInside: string[] = [];
  const unmatchedCloseTagsInside: string[] = [];
  let textBuffer = "{";
  let isDoubleBrace = false;

  // Peek ahead past any XML tags to see if the second character is `{`
  let peek = i;
  while (peek < xml.length && xml[peek] === "<") {
    const endTag = xml.indexOf(">", peek);
    if (endTag === -1) return null;
    peek = endTag + 1;
  }
  if (peek < xml.length && xml[peek] === "{") {
    isDoubleBrace = true;
  }

  const maxScan = Math.min(xml.length, startIdx + 1000);
  let braceDepth = 1;

  while (i < maxScan) {
    const ch = xml[i];

    if (ch === "<") {
      const closeIdx = xml.indexOf(">", i);
      if (closeIdx === -1) return null;
      const tag = xml.slice(i, closeIdx + 1);

      if (tag.startsWith("</")) {
        if (openTagsInside.length > 0) {
          openTagsInside.pop();
        } else {
          unmatchedCloseTagsInside.push(tag);
        }
      } else if (!tag.endsWith("/>") && !tag.startsWith("<?") && !tag.startsWith("<!")) {
        openTagsInside.push(tag);
      }
      // Self-closing tags inside a placeholder (e.g. bookmark-start/end, soft-page-break) are dropped
      i = closeIdx + 1;
      continue;
    }

    textBuffer += ch;
    if (ch === "{") {
      braceDepth += 1;
    } else if (ch === "}") {
      braceDepth -= 1;
      if (braceDepth === 0) {
        if (!isDoubleBrace || textBuffer.endsWith("}}")) {
          // Validate that textBuffer looks like a valid placeholder or loop tag
          const inner = isDoubleBrace
            ? textBuffer.slice(2, -2).trim()
            : textBuffer.slice(1, -1).trim();

          if (/^[#\/]?[a-zA-Z0-9_.\-]+$/.test(inner)) {
            const cleanToken = isDoubleBrace ? `{{${inner}}}` : `{${inner}}`;
            const trailingTags =
              unmatchedCloseTagsInside.join("") + openTagsInside.join("");
            return {
              normalized: `${cleanToken}${trailingTags}`,
              nextIndex: i + 1,
            };
          }
          return null;
        }
      }
    }

    // Abort if we hit a newline or excessively long non-tag text
    if (textBuffer.length > 120 || ch === "\n" || ch === "\r") {
      return null;
    }

    i += 1;
  }

  return null;
}

const LOOP_ITEM_KEYS = new Set(["numero", "nome_dose", "complemento", "posologia"]);

/**
 * Infers a human-friendly label, input type, and required flag from a template key.
 */
export function inferFieldSchema(key: string, occurrences: number): TemplateFieldSchema {
  const lower = key.toLowerCase();

  let type: TemplateFieldSchema["type"] = "text";
  if (
    lower.includes("data") ||
    lower === "admissao" ||
    lower === "alta" ||
    lower === "nascimento"
  ) {
    type = "date";
  } else if (
    lower.includes("achado") ||
    lower.includes("evolucao") ||
    lower.includes("descricao") ||
    lower.includes("resumo") ||
    lower.includes("observac") ||
    lower.includes("historia") ||
    lower.includes("conduta") ||
    lower.includes("orientac") ||
    lower.includes("exame") ||
    lower.includes("diagnostico")
  ) {
    type = "textarea";
  } else if (lower.includes("idade")) {
    type = "text";
  }

  const labelMap: Record<string, string> = {
    nome_pct: "Nome do Paciente",
    idade_pct: "Idade",
    registro: "Número de Registro",
    admissao: "Data de Admissão",
    data_admissao: "Data de Admissão",
    alta: "Data de Alta",
    data_alta: "Data de Alta",
    leito: "Leito",
    cirurgia_realizada: "Cirurgia Realizada",
    data_cirurgia: "Data da Cirurgia",
    achado: "Achados Cirúrgicos",
    cirurgiao: "Cirurgião",
    auxiliar_1: "1º Auxiliar",
    auxiliar_2: "2º Auxiliar",
    anestesista: "Anestesista",
    crm: "CRM",
    assinatura: "Assinatura",
    assinatura_extenso: "Assinatura por Extenso",
  };

  const label =
    labelMap[lower] ||
    key
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");

  const requiredKeys = new Set(["nome_pct", "registro"]);

  return {
    key,
    label,
    occurrences,
    type,
    required: requiredKeys.has(lower),
  };
}

/**
 * Extracts deduplicated `{{chave}}` fields and detects `{#medicamentos_oral}` loop.
 */
export function extractFieldsFromOdtXml(xmlParts: string[]): {
  fields: TemplateFieldSchema[];
  hasPrescriptionLoop: boolean;
  rawTags: string[];
} {
  const counts = new Map<string, number>();
  const order: string[] = [];
  let hasPrescriptionLoop = false;

  for (const rawXml of xmlParts) {
    const normalized = normalizeOdtXml(rawXml);

    if (/\{#medicamentos_oral\}/.test(normalized)) {
      hasPrescriptionLoop = true;
    }

    const regex = /\{\{([a-zA-Z0-9_.\-]+)\}\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(normalized)) !== null) {
      const key = match[1].trim();
      if (!key || LOOP_ITEM_KEYS.has(key)) continue;
      if (!counts.has(key)) {
        order.push(key);
        counts.set(key, 0);
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const fields = order.map((key) => inferFieldSchema(key, counts.get(key) ?? 1));
  return {
    fields,
    hasPrescriptionLoop,
    rawTags: order,
  };
}

/**
 * Expands `{#medicamentos_oral}...{/medicamentos_oral}` in normalized ODT XML.
 * Supports both multi-paragraph blocks and single-paragraph inline loops.
 */
export function expandMedicamentosLoop(
  xml: string,
  medicamentos: MedicamentoOralItem[]
): string {
  // Pattern 1: Block-level paragraphs wrapping {#medicamentos_oral} and {/medicamentos_oral}
  const blockPattern =
    /<text:p\b[^>]*>(?:(?!<\/text:p>)[\s\S])*?\{#medicamentos_oral\}(?:(?!<\/text:p>)[\s\S])*?<\/text:p>([\s\S]*?)<text:p\b[^>]*>(?:(?!<\/text:p>)[\s\S])*?\{\/medicamentos_oral\}(?:(?!<\/text:p>)[\s\S])*?<\/text:p>/g;

  let result = xml.replace(blockPattern, (_full, bodyParagraphs: string) => {
    if (!medicamentos || medicamentos.length === 0) {
      return "";
    }
    return medicamentos
      .map((item, idx) => renderMedicationBlock(bodyParagraphs, item, idx + 1))
      .join("");
  });

  // Pattern 2: Inline within a single paragraph
  const inlinePattern = /\{#medicamentos_oral\}([\s\S]*?)\{\/medicamentos_oral\}/g;
  result = result.replace(inlinePattern, (_full, bodyFragment: string) => {
    if (!medicamentos || medicamentos.length === 0) {
      return "";
    }
    return medicamentos
      .map((item, idx) => renderMedicationBlock(bodyFragment, item, idx + 1))
      .join("");
  });

  return result;
}

function renderMedicationBlock(
  templateFragment: string,
  item: MedicamentoOralItem,
  numero: number
): string {
  const nomeDose = formatOdtValue((item.nome_dose || "").trim());
  const complementoRaw = (item.complemento || "").trim();
  const complemento = complementoRaw ? formatOdtValue(complementoRaw) : "";
  const posologia = formatOdtValue((item.posologia || "").trim());

  let rendered = templateFragment
    .replace(/\{\{?numero\}?\}/g, escapeXml(String(numero)))
    .replace(/\{\{?nome_dose\}?\}/g, nomeDose)
    .replace(/\{\{?posologia\}?\}/g, posologia);

  if (complemento) {
    rendered = rendered.replace(/\{\{?complemento\}?\}/g, complemento);
  } else {
    // Remove `{complemento}` and any single preceding space so we don't leave trailing whitespace
    rendered = rendered.replace(/ ?\{\{?complemento\}?\}/g, "");
  }

  return rendered;
}

/**
 * Replaces all `{{chave}}` placeholders in normalized ODT XML and returns any unfilled tags.
 */
export function replaceOdtPlaceholders(
  rawXml: string,
  campos: Record<string, string>,
  medicamentos: MedicamentoOralItem[]
): { xml: string; unfilledTags: string[] } {
  let xml = normalizeOdtXml(rawXml);
  xml = expandMedicamentosLoop(xml, medicamentos);

  const unfilled = new Set<string>();

  xml = xml.replace(/\{\{([a-zA-Z0-9_.\-]+)\}\}/g, (full, key: string) => {
    const val = campos[key];
    if (val === undefined || val.trim() === "") {
      unfilled.add(key);
      return "";
    }
    return formatOdtValue(val);
  });

  return {
    xml,
    unfilledTags: Array.from(unfilled),
  };
}
