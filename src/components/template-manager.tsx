"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, Layers, Trash2, Upload, CheckCircle2 } from "lucide-react";
import type { ProfileFieldBinding, TemplateFieldSchema } from "@/db/schema";
import { getDocumentProcessor } from "@/lib/documents";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

export interface TemplateListItem {
  id: string;
  nome: string;
  slug: string;
  categoria: string;
  versaoAtual: number;
  formato: string;
  updatedAt: string;
  latestVersion: {
    id: string;
    versao: number;
    nomeArquivo: string;
    camposSchema: TemplateFieldSchema[];
    temPrescricao: boolean;
  } | null;
}

interface TemplateManagerProps {
  templates: TemplateListItem[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function TemplateManager({
  templates,
  selectedTemplateId,
  onSelectTemplate,
}: TemplateManagerProps) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("Resumo de Alta");
  const [updateTargetId, setUpdateTargetId] = useState("");
  const [parsedPreview, setParsedPreview] = useState<{
    fileName: string;
    base64: string;
    fields: TemplateFieldSchema[];
    hasPrescriptionLoop: boolean;
  } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!parsedPreview) throw new Error("Selecione um arquivo .odt primeiro.");
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: updateTargetId || undefined,
          nome: nome.trim() || parsedPreview.fileName.replace(/\.odt$/i, ""),
          categoria,
          formato: "odt",
          nomeArquivo: parsedPreview.fileName,
          conteudoBase64: parsedPreview.base64,
          camposSchema: parsedPreview.fields,
          temPrescricao: parsedPreview.hasPrescriptionLoop,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar modelo.");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      const newId = data.template?.id || data.templateId;
      if (newId) onSelectTemplate(newId);
      setNome("");
      setUpdateTargetId("");
      setParsedPreview(null);
      setParseError(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/templates/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao excluir modelo.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
  });

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setParseError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".odt")) {
      setParseError(
        "Por enquanto envie um arquivo .odt (arquitetura preparada para .docx futuro)."
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const processor = getDocumentProcessor("odt");
      const info = await processor.extractTemplateInfo(buffer);
      const base64 = arrayBufferToBase64(buffer);

      const defaultBindingByKey: Record<string, ProfileFieldBinding> = {
        crm: "crm",
        assinatura: "assinatura_extenso",
        assinatura_extenso: "assinatura_extenso",
        cirurgiao: "cirurgiao",
        auxiliar_1: "auxiliar_1",
        auxiliar_2: "auxiliar_2",
        anestesista: "anestesista",
      };

      const fieldsWithBindings: TemplateFieldSchema[] = info.fields.map((f) => ({
        ...f,
        profileField: defaultBindingByKey[f.key.toLowerCase()] || "",
      }));

      setParsedPreview({
        fileName: file.name,
        base64,
        fields: fieldsWithBindings,
        hasPrescriptionLoop: info.hasPrescriptionLoop,
      });

      if (!nome) {
        setNome(file.name.replace(/\.odt$/i, "").replace(/[_-]+/g, " "));
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : "Falha ao ler arquivo .odt."
      );
      setParsedPreview(null);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Upload Card */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            Novo Modelo `.odt` ou Nova Versão
          </CardTitle>
          <CardDescription>
            O ProntoFlow lê o <code className="text-xs">content.xml</code> no navegador,
            repara tags fragmentadas pelo LibreOffice e deduplica chaves{" "}
            <code className="text-xs">{"{{...}}"}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tpl-file">Arquivo de Modelo (.odt)</Label>
            <Input
              id="tpl-file"
              type="file"
              accept=".odt"
              onChange={handleFileChange}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-target">Tipo de envio</Label>
            <select
              id="tpl-target"
              value={updateTargetId}
              onChange={(e) => {
                setUpdateTargetId(e.target.value);
                const found = templates.find((t) => t.id === e.target.value);
                if (found) {
                  setNome(found.nome);
                  setCategoria(found.categoria);
                }
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Cadastrar como novo modelo</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  Nova versão de: {t.nome} (v{t.versaoAtual} → v{t.versaoAtual + 1})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name">Nome do Modelo</Label>
              <Input
                id="tpl-name"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Resumo de Alta"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-cat">Categoria</Label>
              <Input
                id="tpl-cat"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                placeholder="Ex.: Cirurgia, Alta"
              />
            </div>
          </div>

          {parseError && (
            <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
              {parseError}
            </div>
          )}

          {parsedPreview && (
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {parsedPreview.fields.length} campos únicos detectados
                </span>
                {parsedPreview.hasPrescriptionLoop && (
                  <Badge variant="default">Loop medicamentos_oral</Badge>
                )}
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {parsedPreview.fields.map((f, idx) => (
                  <div
                    key={f.key}
                    className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Badge variant="secondary" className="text-[11px] truncate">
                        {`{{${f.key}}}`}
                        {f.occurrences > 1 ? ` (${f.occurrences}x)` : ""}
                      </Badge>
                    </div>
                    <select
                      aria-label={`Vincular ${f.key} ao perfil`}
                      value={f.profileField || ""}
                      onChange={(e) => {
                        const val = e.target.value as ProfileFieldBinding;
                        setParsedPreview((prev) => {
                          if (!prev) return prev;
                          const nextFields = [...prev.fields];
                          nextFields[idx] = { ...nextFields[idx], profileField: val };
                          return { ...prev, fields: nextFields };
                        });
                      }}
                      className="h-7 rounded border border-input bg-background px-2 text-[11px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <option value="">Sem vínculo</option>
                      <option value="crm">Perfil: CRM</option>
                      <option value="assinatura_extenso">Perfil: Assinatura</option>
                      <option value="cirurgiao">Perfil: Cirurgião</option>
                      <option value="auxiliar_1">Perfil: 1º Auxiliar</option>
                      <option value="auxiliar_2">Perfil: 2º Auxiliar</option>
                      <option value="anestesista">Perfil: Anestesista</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {uploadMutation.error && (
            <div className="rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
              {uploadMutation.error.message}
            </div>
          )}

          <Button
            type="button"
            className="w-full"
            disabled={!parsedPreview || uploadMutation.isPending}
            onClick={() => uploadMutation.mutate()}
          >
            {uploadMutation.isPending
              ? "Salvando modelo..."
              : updateTargetId
              ? "Publicar Nova Versão"
              : "Salvar Modelo no ProntoFlow"}
          </Button>
        </CardContent>
      </Card>

      {/* Template Library */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Modelos Disponíveis ({templates.length})
          </CardTitle>
          <CardDescription>
            Cada versão enviada é preservada para garantir reprodutibilidade do histórico.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {templates.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Nenhum modelo cadastrado ainda. Envie seu primeiro arquivo <code>.odt</code> ao lado.
            </div>
          ) : (
            <div className="space-y-3">
              {templates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <div
                    key={tpl.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 transition ${
                      isSelected ? "border-primary bg-accent/40" : "bg-background"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="font-medium text-sm">{tpl.nome}</span>
                        <Badge variant="outline">v{tpl.versaoAtual}</Badge>
                        <Badge variant="secondary">{tpl.categoria}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {tpl.latestVersion?.camposSchema.length ?? 0} campos únicos
                        {tpl.latestVersion?.temPrescricao
                          ? " • Prescrição dinâmica ativa"
                          : ""}
                        {" • "}
                        {tpl.latestVersion?.nomeArquivo}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? "default" : "outline"}
                        onClick={() => onSelectTemplate(tpl.id)}
                      >
                        {isSelected ? "Nova instância" : "Usar modelo"}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(tpl.id)}
                        title="Excluir modelo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              {deleteMutation.error && (
                <div className="rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
                  {deleteMutation.error.message}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
