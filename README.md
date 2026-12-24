# ProntoFlow

Aplicação web full-stack para automação de preenchimento de prontuários médicos em `.odt` (Resumos de Alta, Descrições Cirúrgicas, etc.), eliminando redigitação de campos duplicados e padronizando prescrições de uso oral.

## Stack Tecnológica

- **Framework**: Next.js (App Router) + TypeScript
- **UI**: Tailwind CSS + componentes no padrão shadcn/ui + Lucide Icons
- **Formulários e Validação**: React Hook Form (`useFieldArray` para `medicamentos_oral`) + Zod
- **Estado / Server State**: TanStack Query
- **Banco de Dados & ORM**: PostgreSQL (`JSONB` para `dados_json` + índices para filtros) com **Drizzle ORM** (escolhido pela tipagem nativa de colunas `jsonb`, controle direto de queries com isolamento por `user_id` e ausência de binários nativos no container)
- **Autenticação**: Google Identity Services (`google-auth-library`) + fallback por e-mail/senha com sessão HTTP-only assinada (`jose`)
- **Processamento `.odt` Client-side**: `jszip` + normalizador XML próprio para `content.xml` e `styles.xml` (com abstração `DocumentProcessor` pronta para `.docx` via `docxtemplater`) + `file-saver`
- **Infraestrutura & Testes**: Docker / Docker Compose (PostgreSQL 16 + LibreOffice headless preparado para conversão PDF futura), Vitest e Playwright.

## Executar com Docker (Recomendado)

```powershell
docker compose up --build
```

Após subir o banco, aplique o schema do Drizzle:

```powershell
npx drizzle-kit push
```

## Executar localmente

1. Instale as dependências: `npm install`
2. Configure o `.env` com `DATABASE_URL`, `SESSION_SECRET` e `GOOGLE_CLIENT_ID`.
3. Aplique o schema no PostgreSQL: `npm run db:push`
4. Inicie o servidor: `npm run dev` (acesse `http://127.0.0.1:4173`).

## Verificação

- Testes unitários (parser `.odt`, loop de prescrição, validações): `npm test`
- Checagem de tipos: `npm run typecheck`
- Build de produção: `npm run build`
- Testes E2E (com servidor ativo): `npm run test:e2e`
