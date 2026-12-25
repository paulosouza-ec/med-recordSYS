"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Pencil, Plus, Save, Sparkles, Trash2, X } from "lucide-react";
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
  customPresets: Record<string, string | string[]>;
  snippetsPersonalizados: MedicationSnippet[];
}

interface CustomPresetItem {
  id: string;
  storageKey: string;
  templateId: string;
  key: string;
  value: string;
}

function parseCustomPresets(
  raw: Record<string, string | string[]> | undefined
): CustomPresetItem[] {
  const items: CustomPresetItem[] = [];
  for (const [storageKey, rawValue] of Object.entries(raw || {})) {
    const colonIdx = storageKey.indexOf(":");
    const templateId = colonIdx > 0 ? storageKey.slice(0, colonIdx) : "";
    const key = colonIdx > 0 ? storageKey.slice(colonIdx + 1) : storageKey;
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    values.forEach((val, idx) => {
      const cleanVal = typeof val === "string" ? val.trim() : "";
      if (!cleanVal) return;
      items.push({
        id: `${storageKey}::${idx}::${cleanVal}`,
        storageKey,
        templateId,
        key,
        value: cleanVal,
      });
    });
  }
  return items;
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
  const [customPresets, setCustomPresets] = useState<CustomPresetItem[]>(() =>
    parseCustomPresets(profile.customPresets)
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
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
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
    setCustomPresets(parseCustomPresets(profile.customPresets));
  }, [profile]);

  const groupedPresets = useMemo(() => {
    const groups = new Map<
      string,
      {
        storageKey: string;
        templateId: string;
        templateName: string;
        key: string;
        items: CustomPresetItem[];
      }
    >();
    for (const item of customPresets) {
      const existing = groups.get(item.storageKey);
      if (existing) {
        existing.items.push(item);
      } else {
        const tplName =
          templates.find((t) => t.id === item.templateId)?.nome ||
          (item.templateId ? "Modelo removido" : "Geral");
        groups.set(item.storageKey, {
          storageKey: item.storageKey,
          templateId: item.templateId,
          templateName: tplName,
          key: item.key,
          items: [item],
        });
      }
    }
    return Array.from(groups.values());
  }, [customPresets, templates]);

  function handleAddPreset() {
    setPresetError(null);
    const tplId = selectedTpl?.id || "";
    const cleanKey = newKey.trim().replace(/[{}]/g, "");
    const cleanVal = newValue.trim();
    if (!tplId || !cleanKey || !cleanVal) return;

    const storageKey = `${tplId}:${cleanKey}`;
    const alreadyExists = customPresets.some(
      (p) =>
        p.storageKey === storageKey &&
        p.value.toLowerCase() === cleanVal.toLowerCase() &&
        p.id !== editingItemId
    );
    if (alreadyExists) {
      setPresetError(
        `O valor "${cleanVal}" já está cadastrado para {{${cleanKey}}} neste modelo.`
      );
      return;
    }

    setCustomPresets((prev) => {
      if (editingItemId) {
        return prev.map((p) =>
          p.id === editingItemId
            ? {
                id: `${storageKey}::${Date.now()}::${cleanVal}`,
                storageKey,
                templateId: tplId,
                key: cleanKey,
                value: cleanVal,
              }
            : p
        );
      }
      return [
        ...prev,
        {
          id: `${storageKey}::${Date.now()}::${cleanVal}`,
          storageKey,
          templateId: tplId,
          key: cleanKey,
          value: cleanVal,
        },
      ];
    });
    setEditingItemId(null);
    setNewValue("");
  }

  function handleEditPreset(item: CustomPresetItem) {
    setPresetError(null);
    setEditingItemId(item.id);
    if (item.templateId) setSelectedTplId(item.templateId);
    setNewKey(item.key);
    setNewValue(item.value);
  }

  function handleRemovePreset(itemIdToRemove: string) {
    setPresetError(null);
    if (editingItemId === itemIdToRemove) {
      setEditingItemId(null);
      setNewValue("");
    }
    setCustomPresets((prev) => prev.filter((p) => p.id !== itemIdToRemove));
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const customPresetsObj: Record<string, string[]> = {};
      for (const item of customPresets) {
        const k = item.storageKey.trim();
        const v = item.value.trim();
        if (!k || !v) continue;
        if (!customPresetsObj[k]) {
          customPresetsObj[k] = [];
        }
        if (!customPresetsObj[k].includes(v)) {
          customPresetsObj[k].push(v);
        }
      }

      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crm: profile.crm || "",
          assinaturaExtenso: profile.assinaturaExtenso || "",
          equipePadrao: profile.equipePadrao || {},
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
          <Sparkles className="h-4 w-4 text-primary" />
          Campos Personalizados de Autopreenchimento
        </CardTitle>
        <CardDescription>
          Cadastre um ou mais valores sugeridos para qualquer tag{" "}
          <code>{"{{chave}}"}</code> dos seus modelos (ex.: <code>hospital</code>,{" "}
          <code>setor</code>, <code>cirurgiao</code>). Ao digitar no prontuário, as
          opções aparecerão automaticamente como sugestão.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Add / Edit Form */}
        <div className="rounded-lg border bg-muted/20 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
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
                Valor sugerido
              </Label>
              <Input
                id="custom-val"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddPreset();
                  }
                }}
                placeholder="Ex.: Hospital Santa Casa"
              />
            </div>
            <div className="sm:col-span-2 flex gap-1">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleAddPreset}
                disabled={!newKey.trim() || !newValue.trim()}
              >
                <Plus className="h-4 w-4" />
                {editingItemId ? "Atualizar" : "Adicionar"}
              </Button>
              {editingItemId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditingItemId(null);
                    setNewValue("");
                    setPresetError(null);
                  }}
                  title="Cancelar edição"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {presetError && (
            <p className="text-xs text-destructive">{presetError}</p>
          )}
        </div>

        {/* Grouped List */}
        {groupedPresets.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
            Nenhum valor personalizado cadastrado ainda. Selecione um modelo e uma chave
            acima para começar.
          </div>
        ) : (
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {groupedPresets.map((group) => (
              <div
                key={group.storageKey}
                className="rounded-lg border bg-background p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 border-b pb-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-medium text-muted-foreground">
                      {group.templateName}
                    </span>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono border">
                      {`{{${group.key}}}`}
                    </code>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {group.items.length}{" "}
                    {group.items.length === 1 ? "sugestão" : "sugestões"}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-muted/30 px-2.5 py-1.5 text-sm"
                    >
                      <span className="truncate">{item.value}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleEditPreset(item)}
                          title="Editar sugestão"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => handleRemovePreset(item.id)}
                          title="Remover sugestão"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Salvando..." : "Salvar Sugestões"}
          </Button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              <Check className="h-3.5 w-3.5" />
              Sugestões salvas com sucesso!
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
