import type { MedicationSnippet } from "@/db/schema";

export const DEFAULT_MEDICATION_SNIPPETS: MedicationSnippet[] = [
  {
    id: "dipirona-1g",
    titulo: "Dipirona 1g (Dor/Febre)",
    nome_dose: "NOVALGINA 1G",
    complemento: "",
    posologia: "TOMAR UM COMPRIMIDO DE 6 EM 6 HORAS, SE DOR OU FEBRE",
  },
  {
    id: "paracetamol-750",
    titulo: "Paracetamol 750mg",
    nome_dose: "PARACETAMOL 750MG",
    complemento: "",
    posologia: "TOMAR UM COMPRIMIDO DE 6 EM 6 HORAS, SE DOR",
  },
  {
    id: "omeprazol-20",
    titulo: "Omeprazol 20mg (Jejum)",
    nome_dose: "OMEPRAZOL 20MG",
    complemento: "USO CONTÍNUO",
    posologia: "TOMAR UMA CÁPSULA EM JEJUM PELA MANHÃ",
  },
  {
    id: "amoxicilina-clav",
    titulo: "Amoxicilina + Clavulanato",
    nome_dose: "AMOXICILINA + CLAVULANATO 875/125MG",
    complemento: "POR 7 DIAS",
    posologia: "TOMAR UM COMPRIMIDO DE 12 EM 12 HORAS",
  },
  {
    id: "ondansetrona-8",
    titulo: "Ondansetrona 8mg (Náuseas)",
    nome_dose: "ONDANSETRONA 8MG",
    complemento: "",
    posologia: "TOMAR UM COMPRIMIDO DE 8 EM 8 HORAS, SE NÁUSEAS OU VÔMITOS",
  },
  {
    id: "cetoprofeno-100",
    titulo: "Cetoprofeno 100mg",
    nome_dose: "CETOPROFENO 100MG",
    complemento: "POR 5 DIAS",
    posologia: "TOMAR UM COMPRIMIDO DE 12 EM 12 HORAS, APÓS AS REFEIÇÕES",
  },
];

/**
 * Generates standardized download filename:
 * YYYY-MM-DD_RESUMO_ALTA_REG123456.odt
 */
export function buildExportFilename(params: {
  templateSlug: string;
  registro: string;
  dateStr?: string;
  ext?: "odt" | "docx" | "pdf";
}): string {
  const datePart = (params.dateStr || new Date().toISOString().slice(0, 10)).replace(
    /[^0-9-]/g,
    ""
  );
  const slugPart = (params.templateSlug || "PRONTUARIO")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const regPart = (params.registro || "SEMREG")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  const ext = params.ext || "odt";
  return `${datePart}_${slugPart}_REG${regPart}.${ext}`;
}
