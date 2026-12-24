import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const execFileAsync = promisify(execFile);

/**
 * Architecture hook for future automatic ODT -> PDF conversion on the backend
 * using LibreOffice headless in Docker (`LIBREOFFICE_BIN=/usr/bin/soffice`).
 */
export async function convertOdtBufferToPdf(odtBuffer: Buffer): Promise<Buffer> {
  const sofficeBin = process.env.LIBREOFFICE_BIN || "soffice";
  const workDir = path.join(os.tmpdir(), `prontoflow-pdf-${crypto.randomUUID()}`);
  await fs.mkdir(workDir, { recursive: true });

  const inputPath = path.join(workDir, "documento.odt");
  const outputPath = path.join(workDir, "documento.pdf");

  try {
    await fs.writeFile(inputPath, odtBuffer);
    await execFileAsync(sofficeBin, [
      "--headless",
      "--norestore",
      "--convert-to",
      "pdf",
      "--outdir",
      workDir,
      inputPath,
    ]);
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
