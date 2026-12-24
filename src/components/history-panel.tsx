"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { saveAs } from "file-saver";
import {
  Copy,
  Download,
  FileEdit,
  History,
  Search,
  Trash2,
} from "lucide-react";
import type { ProntuarioDadosJson } from "@/db/schema";
import { getDocumentProcessor } from "@/lib/documents";
import { buildExportFilename } from "@/lib/snippets";
import type { TemplateListItem } from "./template-manager";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

export interface ProntuarioHistoryItem {
  id: string;
  templateId: string;
  templateVersao: number;
  templateNome: string;
  templateSlug: string;
  nomePct: string;
  registro: string;
  dataAdmissao: string | null;
  dataAlta: string | null;
  dadosJson: ProntuarioDadosJson;
  createdAt: string;
  updatedAt: string;
}

interface HistoryPanelProps {
  templates: TemplateListItem[];
  onReopen: (item: ProntuarioHistoryItem) => void;
  onDuplicate: (item: ProntuarioHistoryItem) => void;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function HistoryPanel({
  templates,
  onReopen,
  onDuplicate,
}: HistoryPanelProps) {
  const queryClient = useQueryClient();
  const [nomePct, setNomePct] = useState("");
  const [registro, setRegistro] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const queryParams = new URLSearchParams();
  if (nomePct) queryParams.set("nome_pct", nomePct);
  if (registro) queryParams.set("registro", registro);
  if (templateId) queryParams.set("templateId", templateId);
  if (dataInicio) queryParams.set("dataInicio", dataInicio);
  if (dataFim) queryParams.set("dataFim", dataFim);

  const { data, isLoading } = useQuery<{ prontuarios: ProntuarioHistoryItem[] }>({
    queryKey: ["prontuarios", queryParams.toString()],
    queryFn: async () => {
      const res = await fetch(`/api/prontuarios?${queryParams.toString()}`);
      if (!res.ok) throw new Error("Erro ao carregar histórico.");
      return res.json();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/prontuarios/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Erro ao excluir prontuário.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prontuarios"] });
    },
  });

  async function handleRedownload(item: ProntuarioHistoryItem) {
    setDownloadingId(item.id);
    try {
      const res = await fetch(
        `/api/templates/${item.templateId}/versions/${item.templateVersao}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Falha ao baixar versão do modelo.");

      const buffer = base64ToArrayBuffer(json.version.conteudoBase64);
      const processor = getDocumentProcessor("odt");
      const { blob } = await processor.renderDocument(buffer, item.dadosJson);

      const filename = buildExportFilename({
        templateSlug: item.templateSlug,
        registro: item.registro,
        dateStr: item.createdAt.slice(0, 10),
        ext: "odt",
      });
      saveAs(blob, filename);
    } finally {
      setDownloadingId(null);
    }
  }

  const prontuarios = data?.prontuarios || [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-4 w-4 text-primary" />
            Filtros Combinados
          </CardTitle>
          <CardDescription>
            Busque prontuários salvos por paciente, registro, modelo ou período.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Nome do Paciente</Label>
              <Input
                value={nomePct}
                onChange={(e) => setNomePct(e.target.value)}
                placeholder="Buscar nome..."
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Registro</Label>
              <Input
                value={registro}
                onChange={(e) => setRegistro(e.target.value)}
                placeholder="Ex.: 123456"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Modelo</Label>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Todos os modelos</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">De</Label>
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Até</Label>
              <Input
                type="date"
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            Prontuários Salvos ({prontuarios.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Carregando histórico...
            </p>
          ) : prontuarios.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Nenhum prontuário encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="space-y-3">
              {prontuarios.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border p-3.5 bg-background"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{item.nomePct}</span>
                      <Badge variant="secondary">REG {item.registro}</Badge>
                      <Badge variant="outline">
                        {item.templateNome} v{item.templateVersao}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Atualizado em{" "}
                      {new Date(item.updatedAt).toLocaleString("pt-BR")}
                      {item.dadosJson.medicamentos_oral?.length
                        ? ` • ${item.dadosJson.medicamentos_oral.length} medicação(ões)`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onReopen(item)}
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      Reabrir
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onDuplicate(item)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Criar a partir de
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={downloadingId === item.id}
                      onClick={() => handleRedownload(item)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {downloadingId === item.id ? "Gerando..." : "Baixar .odt"}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => deleteMutation.mutate(item.id)}
                      title="Excluir prontuário"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
