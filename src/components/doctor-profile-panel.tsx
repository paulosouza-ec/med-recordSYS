"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Save, UserCheck } from "lucide-react";
import type { EquipePadrao, MedicationSnippet } from "@/db/schema";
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

interface DoctorProfilePanelProps {
  profile: DoctorProfileData;
}

export function DoctorProfilePanel({ profile }: DoctorProfilePanelProps) {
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
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setCrm(profile.crm || "");
    setAssinaturaExtenso(profile.assinaturaExtenso || "");
    setCirurgiao(profile.equipePadrao?.cirurgiao || "");
    setAuxiliar1(profile.equipePadrao?.auxiliar_1 || "");
    setAuxiliar2(profile.equipePadrao?.auxiliar_2 || "");
    setAnestesista(profile.equipePadrao?.anestesista || "");
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async () => {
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
          customPresets: profile.customPresets || {},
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
