// GET /prova-real-artigo-gerado.webp — print real da seção de prova da landing.
// A imagem vai embutida em base64 (src/lib/prova-real.server.ts)
// porque o fluxo de publicação do repositório só aceita arquivos de texto.
import { createFileRoute } from "@tanstack/react-router";
import { PROVA_REAL_ARTIGO_GERADO_BASE64 } from "@/lib/prova-real.server";

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const Route = createFileRoute("/prova-real-artigo-gerado.webp")({
  server: {
    handlers: {
      GET: () =>
        new Response(decodeBase64(PROVA_REAL_ARTIGO_GERADO_BASE64), {
          headers: {
            "Content-Type": "image/webp",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        }),
    },
  },
});
