// GET /personagem-hero.webp — personagem animado do hero da landing.
// A imagem vai embutida em base64 (src/lib/personagem-hero.server.ts)
// porque o fluxo de publicação do repositório só aceita arquivos de texto.
import { createFileRoute } from "@tanstack/react-router";
import { PERSONAGEM_HERO_BASE64 } from "@/lib/personagem-hero.server";

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const Route = createFileRoute("/personagem-hero.webp")({
  server: {
    handlers: {
      GET: () =>
        new Response(decodeBase64(PERSONAGEM_HERO_BASE64), {
          headers: {
            "Content-Type": "image/webp",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        }),
    },
  },
});
