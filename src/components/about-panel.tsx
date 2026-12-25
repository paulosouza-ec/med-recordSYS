"use client";

import {
  FileText,
  History,
  Layers,
  Pill,
  ShieldCheck,
  UserCheck,
  Wand2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AboutPanel() {
  return (
    <div className="max-w-4xl space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Como usar o ProntoFlow</CardTitle>
          <CardDescription>
            Guia rápido para automatizar o preenchimento de prontuários médicos em{" "}
            <code>.odt</code> sem redigitar campos repetidos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 text-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <FileText className="h-4 w-4 text-primary" />
                <span>1. Prepare seu modelo (.odt)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                No LibreOffice Writer, substitua os campos variáveis do documento do
                hospital por tags entre chaves duplas, como{" "}
                <code>{"{{nome_pct}}"}</code>, <code>{"{{registro}}"}</code>,{" "}
                <code>{"{{data_admissao}}"}</code>, <code>{"{{data_alta}}"}</code>. Se a
                mesma tag aparecer várias vezes no arquivo, você só preencherá uma vez.
              </p>
            </div>

            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <Pill className="h-4 w-4 text-primary" />
                <span>2. Prescrição dinâmica (opcional)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Para listas de medicamentos de uso oral, insira no modelo o bloco:
              </p>
              <pre className="rounded bg-muted p-2 text-[11px] font-mono overflow-x-auto">
{`{#medicamentos_oral}
{numero}. {nome_dose} {complemento}
--- {posologia}
{/medicamentos_oral}`}
              </pre>
            </div>

            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <Layers className="h-4 w-4 text-primary" />
                <span>3. Envie e versione na aba Modelos</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Suba o arquivo <code>.odt</code> na aba <strong>Modelos</strong>. O
                sistema detecta as tags automaticamente e permite vincular cada chave ao
                seu Perfil Médico. Ao atualizar um modelo, publique como nova versão para
                manter prontuários antigos reproduzíveis.
              </p>
            </div>

            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <UserCheck className="h-4 w-4 text-primary" />
                <span>4. Configure seu Perfil Médico</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Na aba <strong>Perfil</strong>, salve CRM, assinatura, equipe padrão e
                campos personalizados por modelo. Na hora de preencher, clique em{" "}
                <strong>Aplicar Perfil Médico</strong>.
              </p>
            </div>

            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <Wand2 className="h-4 w-4 text-primary" />
                <span>5. Preencha, Pré-visualize e Baixe</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                O formulário salva rascunho automático no navegador enquanto você digita.
                Use <strong>Pré-visualizar</strong> para conferir os dados e{" "}
                <strong>Salvar Prontuário e Baixar .odt</strong> para gravar no
                histórico e baixar o documento pronto.
              </p>
            </div>

            <div className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <History className="h-4 w-4 text-primary" />
                <span>6. Histórico, Filtros e Duplicação</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Na aba <strong>Histórico</strong>, filtre por paciente, registro, modelo,
                período ou chaves específicas do modelo. Você pode reabrir, usar{" "}
                <strong>Criar a partir de</strong> para reaproveitar dados ou baixar o{" "}
                <code>.odt</code> novamente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
            <span>
              <strong>Privacidade e LGPD:</strong> Todos os modelos, perfis e
              prontuários são isolados estritamente pela sua conta (<code>user_id</code>).
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
