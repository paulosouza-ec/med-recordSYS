import JSZip from "jszip";
import type { ProntuarioDadosJson } from "@/db/schema";
import { extractFieldsFromOdtXml, replaceOdtPlaceholders } from "./odt-xml";
import type { DocumentProcessor, ExtractedTemplateInfo, RenderDocumentResult } from "./types";

const ODT_XML_TARGETS = ["content.xml", "styles.xml"] as const;

export class OdtDocumentProcessor implements DocumentProcessor {
  readonly format = "odt" as const;

  async extractTemplateInfo(buffer: ArrayBuffer): Promise<ExtractedTemplateInfo> {
    const zip = await JSZip.loadAsync(buffer);
    const xmlParts: string[] = [];

    for (const target of ODT_XML_TARGETS) {
      const file = zip.file(target);
      if (file) {
        xmlParts.push(await file.async("string"));
      }
    }

    if (xmlParts.length === 0) {
      throw new Error(
        "Arquivo .odt inválido: content.xml não encontrado dentro do pacote."
      );
    }

    const extracted = extractFieldsFromOdtXml(xmlParts);
    return {
      format: "odt",
      fields: extracted.fields,
      hasPrescriptionLoop: extracted.hasPrescriptionLoop,
      rawTags: extracted.rawTags,
    };
  }

  async renderDocument(
    buffer: ArrayBuffer,
    data: ProntuarioDadosJson
  ): Promise<RenderDocumentResult> {
    const zip = await JSZip.loadAsync(buffer);
    const allUnfilled = new Set<string>();

    for (const target of ODT_XML_TARGETS) {
      const file = zip.file(target);
      if (!file) continue;

      const rawXml = await file.async("string");
      const { xml, unfilledTags } = replaceOdtPlaceholders(
        rawXml,
        data.campos || {},
        data.medicamentos_oral || []
      );
      unfilledTags.forEach((tag) => allUnfilled.add(tag));
      zip.file(target, xml);
    }

    const blob = await zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.oasis.opendocument.text",
      compression: "DEFLATE",
    });

    return {
      blob,
      unfilledTags: Array.from(allUnfilled),
    };
  }
}
