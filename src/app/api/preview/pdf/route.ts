import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { convertOdtBufferToPdf } from "@/lib/pdf-converter";

const previewSchema = z.object({
  odtBase64: z.string().min(10, "Conteúdo .odt inválido"),
});

export async function POST(request: Request) {
  try {
    await requireSessionUser();
    const body = await request.json();
    const { odtBase64 } = previewSchema.parse(body);

    const odtBuffer = Buffer.from(odtBase64, "base64");
    const pdfBuffer = await convertOdtBufferToPdf(odtBuffer);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="preview.pdf"',
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("ENOENT") || error.message.includes("soffice"))
    ) {
      return NextResponse.json(
        {
          error:
            "LibreOffice não está instalado neste ambiente local para converter .odt em PDF. Em produção (Docker) a conversão funciona automaticamente.",
          fallback: true,
        },
        { status: 503 }
      );
    }
    return handleApiError(error);
  }
}
