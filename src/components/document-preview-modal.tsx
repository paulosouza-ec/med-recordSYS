"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  Download,
  X,
  AlertTriangle,
  Pill,
  FileText,
  Loader2,
} from "lucide-react";
import type { MedicamentoOralItem, TemplateFieldSchema } from "@/db/schema";
import { getDocumentProcessor } from "@/lib/documents";
import { buildExportFilename } from "@/lib/snippets";
import { normalizeCamposForExport, type PreExportWarning } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface DocumentPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmExport: () => void;
  isExporting: boolean;
  templateNome: string;
  templateSlug: string;
  templateVersao: number;
  templateBase64: string;
  camposSchema: TemplateFieldSchema[];
  campos: Record<string, string>;
  medicamentos: MedicamentoOralItem[];
  hasPrescriptionLoop: boolean;
  uppercaseNames: boolean;
  warnings: PreExportWarning[];
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function DocumentPreviewModal({
  open,
  onClose,
  onConfirmExport,
  isExporting,
  templateNome,
  templateSlug,
  templateVersao,
  templateBase64,
  camposSchema,
  campos,
  medicamentos,
  hasPrescriptionLoop,
  uppercaseNames,
  warnings,
}: DocumentPreviewModalProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfFallbackReason, setPdfFallbackReason] = useState<string | null>(null);

  const normalizedCampos = normalizeCamposForExport(
    campos,
    camposSchema,
    uppercaseNames
  );
  const filename = buildExportFilename({
    templateSlug,
    registro: normalizedCampos.registro || "SEMREG",
    ext: "odt",
  });

  useEffect(() => {
    if (!open || !templateBase64) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    async function generatePdfPreview() {
      setLoadingPdf(true);
      setPdfFallbackReason(null);
      setPdfUrl(null);

      try {
        const buffer = base64ToArrayBuffer(templateBase64);
        const processor = getDocumentProcessor("odt");
        const { blob } = await processor.renderDocument(buffer, {
          campos: normalizedCampos,
          medicamentos_oral: medicamentos,
          normalizar_caixa_alta: uppercaseNames,
        });

        const odtBase64 = await blobToBase64(blob);
        const res = await fetch("/api/preview/pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ odtBase64 }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          if (!cancelled) {
            setPdfFallbackReason(
              err.error || "Não foi possível gerar a pré-visualização em PDF."
            );
          }
          return;
        }

        const pdfBlob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(pdfBlob);
        setPdfUrl(objectUrl);
      } catch {
        if (!cancelled) {
          setPdfFallbackReason(
            "Não foi possível gerar a pré-visualização em PDF neste ambiente."
          );
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    }

    generatePdfPreview();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, templateBase64]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização do Prontuário"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold">
                Pré-visualização do Documento
              </h2>
              <Badge variant="outline">
                {templateNome} v{templateVersao}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Arquivo de saída: <code className="font-mono">{filename}</code>
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar pré-visualização"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {warnings.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>{warnings.length} aviso(s) antes da exportação</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {warnings.slice(0, 5).map((w, i) => (
                  <li key={i}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          {loadingPdf && (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span>Renderizando PDF preenchido...</span>
            </div>
          )}

          {!loadingPdf && pdfUrl && (
            <iframe
              src={pdfUrl}
              title="Pré-visualização PDF do Prontuário"
              className="h-full min-h-[520px] w-full rounded-lg border bg-white"
            />
          )}

          {!loadingPdf && !pdfUrl && (
            <div className="space-y-4">
              {pdfFallbackReason && (
                <div className="rounded-lg border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                  {pdfFallbackReason}
                </div>
              )}

              {/* Fallback: Fields */}
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <FileText className="h-3.5 w-3.5" />
                  Campos do Prontuário
                </h3>
                <div className="divide-y rounded-lg border bg-background">
                  {camposSchema.map((field) => {
                    const val = normalizedCampos[field.key] || "";
                    return (
                      <div
                        key={field.key}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-3.5 py-2.5 text-sm"
                      >
                        <div className="font-medium text-muted-foreground">
                          {field.label}
                          {field.occurrences > 1 && (
                            <span className="ml-1.5 text-[10px] text-primary">
                              ({field.occurrences}x)
                            </span>
                          )}
                        </div>
                        <div className="sm:col-span-2 whitespace-pre-wrap break-words">
                          {val ? (
                            val
                          ) : (
                            <span className="italic text-muted-foreground/70">
                              (vazio)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Fallback: Prescription */}
              {hasPrescriptionLoop && (
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Pill className="h-3.5 w-3.5" />
                    Prescrição — USO ORAL ({medicamentos.length})
                  </h3>
                  {medicamentos.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      Nenhum medicamento adicionado.
                    </div>
                  ) : (
                    <div className="rounded-lg border bg-background p-4 font-mono text-xs space-y-3">
                      {medicamentos.map((med, idx) => {
                        const comp = med.complemento?.trim()
                          ? ` ${med.complemento.trim()}`
                          : "";
                        return (
                          <div key={idx} className="space-y-0.5">
                            <div className="font-semibold">
                              {idx + 1}. {med.nome_dose?.trim() || "(sem nome)"}
                              {comp}
                            </div>
                            <div className="text-muted-foreground">
                              --- {med.posologia?.trim() || "(sem posologia)"}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Voltar e Editar
          </Button>
          <Button
            type="button"
            disabled={isExporting}
            onClick={onConfirmExport}
          >
            <Download className="h-4 w-4" />
            {isExporting
              ? "Salvando e gerando .odt..."
              : "Confirmar, Salvar e Baixar .odt"}
          </Button>
        </div>
      </div>
    </div>
  );
}
