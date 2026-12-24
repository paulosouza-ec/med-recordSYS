"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Pencil, Plus, Save, Trash2, UserCheck } from "lucide-react";
import type { EquipePadrao, MedicationSnippet } from "@/db/schema";
import type { TemplateListItem } from "./template-manager";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface DoctorProfileData {
  crm: string;
  assinaturaExtenso: string;
  equipePadrao: EquipePadrao;
  customPresets: Record<string, string>;
  snippetsPersonalizados: MedicationSnippet[];
}

interface CompactSelectOption {
  value: string;
  label: string;
}

function CompactSelect({
  id,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  id?: string;
  value: string;
  options: CompactSelectOption[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <span className="truncate text-left">
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>

      {open && options.length > 0 && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`flex w-full items-center rounded-sm px-2.5 py-1.5 text-left text-xs transition hover:bg-accent hover:text-accent-foreground ${
                opt.value === value ? "bg-accent font-medium text-accent-foreground" : ""
              }`}
            >
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface DoctorProfilePanelProps {
  profile: DoctorProfileData;
  templates: TemplateListItem[];
}

export function DoctorProfilePanel({ profile, templates }: DoctorProfilePanelProps) {
  const queryClient = useQueryClient();
  const [crm, setCrm] = useState(profile.crm || "");
  const [assinaturaExtenso, setAssinaturaExtenso] = useState(
    profile.assinaturaExtenso || ""
  );
  const [cirurgiao, setCirurgiao] = useState(profile.equipePadrao?.cirurgiao || "");
  const [auxiliar1, setAuxiliar1] = useState(profile.equipePadrao?.auxiliar_1 || "");
  const [auxiliar2, setAuxiliar2] = useState(profile.equipePadrao?.auxiliar_2 || "");
  const [anestesista, setAnestesista] = useState(
    profile.equipePadrao?.anestesista || ""
  );
  const [customPresets, setCustomPresets] = useState<
    Array<{ storageKey: string; templateId: string; key: string; value: string }>
  >(() =>
    Object.entries(profile.customPresets || {}).map(([storageKey, value]) => {
      const colonIdx = storageKey.indexOf(":");
      if (colonIdx > 0) {
        return {
          storageKey,
          templateId: storageKey.slice(0, colonIdx),
          key: storageKey.slice(colonIdx + 1),
          value,
        };
      }
      return { storageKey, templateId: "", key: storageKey, value };
    })
  );
  const [selectedTplId, setSelectedTplId] = useState<string>(
    () => templates[0]?.id || ""
  );
  const selectedTpl = templates.find((t) => t.id === selectedTplId) || templates[0];
  const availableKeys = selectedTpl?.latestVersion?.camposSchema || [];

  const [newKey, setNewKey] = useState<string>(
    () => availableKeys[0]?.key || ""
  );
  const [newValue, setNewValue] = useState("");
  const [editingStorageKey, setEditingStorageKey] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!selectedTplId && templates[0]?.id) {
      setSelectedTplId(templates[0].id);
    }
  }, [templates, selectedTplId]);

  useEffect(() => {
    if (availableKeys.length > 0 && !availableKeys.some((k) => k.key === newKey)) {
      setNewKey(availableKeys[0].key);
    }
  }, [selectedTplId, availableKeys, newKey]);

  useEffect(() => {
    setCrm(profile.crm || "");
    setAssinaturaExtenso(profile.assinaturaExtenso || "");
    setCirurgiao(profile.equipePadrao?.cirurgiao || "");
    setAuxiliar1(profile.equipePadrao?.auxiliar_1 || "");
    setAuxiliar2(profile.equipePadrao?.auxiliar_2 || "");
    setAnestesista(profile.equipePadrao?.anestesista || "");
    setCustomPresets(
      Object.entries(profile.customPresets || {}).map(([storageKey, value]) => {
        const colonIdx = storageKey.indexOf(":");
        if (colonIdx > 0) {
          return {
            storageKey,
            templateId: storageKey.slice(0, colonIdx),
            key: storageKey.slice(colonIdx + 1),
            value,
          };
        }
        return { storageKey, templateId: "", key: storageKey, value };
      })
    );
  }, [profile]);

  function handleAddPreset() {
    setPresetError(null);
    const tplId = selectedTpl?.id || "";
    const cleanKey = newKey.trim().replace(/[{}]/g, "");
    const cleanVal = newValue.trim();
    if (!tplId || !cleanKey || !cleanVal) return;

    const storageKey = `${tplId}:${cleanKey}`;
    const alreadyExists = customPresets.some(
      (p) => p.storageKey === storageKey && p.storageKey !== editingStorageKey
    );
    if (alreadyExists) {
      setPresetError(
        `O campo {{${cleanKey}}} já existe para este modelo. Use o ícone de editar para alterá-lo.`
      );
      return;
    }

    setCustomPresets((prev) => {
      if (editingStorageKey) {
        return prev.map((p) =>
          p.storageKey === editingStorageKey
            ? { storageKey, templateId: tplId, key: cleanKey, value: cleanVal }
            : p
        );
      }
      return [...prev, { storageKey, templateId: tplId, key: cleanKey, value: cleanVal }];
    });
    setEditingStorageKey(null);
    setNewValue("");
  }

  function handleEditPreset(item: {
    storageKey: string;
    templateId: string;
    key: string;
    value: string;
  }) {
    setPresetError(null);
    setEditingStorageKey(item.storageKey);
    if (item.templateId) setSelectedTplId(item.templateId);
    setNewKey(item.key);
    setNewValue(item.value);
  }

  function handleRemovePreset(storageKeyToRemove: string) {
    setPresetError(null);
    if (editingStorageKey === storageKeyToRemove) {
      setEditingStorageKey(null);
      setNewValue("");
    }
    setCustomPresets((prev) =>
      prev.filter((p) => p.storageKey !== storageKeyToRemove)
    );
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const customPresetsObj: Record<string, string> = {};
      for (const item of customPresets) {
        if (item.storageKey.trim() && item.value.trim()) {
          customPresetsObj[item.storageKey.trim()] = item.value.trim();
        }
      }

      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crm,
          assinaturaExtenso,
          equipePadrao: {
            cirurgiao,
            auxiliar_1: auxiliar1,
            auxiliar_2: auxiliar2,
            anestesista,
          },
          customPresets: customPresetsObj,
          snippetsPersonalizados: profile.snippetsPersonalizados || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar perfil.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    },
  });

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-primary" />
          Perfil Médico e Equipe Padrão (Autopreenchimento)
        </CardTitle>
        <CardDescription>
          Salve seus dados recorrentes para preencher automaticamente CRM, assinatura e
          equipe cirúrgica em qualquer prontuário.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="prof-crm">CRM</Label>
            <Input
              id="prof-crm"
              value={crm}
              onChange={(e) => setCrm(e.target.value)}
              placeholder="Ex.: CRM/SP 123456"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prof-assinatura">Assinatura por Extenso</Label>
            <Input
              id="prof-assinatura"
              value={assinaturaExtenso}
              onChange={(e) => setAssinaturaExtenso(e.target.value)}
              placeholder="Ex.: Dr. João Silva - Cirurgia Geral"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
          <div className="space-y-1.5">
            <Label htmlFor="prof-cirurgiao">Cirurgião Padrão (`cirurgiao`)</Label>
            <Input
              id="prof-cirurgiao"
              value={cirurgiao}
              onChange={(e) => setCirurgiao(e.target.value)}
              placeholder="Nome do cirurgião"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prof-aux1">1º Auxiliar (`auxiliar_1`)</Label>
            <Input
              id="prof-aux1"
              value={auxiliar1}
              onChange={(e) => setAuxiliar1(e.target.value)}
              placeholder="Nome do 1º auxiliar"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prof-aux2">2º Auxiliar (`auxiliar_2`)</Label>
            <Input
              id="prof-aux2"
              value={auxiliar2}
              onChange={(e) => setAuxiliar2(e.target.value)}
              placeholder="Nome do 2º auxiliar"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prof-anest">Anestesista (`anestesista`)</Label>
            <Input
              id="prof-anest"
              value={anestesista}
              onChange={(e) => setAnestesista(e.target.value)}
              placeholder="Nome do anestesista"
            />
          </div>
        </div>

        {/* Custom Presets */}
        <div className="space-y-3 pt-3 border-t">
          <div>
            <Label className="text-sm font-semibold">
              Campos Personalizados de Autopreenchimento
            </Label>
            <p className="text-xs text-muted-foreground">
              Adicione qualquer tag <code>{"{{chave}}"}</code> dos seus modelos (ex.:{" "}
              <code>hospital</code>, <code>setor</code>, <code>telefone</code>) para
              preencher automaticamente.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-4 space-y-1">
              <Label htmlFor="custom-tpl" className="text-xs">
                Modelo
              </Label>
              <CompactSelect
                id="custom-tpl"
                value={selectedTpl?.id || ""}
                placeholder="Nenhum modelo cadastrado"
                disabled={templates.length === 0}
                options={templates.map((t) => ({
                  value: t.id,
                  label: `${t.nome} (v${t.versaoAtual})`,
                }))}
                onChange={(nextId) => {
                  setSelectedTplId(nextId);
                  const nextTpl = templates.find((t) => t.id === nextId);
                  const nextFields = nextTpl?.latestVersion?.camposSchema || [];
                  setNewKey(nextFields[0]?.key || "");
                }}
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <Label htmlFor="custom-key" className="text-xs">
                Chave no modelo
              </Label>
              <CompactSelect
                id="custom-key"
                value={newKey}
                placeholder="Sem chaves"
                disabled={availableKeys.length === 0}
                options={availableKeys.map((f) => ({
                  value: f.key,
                  label: `${f.label} ({{${f.key}}})`,
                }))}
                onChange={(val) => setNewKey(val)}
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <Label htmlFor="custom-val" className="text-xs">
                Valor padrão
              </Label>
              <Input
                id="custom-val"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Ex.: Hospital Santa Casa"
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleAddPreset}
                disabled={!newKey.trim() || !newValue.trim()}
              >
                <Plus className="h-4 w-4" />
                {editingStorageKey ? "Atualizar" : "Adicionar"}
              </Button>
            </div>
          </div>

          {presetError && (
            <p className="text-xs text-destructive">{presetError}</p>
          )}

          {customPresets.length > 0 && (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {customPresets.map((item) => {
                const tplName = templates.find((t) => t.id === item.templateId)?.nome;
                return (
                  <div
                    key={item.storageKey}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {tplName && (
                        <span className="text-xs font-medium text-muted-foreground">
                          {tplName}:
                        </span>
                      )}
                      <code className="rounded bg-background px-1.5 py-0.5 text-xs font-mono border">
                        {`{{${item.key}}}`}
                      </code>
                      <span className="truncate">{item.value}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleEditPreset(item)}
                        title="Editar campo personalizado"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => handleRemovePreset(item.storageKey)}
                        title="Remover campo personalizado"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Salvando..." : "Salvar Perfil"}
          </Button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              <Check className="h-3.5 w-3.5" />
              Perfil salvo com sucesso!
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
