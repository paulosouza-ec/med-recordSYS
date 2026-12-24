import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "ProntoFlow — Automação de Prontuários Médicos (.odt)",
  description:
    "Preencha modelos hospitalares .odt uma única vez, monte prescrições padronizadas e salve o histórico com download imediato.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
