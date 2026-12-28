// GET /downloads/blogai-pro.zip — download do plugin oficial para WordPress.
// O .zip vai embutido em base64 (src/lib/plugin-zip.server.ts) porque o
// fluxo de publicação do repositório só aceita arquivos de texto.
import { createFileRoute } from "@tanstack/react-router";
import { PLUGIN_ZIP_BASE64 } from "@/lib/plugin-zip.server";

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const Route = createFileRoute("/downloads/blogai-pro.zip")({
  server: {
    handlers: {
      GET: () =>
        new Response(decodeBase64(PLUGIN_ZIP_BASE64), {
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": 'attachment; filename="blogai-pro.zip"',
            "Cache-Control": "public, max-age=3600",
          },
        }),
    },
  },
});
