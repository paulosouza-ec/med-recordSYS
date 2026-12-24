import type { ProntuarioDadosJson } from "@/db/schema";
import type { DocumentProcessor, ExtractedTemplateInfo, RenderDocumentResult } from "./types";

/**
 * Extensibility adapter for future `.docx` templates using `docxtemplater`.
 * Currently `.odt` is the primary supported format; this class preserves
 * the multi-format interface requested in RF01.
 */
export class DocxDocumentProcessor implements DocumentProcessor {
  readonly format = "docx" as const;

  async extractTemplateInfo(_buffer: ArrayBuffer): Promise<ExtractedTemplateInfo> {
    throw new Error(
      "Modelos .docx estão preparados na arquitetura (DocxDocumentProcessor), mas o upload atual aceita modelos .odt."
    );
  }

  async renderDocument(
    _buffer: ArrayBuffer,
    _data: ProntuarioDadosJson
  ): Promise<RenderDocumentResult> {
    throw new Error(
      "Exportação .docx preparada para plugar docxtemplater. Utilize um modelo .odt."
    );
  }
}
