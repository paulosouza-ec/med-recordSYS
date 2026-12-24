import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  extractFieldsFromOdtXml,
  normalizeOdtXml,
  OdtDocumentProcessor,
  replaceOdtPlaceholders,
} from "@/lib/documents";

describe("ODT XML Normalizer & Processor", () => {
  it("repairs LibreOffice fragmented {{chave}} across text:span and bookmarks", () => {
    const fragmented =
      '<text:p text:style-name="P1">Paciente: <text:span text:style-name="T1">{{nome</text:span><text:bookmark-start text:name="b1"/><text:span text:style-name="T2">_pct}}</text:span></text:p>';
    const normalized = normalizeOdtXml(fragmented);
    expect(normalized).toContain("{{nome_pct}}");
    expect(normalized).not.toContain("{{nome</text:span>");
  });

  it("extracts deduplicated fields with occurrence counts and detects prescription loop", () => {
    const xml = `
      <office:body>
        <text:p>Nome: {{nome_pct}} | Reg: {{registro}}</text:p>
        <text:p>Confirmação: {{nome_pct}} ({{idade_pct}})</text:p>
        <text:p>{#medicamentos_oral}</text:p>
        <text:p>{numero}. {nome_dose} {complemento}</text:p>
        <text:p>--- {posologia}</text:p>
        <text:p>{/medicamentos_oral}</text:p>
      </office:body>
    `;
    const result = extractFieldsFromOdtXml([xml]);
    expect(result.hasPrescriptionLoop).toBe(true);
    expect(result.rawTags).toEqual(["nome_pct", "registro", "idade_pct"]);
    const nomeField = result.fields.find((f) => f.key === "nome_pct");
    expect(nomeField?.occurrences).toBe(2);
  });

  it("expands {#medicamentos_oral} loop, escapes XML, and preserves line breaks", () => {
    const xml = `
      <office:body>
        <text:p>Paciente: {{nome_pct}}</text:p>
        <text:p>Achado: {{achado}}</text:p>
        <text:p>{#medicamentos_oral}</text:p>
        <text:p>{numero}. {nome_dose} {complemento}</text:p>
        <text:p>--- {posologia}</text:p>
        <text:p>{/medicamentos_oral}</text:p>
      </office:body>
    `;

    const { xml: rendered, unfilledTags } = replaceOdtPlaceholders(
      xml,
      {
        nome_pct: "MARIA & SILVA",
        achado: "Linha 1\nLinha 2 <ok>",
      },
      [
        {
          nome_dose: "NOVALGINA 1G",
          complemento: "",
          posologia: "TOMAR 1 CP DE 6/6H",
        },
        {
          nome_dose: "OMEPRAZOL 20MG",
          complemento: "USO CONTÍNUO",
          posologia: "TOMAR 1 CP EM JEJUM",
        },
      ]
    );

    expect(unfilledTags).toEqual([]);
    expect(rendered).toContain("MARIA &amp; SILVA");
    expect(rendered).toContain("Linha 1<text:line-break/>Linha 2 &lt;ok&gt;");
    expect(rendered).toContain("1. NOVALGINA 1G</text:p>");
    expect(rendered).toContain("2. OMEPRAZOL 20MG USO CONTÍNUO</text:p>");
    expect(rendered).toContain("--- TOMAR 1 CP EM JEJUM");
    expect(rendered).not.toContain("{#medicamentos_oral}");
  });

  it("processes a full .odt ZIP archive end-to-end", async () => {
    const zip = new JSZip();
    zip.file(
      "content.xml",
      '<?xml version="1.0" encoding="UTF-8"?><office:document-content><office:body><text:p>{{nome_pct}} - {{registro}}</text:p></office:body></office:document-content>'
    );
    const buffer = await zip.generateAsync({ type: "arraybuffer" });

    const processor = new OdtDocumentProcessor();
    const info = await processor.extractTemplateInfo(buffer);
    expect(info.fields.map((f) => f.key)).toEqual(["nome_pct", "registro"]);

    const { blob, unfilledTags } = await processor.renderDocument(buffer, {
      campos: { nome_pct: "JOAO", registro: "9988" },
      medicamentos_oral: [],
    });
    expect(unfilledTags).toEqual([]);

    const outZip = await JSZip.loadAsync(await blob.arrayBuffer());
    const outContent = await outZip.file("content.xml")!.async("string");
    expect(outContent).toContain("JOAO - 9988");
  });
});
