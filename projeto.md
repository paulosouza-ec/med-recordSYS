Atue como um(a) Arquiteto(a) de Software e Desenvolvedor(a) Full-Stack Sênior. Preciso que você me ajude a projetar e implementar uma aplicação web chamada **ProntoFlow** (ou **AltaSync**) para automatizar o preenchimento de prontuários médicos (Resumos de Alta, Descrições Cirúrgicas, etc.), eliminando a redigitação de campos duplicados e padronizando prescrições.

## 1. Contexto e Objetivo
- **Dor atual:** O médico preenche prontuários em `.odt` (e eventualmente `.doc`/`.docx`) e precisa digitar informações idênticas várias vezes no mesmo documento (ex.: nome do paciente, número de registro/admissão, datas), além de formatar manualmente prescrições de uso oral.
- **Objetivo:** Permitir que o médico escolha ou suba um ou mais modelos **`.odt`** com tags `{{chave}}`, preencha cada dado **uma única vez** em uma interface web, monte prescrições em lista dinâmica padronizada, **salve o prontuário no sistema** (para busca, filtros e reedição) e **faça o download imediato** do arquivo `.odt` final preservando o layout original do hospital.
- **Autenticação:** Já possuo Auth configurado (login com Google). Estruture a autorização e o isolamento de dados por `user_id` em todas as rotas e queries.

## 2. Requisitos Funcionais (RF)

### RF01 — Gestão Multi-Template (`.odt` e compatibilidade com `.docx`)
- Suportar um ou **múltiplos modelos `.odt`** (mantendo a arquitetura extensível caso algum template futuro seja `.docx`).
- Permitir que o usuário autenticado **cadastre e faça upload de novos modelos `.odt`** contendo placeholders no formato `{{chave}}` (ex.: `{{nome_pct}}`, `{{idade_pct}}`, `{{registro}}`, `{{admissao}}`, `{{leito}}`, `{{alta}}`, `{{cirurgia_realizada}}`, `{{data_cirurgia}}`, `{{achado}}`, `{{cirurgiao}}`, `{{auxiliar_1}}`, `{{anestesista}}`).
- **Extração automática e campos espelhados:** O sistema deve abrir o ZIP do `.odt` (tratando `content.xml` e possíveis fragmentações XML geradas pelo LibreOffice/Writer em torno de `{{...}}`), extrair automaticamente as tags `{{...}}`, deduplicar chaves repetidas e gerar **um único campo no formulário** para cada chave — replicando o valor em todas as ocorrências do documento na hora de exportar.
- **Versionamento de modelos:** Registrar a versão de cada template enviado para que prontuários antigos continuem reproduzíveis mesmo após atualizações do modelo.

### RF02 — Prescrição Dinâmica Estruturada (Loop no Template)
- Suportar lista dinâmica para a seção de medicamentos (`USO ORAL`), seguindo a estrutura:
  ```text
  {#medicamentos_oral}
  {numero}. {nome_dose} {complemento}
  --- {posologia}

  {/medicamentos_oral}

Na interface, oferecer:
Botão "+ Adicionar medicamento" com os campos: nome_dose (ex.: NOVALGINA 1G), posologia (ex.: TOMAR UM COMPRIMIDO DE 6 EM 6 HORAS, SE DOR) e complemento opcional (ex.: USO CONTINUO).
Reordenação e remoção de itens, com numeração (numero) gerada automaticamente.
Snippets rápidos (ex.: medicações mais prescritas) que adicionam o item já preenchido para edição ágil.


RF03 — Preenchimento Inteligente e Produtividade
Presets/Perfil do médico: salvar dados recorrentes (CRM, assinatura por extenso, equipe padrão) para autopreenchimento.
Duplicar prontuário ("Criar a partir de"): clonar o JSON de um prontuário anterior (ex.: de cirurgia para resumo de alta) e editar apenas o que mudou.
Validações pré-exportação: alertar campos obrigatórios vazios, datas inconsistentes (ex.: alta anterior à admissão) e verificar se restou alguma tag {{...}} sem preenchimento.
Normalização: suporte opcional a caixa alta em nomes e formatação consistente de datas.


RF04 — Histórico, Persistência e Filtros
Persistir cada prontuário separando:
Colunas indexadas/filtráveis: id, user_id, template_id, template_versao, nome_pct, registro, data_admissao, data_alta, created_at, updated_at.
Payload flexível: dados_json (JSONB no PostgreSQL) armazenando todas as chaves dinâmicas e o array medicamentos_oral.
Tela de histórico com filtros combinados por nome_pct, registro, modelo e período.
Permitir reabrir/editar um prontuário salvo e gerar novamente o arquivo.

RF05 — Saída Dupla (Salvar no Sistema + Download Imediato)
Ao finalizar o preenchimento, o sistema deve executar duas ações:
Salvar no sistema: gravar os dados estruturados no banco de dados (com referência à versão exata do template .odt usado).
Exportar para download imediato: gerar e baixar o arquivo .odt preenchido com nome padronizado (ex.: YYYY-MM-DD_RESUMO_ALTA_REG123456.odt), preservando formatação, tabelas e quebras de linha.
Permitir baixar novamente o .odt a partir do histórico (gerando sob demanda a partir de template_versao + dados_json).
Deixar a arquitetura preparada para futura conversão automática para PDF no backend (ex.: LibreOffice headless em container Docker).

3. Requisitos Não Funcionais (RNF)
Privacidade e Segurança (LGPD / Sigilo Médico): isolamento estrito por user_id, comunicação via HTTPS, validação de entrada no client e no server, e minimização de dados sensíveis de pacientes em logs.
Experiência de Uso (UX): interface limpa, rápida e responsiva (uso em computador no hospital e tablet/celular).
Performance: priorizar leitura e geração do .odt client-side (no navegador) usando jszip/pizzip e file-saver para reduzir carga no servidor e evitar tráfego desnecessário de arquivos prontos.

4. Stack Tecnológica Obrigatória
Utilize uma stack moderna, tipada ponta a ponta e valorizada pelo mercado:
Framework: Next.js (App Router) com TypeScript
Estilização e UI: Tailwind CSS + shadcn/ui
Formulários e Validação: React Hook Form (useFieldArray para o loop medicamentos_oral) + Zod
Estado / Server State: TanStack Query
Banco de Dados: PostgreSQL (JSONB para dados_json + índices para filtros)
ORM: Prisma ou Drizzle ORM (escolha um e justifique brevemente)
Autenticação: Auth com Google já existente
Processamento de Documentos (Client-side): jszip (ou pizzip) + parser/normalizador de content.xml para .odt (com abstração para plugar docxtemplater em .docx no futuro) + file-saver
Infra e Qualidade: Docker (ambiente local / futura conversão para PDF via LibreOffice headless) e estrutura pronta para testes E2E com Playwright.
