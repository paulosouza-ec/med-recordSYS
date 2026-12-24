import type { ProntuarioDadosJson, TemplateFieldSchema } from "@/db/schema";

export type DocumentFormat = "odt" | "docx";

export interface ExtractedTemplateInfo {
  format: DocumentFormat;
  fields: TemplateFieldSchema[];
  hasPrescriptionLoop: boolean;
  rawTags: string[];
}

export interface RenderDocumentResult {
  blob: Blob;
  unfilledTags: string[];
}

export interface DocumentProcessor {
  readonly format: DocumentFormat;
  extractTemplateInfo(buffer: ArrayBuffer): Promise<ExtractedTemplateInfo>;
  renderDocument(buffer: ArrayBuffer, data: ProntuarioDadosJson): Promise<RenderDocumentResult>;
}
