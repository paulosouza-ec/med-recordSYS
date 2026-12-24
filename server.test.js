const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createApp } = require("./server");

test("accounts retain private documents across requests", async () => {
  const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "medical-record-test-"));
  const app = createApp({
    dataDir: dataDirectory,
    encryptionKey: crypto.randomBytes(32).toString("hex")
  });
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    async function request(url, options = {}, cookie = "") {
      const headers = new Headers(options.headers || {});
      headers.set("Origin", origin);
      if (cookie) headers.set("Cookie", cookie);
      return fetch(`${origin}${url}`, { ...options, headers });
    }
    async function register(email) {
      const response = await request("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "a secure test password" })
      });
      assert.equal(response.status, 201);
      return response.headers.get("set-cookie").split(";")[0];
    }

    const firstCookie = await register("first@example.com");
    const secondCookie = await register("second@example.com");
    const pdfBytes = Buffer.from("%PDF-1.4\nprivate medical record\n%%EOF");
    const upload = new FormData();
    upload.append("pdf", new Blob([pdfBytes], { type: "application/pdf" }), "visit.pdf");
    upload.append("metadata", JSON.stringify({
      name: "visit.pdf",
      fields: [{ label: "Patient", value: "Example Patient" }]
    }));

    const uploadResponse = await request("/api/documents", {
      method: "POST",
      body: upload
    }, firstCookie);
    assert.equal(uploadResponse.status, 201);
    const { document } = await uploadResponse.json();

    const firstDocuments = await request("/api/documents", {}, firstCookie);
    assert.equal((await firstDocuments.json()).documents.length, 1);
    const secondDocuments = await request("/api/documents", {}, secondCookie);
    assert.deepEqual((await secondDocuments.json()).documents, []);

    const privateDownload = await request(`/api/documents/${document.id}/download`, {}, secondCookie);
    assert.equal(privateDownload.status, 404);
    const ownDownload = await request(`/api/documents/${document.id}/download`, {}, firstCookie);
    assert.equal(ownDownload.status, 200);
    assert.deepEqual(Buffer.from(await ownDownload.arrayBuffer()), pdfBytes);

    const logout = await request("/api/auth/logout", { method: "POST" }, firstCookie);
    assert.equal(logout.status, 204);
    const unauthenticated = await request("/api/documents", {}, firstCookie);
    assert.equal(unauthenticated.status, 401);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    app.locals.close();
    fs.rmSync(dataDirectory, { recursive: true, force: true });
  }
});
