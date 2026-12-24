import { DocxDocumentProcessor } from "./docx-processor";
import { OdtDocumentProcessor } from "./odt-processor";
import type { DocumentFormat, DocumentProcessor } from "./types";

export * from "./types";
export * from "./odt-xml";
export { OdtDocumentProcessor } from "./odt-processor";
export { DocxDocumentProcessor } from "./docx-processor";

export function getDocumentProcessor(format: DocumentFormat): DocumentProcessor {
  if (format === "odt") {
    return new OdtDocumentProcessor();
  }
  if (format === "docx") {
    return new DocxDocumentProcessor();
  }
  throw new Error(`Formato de documento não suportado: ${String(format)}`);
}
