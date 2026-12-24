import { describe, expect, it } from "vitest";
import { inferFieldSchema } from "@/lib/documents";
import { buildExportFilename } from "@/lib/snippets";
import {
  normalizeCamposForExport,
  validateBeforeExport,
} from "@/lib/validation";

describe("Validation & Normalization", () => {
  it("flags empty required fields and inconsistent discharge dates", () => {
    const schema = [
      inferFieldSchema("nome_pct", 1),
      inferFieldSchema("registro", 1),
      inferFieldSchema("data_admissao", 1),
      inferFieldSchema("data_alta", 1),
    ];

    const warnings = validateBeforeExport(
      {
        nome_pct: "",
        registro: "123",
        data_admissao: "2026-05-10",
        data_alta: "2026-05-08",
      },
      schema
    );

    expect(warnings.some((w) => w.code === "REQUIRED_EMPTY")).toBe(true);
    expect(warnings.some((w) => w.code === "DATE_INCONSISTENT")).toBe(true);
  });

  it("normalizes names to uppercase and dates to DD/MM/YYYY", () => {
    const schema = [
      inferFieldSchema("nome_pct", 1),
      inferFieldSchema("data_alta", 1),
    ];

    const normalized = normalizeCamposForExport(
      { nome_pct: "maria souza", data_alta: "2026-05-12" },
      schema,
      true
    );

    expect(normalized.nome_pct).toBe("MARIA SOUZA");
    expect(normalized.data_alta).toBe("12/05/2026");
  });

  it("builds standardized export filenames", () => {
    expect(
      buildExportFilename({
        templateSlug: "RESUMO_ALTA",
        registro: "123456",
        dateStr: "2026-05-12",
      })
    ).toBe("2026-05-12_RESUMO_ALTA_REG123456.odt");
  });
});
