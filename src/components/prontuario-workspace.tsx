"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { saveAs } from "file-saver";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FilePlus2,
  HelpCircle,
  History,
  Layers,
  LogOut,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import type { TemplateFieldSchema } from "@/db/schema";
import { getDocumentProcessor } from "@/lib/documents";
import { buildExportFilename } from "@/lib/snippets";
import {
  normalizeCamposForExport,
  prontuarioFormSchema,
  validateBeforeExport,
  type ProntuarioFormValues,
} from "@/lib/validation";
import { PrescriptionEditor } from "./prescription-editor";
import { DocumentPreviewModal } from "./document-preview-modal";
import { TemplateManager, type TemplateListItem } from "./template-manager";
import { DoctorProfilePanel, type DoctorProfileData } from "./doctor-profile-panel";
import { HistoryPanel, type ProntuarioHistoryItem } from "./history-panel";
import { AboutPanel } from "./about-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

interface SessionUser {
  userId: string;
  email: string;
  name: string;
}

interface ProntuarioWorkspaceProps {
  user: SessionUser;
  onLogout: () => void;
}

type ActiveTab = "fill" | "history" | "templates" | "profile" | "about";

const NAME_BINDINGS = new Set([
  "assinatura",
  "assinatura_extenso",
  "cirurgiao",
  "auxiliar_1",
  "auxiliar_2",
  "anestesista",
]);

function getFieldSuggestions(
  field: TemplateFieldSchema,
  profile: DoctorProfileData | undefined,
  selectedTemplateId: string,
  uppercaseNames: boolean
): string[] {
  if (!profile || field.type === "date") return [];

  const results: string[] = [];
  const seen = new Set<string>();

  function pushVal(raw: string | string[] | undefined) {
    if (!raw) return;
    const arr = Array.isArray(raw) ? raw : [raw];
    for (const item of arr) {
      let trimmed = typeof item === "string" ? item.trim() : "";
      if (!trimmed) continue;
      const isNameField =
        (field.profileField && NAME_BINDINGS.has(field.profileField)) ||
        NAME_BINDINGS.has(field.key.toLowerCase());
      if (uppercaseNames && isNameField) {
        trimmed = trimmed.toUpperCase();
      }
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        results.push(trimmed);
      }
    }
  }

  const standardMap: Record<string, string | undefined> = {
    crm: profile.crm,
    assinatura: profile.assinaturaExtenso,
    assinatura_extenso: profile.assinaturaExtenso,
    cirurgiao: profile.equipePadrao?.cirurgiao,
    auxiliar_1: profile.equipePadrao?.auxiliar_1,
    auxiliar_2: profile.equipePadrao?.auxiliar_2,
    anestesista: profile.equipePadrao?.anestesista,
  };

  if (selectedTemplateId) {
    pushVal(profile.customPresets?.[`${selectedTemplateId}:${field.key}`]);
  }
  pushVal(profile.customPresets?.[field.key]);
  pushVal(profile.customPresets?.[field.key.toLowerCase()]);

  if (field.profileField) {
    pushVal(standardMap[field.profileField]);
  }
  pushVal(standardMap[field.key]);
  pushVal(standardMap[field.key.toLowerCase()]);

  return results;
}

function SuggestibleField({
  id,
  field,
  registration,
  currentValue,
  suggestions,
  onSelectSuggestion,
}: {
  id: string;
  field: TemplateFieldSchema;
  registration: UseFormRegisterReturn;
  currentValue: string;
  suggestions: string[];
  onSelectSuggestion: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const query = currentValue.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!query) return suggestions;
    return suggestions.filter((s) => s.toLowerCase().includes(query));
  }, [suggestions, query]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const showDropdown =
    open &&
    filtered.length > 0 &&
    !(filtered.length === 1 && filtered[0] === currentValue);

  function handleKeyDown(
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    if (!showDropdown) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault();
      onSelectSuggestion(filtered[activeIndex]);
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  const sharedProps = {
    id,
    name: registration.name,
    ref: registration.ref,
    placeholder: `Preencher ${field.label.toLowerCase()}...`,
    autoComplete: "off",
    onFocus: () => {
      if (suggestions.length > 0) {
        setOpen(true);
        setActiveIndex(-1);
      }
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      registration.onBlur(e);
      setOpen(false);
      setActiveIndex(-1);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      registration.onChange(e);
      if (suggestions.length > 0) {
        setOpen(true);
        setActiveIndex(-1);
      }
    },
    onKeyDown: handleKeyDown,
  };

  return (
    <div ref={containerRef} className="relative">
      {field.type === "textarea" ? (
        <Textarea {...sharedProps} />
      ) : (
        <Input
          {...sharedProps}
          type={
            field.type === "date" || /^(dt_|data_)/i.test(field.key)
              ? "date"
              : "text"
          }
        />
      )}

      {showDropdown && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
          {filtered.map((item, idx) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelectSuggestion(item);
                setOpen(false);
                setActiveIndex(-1);
              }}
              className={`flex w-full items-center rounded-sm px-2.5 py-1.5 text-left text-xs transition hover:bg-accent hover:text-accent-foreground ${
                idx === activeIndex ? "bg-accent font-medium text-accent-foreground" : ""
              }`}
            >
              <span className="truncate">{item}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const FRIENDLY_FIELD_LABELS: Record<string, string> = {
  nome_pct: "Nome do paciente",
  nm_cirurgiao: "Nome do cirurgião",
  medico_responsavel: "Médico responsável",
  medico: "Médico",
  dt_alta: "Data da alta",
  data_alta: "Data da alta",
  dt_admissao: "Data de Admissão",
  dt_internacao: "Data da internação",
  data_admissao: "Data de Admissão",
  dt_cirurgia: "Data da cirurgia",
  data_cirurgia: "Data da cirurgia",
  diag_cid10: "Diagnóstico (CID-10)",
  dias_afast: "Dias de afastamento",
  registro: "Registro",
  procedimento: "Procedimento",
  cirurgiao: "Cirurgião",
  nm_auxiliar: "Auxiliar",
  auxiliar_1: "1º Auxiliar",
  auxiliar_2: "2º Auxiliar",
  anestesista: "Anestesista",
  n_serie: "Número da série",
  n_carteira_prof: "Número da Carteira Profissional",
  crm: "CRM",
  assinatura_extenso: "Assinatura por extenso",
};

function getFriendlyFieldLabel(key: string, fallbackLabel: string): string {
  return FRIENDLY_FIELD_LABELS[key.toLowerCase()] || fallbackLabel;
}

function getTodayLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function ProntuarioWorkspace({ user, onLogout }: ProntuarioWorkspaceProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ActiveTab>("fill");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedVersion, setSelectedVersion] = useState<number>(1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const { data: templatesData } = useQuery<{ templates: TemplateListItem[] }>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      if (!res.ok) throw new Error("Erro ao carregar modelos.");
      return res.json();
    },
  });

  const { data: profileData } = useQuery<{ profile: DoctorProfileData }>({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await fetch("/api/profile");
      if (!res.ok) throw new Error("Erro ao carregar perfil médico.");
      return res.json();
    },
  });

  const templates = useMemo(() => templatesData?.templates || [], [templatesData]);
  const profile = profileData?.profile;

  useEffect(() => {
    if (!selectedTemplateId && templates.length > 0) {
      setSelectedTemplateId(templates[0].id);
      setSelectedVersion(templates[0].versaoAtual);
    }
  }, [templates, selectedTemplateId]);

  const { data: versionData } = useQuery<{
    version: {
      templateId: string;
      versao: number;
      nomeArquivo: string;
      conteudoBase64: string;
      camposSchema: TemplateFieldSchema[];
      temPrescricao: boolean;
      templateNome: string;
      templateSlug: string;
    };
  }>({
    queryKey: ["template-version", selectedTemplateId, selectedVersion],
    enabled: Boolean(selectedTemplateId && selectedVersion),
    queryFn: async () => {
      const res = await fetch(
        `/api/templates/${selectedTemplateId}/versions/${selectedVersion}`
      );
      if (!res.ok) throw new Error("Erro ao carregar versão do modelo.");
      return res.json();
    },
  });

  const activeVersion = versionData?.version;
  const camposSchema = useMemo(
    () => activeVersion?.camposSchema || [],
    [activeVersion]
  );

  const form = useForm<ProntuarioFormValues>({
    resolver: zodResolver(prontuarioFormSchema),
    defaultValues: {
      templateId: "",
      templateVersao: 1,
      campos: {},
      medicamentos_oral: [],
      normalizar_caixa_alta: true,
    },
  });

  const { register, control, watch, setValue, getValues, reset, handleSubmit } = form;

  useEffect(() => {
    if (selectedTemplateId) {
      setValue("templateId", selectedTemplateId);
      setValue("templateVersao", selectedVersion);
    }
  }, [selectedTemplateId, selectedVersion, setValue]);

  useEffect(() => {
    if (editingId) return;
    if (camposSchema.some((f) => f.key === "dt_alta") && !getValues("campos.dt_alta")) {
      setValue("campos.dt_alta", getTodayLocalIsoDate());
    }
  }, [camposSchema, editingId, getValues, setValue]);

  const draftStorageKey = selectedTemplateId
    ? `prontoflow_draft:${user.userId}:${selectedTemplateId}`
    : "";

  // Restore auto-saved draft from localStorage when switching to a template (new record mode)
  useEffect(() => {
    if (!draftStorageKey || editingId) return;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (!raw) {
        setDraftRestored(false);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<ProntuarioFormValues>;
      const hasCampos =
        parsed.campos &&
        Object.values(parsed.campos).some((v) => typeof v === "string" && v.trim() !== "");
      const hasMeds =
        Array.isArray(parsed.medicamentos_oral) && parsed.medicamentos_oral.length > 0;

      if (hasCampos || hasMeds) {
        reset({
          templateId: selectedTemplateId,
          templateVersao: selectedVersion,
          campos: parsed.campos || {},
          medicamentos_oral: parsed.medicamentos_oral || [],
          normalizar_caixa_alta: parsed.normalizar_caixa_alta ?? true,
        });
        setDraftRestored(true);
      }
    } catch {
      // Ignore malformed draft
    }
  }, [draftStorageKey, editingId, selectedTemplateId, selectedVersion, reset]);

  // Run live pre-export checks as derived state
  const watchedCampos = watch("campos");
  const watchedMeds = watch("medicamentos_oral");
  const watchedUppercase = watch("normalizar_caixa_alta");

  // Auto-save draft to localStorage while typing
  useEffect(() => {
    if (!draftStorageKey || editingId) return;
    const hasCampos =
      watchedCampos &&
      Object.values(watchedCampos).some((v) => typeof v === "string" && v.trim() !== "");
    const hasMeds = Array.isArray(watchedMeds) && watchedMeds.length > 0;

    try {
      if (hasCampos || hasMeds) {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            campos: watchedCampos || {},
            medicamentos_oral: watchedMeds || [],
            normalizar_caixa_alta: watchedUppercase ?? true,
            updatedAt: Date.now(),
          })
        );
      }
    } catch {
      // Ignore quota errors
    }
  }, [draftStorageKey, editingId, watchedCampos, watchedMeds, watchedUppercase]);
  const warnings = useMemo(() => {
    if (camposSchema.length === 0) return [];
    return validateBeforeExport(watchedCampos || {}, camposSchema);
  }, [watchedCampos, camposSchema]);

  const saveAndExportMutation = useMutation({
    mutationFn: async (values: ProntuarioFormValues) => {
      if (!activeVersion) {
        throw new Error("Selecione um modelo .odt antes de exportar.");
      }

      const normalizedCampos = normalizeCamposForExport(
        values.campos,
        camposSchema,
        values.normalizar_caixa_alta
      );

      const payload: ProntuarioFormValues = {
        ...values,
        campos: normalizedCampos,
      };

      // 1. Save to PostgreSQL (Saída 1)
      const endpoint = editingId
        ? `/api/prontuarios/${editingId}`
        : "/api/prontuarios";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const saved = await res.json();
      if (!res.ok) throw new Error(saved.error || "Erro ao salvar prontuário.");

      // 2. Render & Download .odt client-side (Saída 2)
      const buffer = base64ToArrayBuffer(activeVersion.conteudoBase64);
      const processor = getDocumentProcessor("odt");
      const { blob } = await processor.renderDocument(buffer, {
        campos: normalizedCampos,
        medicamentos_oral: values.medicamentos_oral,
        normalizar_caixa_alta: values.normalizar_caixa_alta,
      });

      const filename = buildExportFilename({
        templateSlug: activeVersion.templateSlug,
        registro: normalizedCampos.registro || "SEMREG",
        ext: "odt",
      });
      saveAs(blob, filename);

      return { saved: saved.prontuario, filename };
    },
    onSuccess: ({ saved, filename }) => {
      if (draftStorageKey) {
        try {
          localStorage.removeItem(draftStorageKey);
        } catch {}
      }
      setDraftRestored(false);
      setEditingId(saved.id);
      queryClient.invalidateQueries({ queryKey: ["prontuarios"] });
      setStatusMessage(`Prontuário salvo e baixado: ${filename}`);
    },
  });

  function handleReopen(item: ProntuarioHistoryItem) {
    setEditingId(item.id);
    setSelectedTemplateId(item.templateId);
    setSelectedVersion(item.templateVersao);
    reset({
      templateId: item.templateId,
      templateVersao: item.templateVersao,
      campos: item.dadosJson.campos || {},
      medicamentos_oral: item.dadosJson.medicamentos_oral || [],
      normalizar_caixa_alta: item.dadosJson.normalizar_caixa_alta ?? true,
    });
    setActiveTab("fill");
    setStatusMessage(
      `Editando prontuário de ${item.nomePct} (v${item.templateVersao}).`
    );
  }

  function handleDuplicate(item: ProntuarioHistoryItem) {
    setEditingId(null);
    const targetTemplate = templates.find((t) => t.id === selectedTemplateId) || templates[0];
    const tplId = targetTemplate?.id || item.templateId;
    const tplVer = targetTemplate?.versaoAtual || item.templateVersao;

    setSelectedTemplateId(tplId);
    setSelectedVersion(tplVer);
    reset({
      templateId: tplId,
      templateVersao: tplVer,
      campos: { ...(item.dadosJson.campos || {}) },
      medicamentos_oral: [...(item.dadosJson.medicamentos_oral || [])],
      normalizar_caixa_alta: item.dadosJson.normalizar_caixa_alta ?? true,
    });
    setActiveTab("fill");
    setStatusMessage(
      `Dados clonados de ${item.nomePct}. Edite o necessário e salve como novo prontuário.`
    );
  }

  function handleNewBlank() {
    if (draftStorageKey) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}
    }
    setDraftRestored(false);
    setEditingId(null);
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (tpl) setSelectedVersion(tpl.versaoAtual);

    const emptyCampos: Record<string, string> = {};
    for (const field of camposSchema) {
      emptyCampos[field.key] =
        field.key === "dt_alta" ? getTodayLocalIsoDate() : "";
    }
    for (const key of Object.keys(getValues("campos") || {})) {
      if (!(key in emptyCampos)) {
        emptyCampos[key] = "";
      }
    }

    reset({
      templateId: selectedTemplateId,
      templateVersao: tpl?.versaoAtual || 1,
      campos: emptyCampos,
      medicamentos_oral: [],
      normalizar_caixa_alta: true,
    });
    setStatusMessage(null);
  }

  const criticalWarnings = warnings.filter(
    (w) => w.code === "REQUIRED_EMPTY" || w.code === "DATE_INCONSISTENT"
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight">ProntoFlow</span>
              <p className="text-[11px] text-muted-foreground leading-none">
                Prontuários .odt sem redigitação
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant={activeTab === "fill" ? "default" : "ghost"}
              onClick={() => setActiveTab("fill")}
            >
              <FilePlus2 className="h-4 w-4" />
              Preencher
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "history" ? "default" : "ghost"}
              onClick={() => setActiveTab("history")}
            >
              <History className="h-4 w-4" />
              Histórico
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "templates" ? "default" : "ghost"}
              onClick={() => setActiveTab("templates")}
            >
              <Layers className="h-4 w-4" />
              Modelos
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "profile" ? "default" : "ghost"}
              onClick={() => setActiveTab("profile")}
            >
              <UserCheck className="h-4 w-4" />
              Perfil
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "about" ? "default" : "ghost"}
              onClick={() => setActiveTab("about")}
            >
              <HelpCircle className="h-4 w-4" />
              Sobre
            </Button>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs text-muted-foreground">
              {user.name || user.email}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={onLogout}>
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
        {activeTab === "templates" && (
          <TemplateManager
            templates={templates}
            selectedTemplateId={selectedTemplateId}
            onSelectTemplate={(id) => {
              const targetDraftKey = `prontoflow_draft:${user.userId}:${id}`;
              try {
                localStorage.removeItem(targetDraftKey);
              } catch {}

              const tpl = templates.find((t) => t.id === id);
              const nextVersion = tpl?.versaoAtual || 1;

              const emptyCampos: Record<string, string> = {};
              for (const field of tpl?.latestVersion?.camposSchema || []) {
                emptyCampos[field.key] =
                  field.key === "dt_alta" ? getTodayLocalIsoDate() : "";
              }
              for (const key of Object.keys(getValues("campos") || {})) {
                if (!(key in emptyCampos)) {
                  emptyCampos[key] = "";
                }
              }

              setDraftRestored(false);
              setEditingId(null);
              setSelectedTemplateId(id);
              setSelectedVersion(nextVersion);
              reset({
                templateId: id,
                templateVersao: nextVersion,
                campos: emptyCampos,
                medicamentos_oral: [],
                normalizar_caixa_alta: true,
              });
              setStatusMessage(null);
              setActiveTab("fill");
            }}
          />
        )}

        {activeTab === "profile" && profile && (
          <DoctorProfilePanel profile={profile} templates={templates} />
        )}

        {activeTab === "history" && (
          <HistoryPanel
            templates={templates}
            onReopen={handleReopen}
            onDuplicate={handleDuplicate}
          />
        )}

        {activeTab === "about" && <AboutPanel />}

        {activeTab === "fill" && (
          <div className="space-y-5">
            {templates.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>Bem-vindo ao ProntoFlow</CardTitle>
                  <CardDescription>
                    Para começar, envie o modelo <code>.odt</code> do seu hospital com
                    tags como <code>{"{{nome_pct}}"}</code> e{" "}
                    <code>{"{{registro}}"}</code>.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button type="button" onClick={() => setActiveTab("templates")}>
                    <Layers className="h-4 w-4" />
                    Enviar primeiro modelo .odt
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <form
                onSubmit={handleSubmit((vals) => saveAndExportMutation.mutate(vals))}
                className="space-y-5"
              >
                {/* Top Controls Bar */}
                <Card>
                  <CardContent className="p-4 flex flex-wrap items-end justify-between gap-4">
                    <div className="flex flex-wrap items-end gap-3 flex-1">
                      <div className="min-w-[220px] flex-1 max-w-sm space-y-1">
                        <Label className="text-xs">Modelo de Documento</Label>
                        <select
                          value={selectedTemplateId}
                          onChange={(e) => {
                            const id = e.target.value;
                            const tpl = templates.find((t) => t.id === id);
                            setSelectedTemplateId(id);
                            if (tpl) setSelectedVersion(tpl.versaoAtual);
                          }}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nome} (v{t.versaoAtual})
                            </option>
                          ))}
                        </select>
                      </div>

                      {editingId && (
                        <Badge variant="warning" className="h-9 px-3">
                          Editando registro salvo
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={handleNewBlank}
                      >
                        Limpar / Novo
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {draftRestored && !editingId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50/80 px-4 py-2 text-xs text-amber-900">
                    <span>
                      Rascunho automático restaurado do navegador.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-amber-900 hover:bg-amber-100"
                      onClick={handleNewBlank}
                    >
                      Descartar rascunho
                    </Button>
                  </div>
                )}

                {statusMessage && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm text-primary">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{statusMessage}</span>
                  </div>
                )}

                {/* Dynamic Fields */}
                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle>Dados do Prontuário</CardTitle>
                      <CardDescription>
                        Campos duplicados no `.odt` são preenchidos uma única vez aqui.
                      </CardDescription>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        {...register("normalizar_caixa_alta")}
                        className="h-4 w-4 rounded border-input text-primary"
                      />
                      Nomes em CAIXA ALTA
                    </label>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {camposSchema
                        .filter((field) => field.key !== "dias_afast_ext")
                        .map((field) => {
                        const isWide = field.type === "textarea";
                        const displayLabel = getFriendlyFieldLabel(
                          field.key,
                          field.label
                        );
                        return (
                          <div
                            key={field.key}
                            className={`space-y-1.5 ${isWide ? "md:col-span-2" : ""}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Label htmlFor={`campo-${field.key}`}>
                                {displayLabel}
                                {field.required && (
                                  <span className="text-destructive ml-1">*</span>
                                )}
                              </Label>
                              <div className="flex items-center gap-1.5">
                                {field.occurrences > 1 && (
                                  <Badge variant="default" className="text-[10px]">
                                    {field.occurrences}x no doc
                                  </Badge>
                                )}
                                <code className="text-[10px] text-muted-foreground">
                                  {`{{${field.key}}}`}
                                </code>
                              </div>
                            </div>

                            <SuggestibleField
                              id={`campo-${field.key}`}
                              field={field}
                              registration={register(`campos.${field.key}`)}
                              currentValue={watchedCampos?.[field.key] || ""}
                              suggestions={getFieldSuggestions(
                                field,
                                profile,
                                selectedTemplateId,
                                Boolean(watchedUppercase)
                              )}
                              onSelectSuggestion={(val) => {
                                setValue(`campos.${field.key}`, val, {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                });
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Dynamic Prescription Loop */}
                {activeVersion?.temPrescricao && (
                  <PrescriptionEditor
                    control={control}
                    register={register}
                    customSnippets={profile?.snippetsPersonalizados || []}
                  />
                )}

                {/* Pre-export Validation Warnings */}
                {warnings.length > 0 && (
                  <div
                    className={`rounded-xl border p-4 space-y-1.5 ${
                      criticalWarnings.length > 0
                        ? "border-amber-400 bg-amber-50/80 text-amber-900"
                        : "border-border bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <span>
                        Verificação pré-exportação ({warnings.length} aviso
                        {warnings.length > 1 ? "s" : ""})
                      </span>
                    </div>
                    <ul className="list-disc pl-5 text-xs space-y-0.5">
                      {warnings.slice(0, 6).map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                      {warnings.length > 6 && (
                        <li>...e mais {warnings.length - 6} tag(s) vazia(s).</li>
                      )}
                    </ul>
                  </div>
                )}

                {saveAndExportMutation.error && (
                  <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                    {saveAndExportMutation.error.message}
                  </div>
                )}

                {/* Dual Output Action Bar */}
                <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-card/95 p-3.5 shadow-lg backdrop-blur">
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={() => setPreviewOpen(true)}
                    className="w-full sm:w-auto"
                  >
                    <Eye className="h-4 w-4" />
                    Pré-visualizar
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={saveAndExportMutation.isPending}
                    className="w-full sm:w-auto"
                  >
                    <Download className="h-4 w-4" />
                    {saveAndExportMutation.isPending
                      ? "Salvando e gerando .odt..."
                      : editingId
                      ? "Atualizar Prontuário e Baixar .odt"
                      : "Salvar Prontuário e Baixar .odt"}
                  </Button>
                </div>

                {activeVersion && (
                  <DocumentPreviewModal
                    open={previewOpen}
                    onClose={() => setPreviewOpen(false)}
                    onConfirmExport={() => {
                      setPreviewOpen(false);
                      handleSubmit((vals) => saveAndExportMutation.mutate(vals))();
                    }}
                    isExporting={saveAndExportMutation.isPending}
                    templateNome={activeVersion.templateNome}
                    templateSlug={activeVersion.templateSlug}
                    templateVersao={activeVersion.versao}
                    templateBase64={activeVersion.conteudoBase64}
                    camposSchema={camposSchema}
                    campos={watchedCampos || {}}
                    medicamentos={watch("medicamentos_oral") || []}
                    hasPrescriptionLoop={activeVersion.temPrescricao}
                    uppercaseNames={watch("normalizar_caixa_alta")}
                    warnings={warnings}
                  />
                )}
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
