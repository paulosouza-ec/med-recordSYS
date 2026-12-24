# Prontuário PDF

Aplicação web para detectar campos em PDFs, preenchê-los no navegador e salvar os PDFs gerados em uma biblioteca privada por usuário. O detector funciona sem LLM; a análise e o preenchimento do PDF acontecem localmente no navegador.

## Executar localmente

Requer Node.js 20 ou superior.

1. Instale as dependências:

   ```powershell
   npm install
   ```

2. Crie o arquivo de configuração e gere uma chave exclusiva de 32 bytes:

   ```powershell
   Copy-Item .env.example .env
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Coloque o valor gerado em `DATA_ENCRYPTION_KEY` no `.env`. Mantenha essa chave privada; sem ela, os PDFs e os metadados salvos não podem ser recuperados.

Se o diretório `DATA_DIR` já tiver contas ou documentos, restaure a chave original em vez de gerar outra. Uma chave diferente impede que os dados existentes sejam localizados ou descriptografados.

4. Inicie o servidor e abra `http://127.0.0.1:4173`:

   ```powershell
   npm start
   ```

Os dados persistentes ficam em `DATA_DIR` (por padrão, `./data`). Cada conta acessa somente seus próprios documentos. O PDF preenchido é baixado e salvo automaticamente após a geração; PDFs e metadados dos campos são criptografados antes de serem gravados no SQLite.

## Entrar com Google

Para habilitar o botão Google, crie um cliente OAuth do tipo **Aplicativo da Web** no Google Cloud Console. Adicione a origem exata do app (por exemplo, `http://127.0.0.1:4173` para desenvolvimento) às origens JavaScript autorizadas e defina o ID do cliente em `GOOGLE_CLIENT_ID` no `.env`. O servidor valida o token de identidade e só aceita contas com e-mail verificado. Sem essa configuração, o acesso por e-mail e senha continua disponível.

## Hospedagem privada

Configure `NODE_ENV=production`, `APP_ORIGIN` com a URL HTTPS pública exata, `DATA_ENCRYPTION_KEY` como segredo do host e `DATA_DIR` em um volume persistente. Use TLS em um proxy reverso confiável; defina `TRUST_PROXY=1` somente quando o servidor estiver atrás desse proxy. Faça backups protegidos do banco e mantenha uma cópia segura da chave separada do volume. A chave não pode ser recuperada pelo sistema se for perdida.

O cadastro é aberto e os documentos são privados por conta. Não use dados médicos reais em uma hospedagem sem HTTPS, controle de acesso ao host, armazenamento persistente e backups seguros configurados.

## Verificação

```powershell
npm test
```
