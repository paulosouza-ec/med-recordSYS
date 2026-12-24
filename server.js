require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const express = require("express");
const multer = require("multer");
const Database = require("better-sqlite3");

const scrypt = promisify(crypto.scrypt);
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function getEncryptionKey(value) {
  if (!/^[\da-f]{64}$/i.test(value || "")) {
    throw new Error("Set DATA_ENCRYPTION_KEY to a randomly generated 32-byte hex key.");
  }
  return Buffer.from(value, "hex");
}

function encrypt(value, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), ciphertext]);
}

function decrypt(value, key) {
  const data = Buffer.from(value);
  if (data.length < 29 || data[0] !== 1) throw new Error("Encrypted data has an invalid format.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, data.subarray(1, 13));
  decipher.setAuthTag(data.subarray(13, 29));
  return Buffer.concat([decipher.update(data.subarray(29)), decipher.final()]);
}

function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

function validEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function hashPassword(password, salt) {
  return scrypt(password, salt, 64, SCRYPT_OPTIONS);
}

function createApp(options = {}) {
  const production = options.production ?? process.env.NODE_ENV === "production";
  const port = Number(process.env.PORT || 4173);
  const configuredOrigin = options.origin || process.env.APP_ORIGIN;
  if (production && (!configuredOrigin || new URL(configuredOrigin).protocol !== "https:")) {
    throw new Error("Production requires APP_ORIGIN to be an HTTPS URL.");
  }

  const encryptionKey = getEncryptionKey(options.encryptionKey || process.env.DATA_ENCRYPTION_KEY);
  const dataDirectory = path.resolve(options.dataDir || process.env.DATA_DIR || path.join(__dirname, "data"));
  fs.mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
  const database = new Database(path.join(dataDirectory, "medical-record.sqlite"));
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.pragma("secure_delete = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email_lookup TEXT NOT NULL UNIQUE,
      email_encrypted BLOB NOT NULL,
      password_salt BLOB NOT NULL,
      password_hash BLOB NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      encrypted_pdf BLOB NOT NULL,
      encrypted_metadata BLOB NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS documents_owner_created_idx ON documents(owner_user_id, created_at DESC);
  `);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", process.env.TRUST_PROXY === "1" ? 1 : false);
  app.use((request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; worker-src 'self' blob: https://cdnjs.cloudflare.com; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    );
    if (production) response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });
  app.use(express.json({ limit: "32kb", strict: true }));

  const cookieName = production ? "__Host-medical-session" : "medical-session";
  const secureCookie = production ? "; Secure" : "";
  const setSessionCookie = (response, token) => {
    response.setHeader(
      "Set-Cookie",
      `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_MS / 1000}${secureCookie}`
    );
  };
  const clearSessionCookie = (response) => {
    response.setHeader(
      "Set-Cookie",
      `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureCookie}`
    );
  };

  const rateLimits = new Map();
  function authRateLimit(request, response, next) {
    const now = Date.now();
    const key = `${request.ip}:${request.path}`;
    const current = rateLimits.get(key);
    if (!current || now - current.startedAt >= 15 * 60 * 1000) {
      rateLimits.set(key, { startedAt: now, count: 1 });
      next();
      return;
    }
    if (current.count >= 10) {
      response.setHeader("Retry-After", String(Math.ceil((current.startedAt + 15 * 60 * 1000 - now) / 1000)));
      response.status(429).json({ error: "Muitas tentativas. Aguarde antes de tentar novamente." });
      return;
    }
    current.count += 1;
    next();
  }

  function requireSameOrigin(request, response, next) {
    const expectedOrigin = configuredOrigin || `${request.protocol}://${request.get("host")}`;
    if (request.get("origin") !== expectedOrigin) {
      response.status(403).json({ error: "Origem da solicitação não permitida." });
      return;
    }
    next();
  }

  function getCookie(request, name) {
    const cookies = (request.headers.cookie || "").split(";");
    const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
    return cookie ? cookie.slice(name.length + 1) : "";
  }

  function requireAuth(request, response, next) {
    const token = getCookie(request, cookieName);
    if (!/^[\da-f]{64}$/i.test(token)) {
      response.status(401).json({ error: "Faça login para continuar." });
      return;
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = database.prepare(
      "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?"
    ).get(tokenHash);
    if (!session || session.expires_at <= Date.now()) {
      if (session) database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      response.status(401).json({ error: "Sua sessão expirou. Entre novamente." });
      return;
    }
    const user = database.prepare(
      "SELECT id, email_encrypted FROM users WHERE id = ?"
    ).get(session.user_id);
    if (!user) {
      response.status(401).json({ error: "Faça login para continuar." });
      return;
    }
    request.user = {
      id: user.id,
      email: decrypt(user.email_encrypted, encryptionKey).toString("utf8")
    };
    request.sessionTokenHash = tokenHash;
    next();
  }

  function createSession(userId, response) {
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = Date.now() + SESSION_TTL_MS;
    database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
    database.prepare(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
    ).run(crypto.createHash("sha256").update(token).digest("hex"), userId, expiresAt);
    setSessionCookie(response, token);
  }

  function emailLookup(email) {
    return crypto.createHmac("sha256", encryptionKey).update(email).digest("hex");
  }

  app.get(["/", "/index.html"], (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.sendFile(path.join(__dirname, "index.html"));
  });
  app.get("/app.js", (request, response) => response.sendFile(path.join(__dirname, "app.js")));
  app.get("/styles.css", (request, response) => response.sendFile(path.join(__dirname, "styles.css")));

  app.post("/api/auth/register", requireSameOrigin, authRateLimit, async (request, response) => {
    const body = request.body || {};
    const email = normalizeEmail(body.email);
    const password = body.password;
    if (!validEmail(email)) {
      response.status(400).json({ error: "Informe um e-mail válido." });
      return;
    }
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      response.status(400).json({ error: "A senha deve ter entre 12 e 128 caracteres." });
      return;
    }

    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16);
    const passwordHash = await hashPassword(password, salt);
    const timestamp = Date.now();
    try {
      database.prepare(`
        INSERT INTO users (id, email_lookup, email_encrypted, password_salt, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, emailLookup(email), encrypt(Buffer.from(email), encryptionKey), salt, passwordHash, timestamp);
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        response.status(409).json({ error: "Já existe uma conta com este e-mail." });
        return;
      }
      throw error;
    }
    createSession(id, response);
    response.status(201).json({ user: { id, email } });
  });

  app.post("/api/auth/login", requireSameOrigin, authRateLimit, async (request, response) => {
    const body = request.body || {};
    const email = normalizeEmail(body.email);
    const password = body.password;
    if (!validEmail(email) || typeof password !== "string" || password.length > 128) {
      response.status(401).json({ error: "E-mail ou senha incorretos." });
      return;
    }
    const user = database.prepare(
      "SELECT id, email_encrypted, password_salt, password_hash FROM users WHERE email_lookup = ?"
    ).get(emailLookup(email));
    const salt = user ? user.password_salt : Buffer.alloc(16);
    const expectedHash = user ? user.password_hash : await hashPassword("invalid account password", salt);
    const submittedHash = await hashPassword(password, salt);
    const validPassword = crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(submittedHash));
    if (!user || !validPassword) {
      response.status(401).json({ error: "E-mail ou senha incorretos." });
      return;
    }
    createSession(user.id, response);
    response.json({
      user: {
        id: user.id,
        email: decrypt(user.email_encrypted, encryptionKey).toString("utf8")
      }
    });
  });

  app.get("/api/auth/me", requireAuth, (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ user: request.user });
  });

  app.post("/api/auth/logout", requireSameOrigin, requireAuth, (request, response) => {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(request.sessionTokenHash);
    clearSessionCookie(response);
    response.status(204).end();
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PDF_BYTES, files: 1, fields: 1, fieldSize: 64 * 1024, parts: 2 }
  });

  function parseDocumentMetadata(raw, originalName) {
    let metadata;
    try {
      metadata = JSON.parse(raw);
    } catch {
      throw Object.assign(new Error("Os metadados do documento são inválidos."), { status: 400 });
    }
    const sourceName = typeof metadata.name === "string" ? metadata.name : originalName;
    const safeName = path.basename(sourceName.replace(/\\/g, "/"))
      .replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
    if (!safeName || !safeName.toLowerCase().endsWith(".pdf")) {
      throw Object.assign(new Error("O nome do documento deve terminar em .pdf."), { status: 400 });
    }
    if (!Array.isArray(metadata.fields) || metadata.fields.length > 100) {
      throw Object.assign(new Error("A lista de campos do documento é inválida."), { status: 400 });
    }
    const fields = metadata.fields.map((field) => {
      if (!field || typeof field.label !== "string" || typeof field.value !== "string"
        || field.label.length > 120 || field.value.length > 1000) {
        throw Object.assign(new Error("Um campo do documento excede o limite permitido."), { status: 400 });
      }
      return { label: field.label, value: field.value };
    });
    return { name: safeName, fields };
  }

  app.get("/api/documents", requireAuth, (request, response) => {
    const rows = database.prepare(`
      SELECT id, encrypted_metadata, created_at
      FROM documents WHERE owner_user_id = ? ORDER BY created_at DESC
    `).all(request.user.id);
    const documents = rows.map((row) => {
      const metadata = JSON.parse(decrypt(row.encrypted_metadata, encryptionKey).toString("utf8"));
      return {
        id: row.id,
        name: metadata.name,
        fieldCount: metadata.fields.length,
        createdAt: new Date(row.created_at).toISOString()
      };
    });
    response.setHeader("Cache-Control", "no-store");
    response.json({ documents });
  });

  app.post("/api/documents", requireSameOrigin, requireAuth, upload.single("pdf"), (request, response) => {
    if (!request.file || !request.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
      response.status(400).json({ error: "Envie um arquivo PDF válido." });
      return;
    }
    const metadata = parseDocumentMetadata(request.body.metadata, request.file.originalname);
    const id = crypto.randomUUID();
    const timestamp = Date.now();
    database.prepare(`
      INSERT INTO documents (id, owner_user_id, encrypted_pdf, encrypted_metadata, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      id,
      request.user.id,
      encrypt(request.file.buffer, encryptionKey),
      encrypt(Buffer.from(JSON.stringify(metadata)), encryptionKey),
      timestamp
    );
    response.status(201).json({
      document: {
        id,
        name: metadata.name,
        fieldCount: metadata.fields.length,
        createdAt: new Date(timestamp).toISOString()
      }
    });
  });

  app.get("/api/documents/:id/download", requireAuth, (request, response) => {
    const document = database.prepare(`
      SELECT encrypted_pdf, encrypted_metadata
      FROM documents WHERE id = ? AND owner_user_id = ?
    `).get(request.params.id, request.user.id);
    if (!document) {
      response.status(404).json({ error: "Documento não encontrado." });
      return;
    }
    const metadata = JSON.parse(decrypt(document.encrypted_metadata, encryptionKey).toString("utf8"));
    const pdf = decrypt(document.encrypted_pdf, encryptionKey);
    response.setHeader("Cache-Control", "no-store");
    response.attachment(metadata.name);
    response.type("application/pdf").send(pdf);
  });

  app.delete("/api/documents/:id", requireSameOrigin, requireAuth, (request, response) => {
    const result = database.prepare(
      "DELETE FROM documents WHERE id = ? AND owner_user_id = ?"
    ).run(request.params.id, request.user.id);
    if (!result.changes) {
      response.status(404).json({ error: "Documento não encontrado." });
      return;
    }
    response.status(204).end();
  });

  app.use((request, response) => {
    response.status(404).json({ error: "Rota não encontrada." });
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      response.status(status).json({
        error: status === 413 ? "O PDF excede o limite de 20 MB." : "O envio do arquivo não pôde ser processado."
      });
      return;
    }
    if (error.status) {
      response.status(error.status).json({ error: error.message });
      return;
    }
    console.error(`Request failed: ${error.message}`);
    response.status(500).json({ error: "Não foi possível concluir a solicitação." });
  });

  app.locals.database = database;
  app.locals.close = () => database.close();
  return app;
}

if (require.main === module) {
  const app = createApp();
  const production = process.env.NODE_ENV === "production";
  const host = process.env.HOST || (production ? "0.0.0.0" : "127.0.0.1");
  const port = Number(process.env.PORT || 4173);
  app.listen(port, host, () => {
    console.log(`Prontuário disponível na porta ${port}.`);
  });
}

module.exports = { createApp };
