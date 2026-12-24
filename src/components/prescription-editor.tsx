"use client";

import { useFieldArray, type Control, type UseFormRegister } from "react-hook-form";
import { ArrowDown, ArrowUp, Pill, Plus, Sparkles, Trash2 } from "lucide-react";
import type { MedicationSnippet } from "@/db/schema";
import { DEFAULT_MEDICATION_SNIPPETS } from "@/lib/snippets";
import type { ProntuarioFormValues } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface PrescriptionEditorProps {
  control: Control<ProntuarioFormValues>;
  register: UseFormRegister<ProntuarioFormValues>;
  customSnippets?: MedicationSnippet[];
}

export function PrescriptionEditor({
  control,
  register,
  customSnippets = [],
}: PrescriptionEditorProps) {
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: "medicamentos_oral",
  });

  const allSnippets = [...customSnippets, ...DEFAULT_MEDICATION_SNIPPETS];

  function handleAddSnippet(snippet: MedicationSnippet) {
    append({
      nome_dose: snippet.nome_dose,
      complemento: snippet.complemento || "",
      posologia: snippet.posologia,
    });
  }

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Pill className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">
              Prescrição Dinâmica — USO ORAL
            </h3>
            <p className="text-xs text-muted-foreground">
              Numeração automática e formatação padronizada para{" "}
              <code className="text-[11px]">{"{#medicamentos_oral}"}</code>
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() =>
            append({
              nome_dose: "",
              complemento: "",
              posologia: "",
            })
          }
        >
          <Plus className="h-4 w-4" />
          Adicionar medicamento
        </Button>
      </div>

      {/* Quick Snippets */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Snippets rápidos (clique para adicionar):</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {allSnippets.map((snippet) => (
            <button
              key={snippet.id}
              type="button"
              onClick={() => handleAddSnippet(snippet)}
              className="inline-flex items-center gap-1 rounded-full border bg-secondary/60 px-2.5 py-1 text-xs font-medium text-secondary-foreground transition hover:bg-accent hover:text-accent-foreground"
            >
              <Plus className="h-3 w-3" />
              {snippet.titulo}
            </button>
          ))}
        </div>
      </div>

      {/* Medication Items */}
      {fields.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhum medicamento adicionado. Clique em{" "}
          <strong>&ldquo;+ Adicionar medicamento&rdquo;</strong> ou escolha um snippet acima.
        </div>
      ) : (
        <div className="space-y-3">
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="rounded-lg border bg-background p-3 sm:p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge variant="default" className="font-semibold">
                  Item {index + 1}
                </Badge>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                    title="Mover para cima"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                    title="Mover para baixo"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:text-destructive"
                    onClick={() => remove(index)}
                    title="Remover medicamento"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Medicamento e Dose</Label>
                  <Input
                    {...register(`medicamentos_oral.${index}.nome_dose`)}
                    placeholder="Ex.: NOVALGINA 1G"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Complemento (opcional)</Label>
                  <Input
                    {...register(`medicamentos_oral.${index}.complemento`)}
                    placeholder="Ex.: USO CONTÍNUO"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Posologia</Label>
                <Input
                  {...register(`medicamentos_oral.${index}.posologia`)}
                  placeholder="Ex.: TOMAR UM COMPRIMIDO DE 6 EM 6 HORAS, SE DOR"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
