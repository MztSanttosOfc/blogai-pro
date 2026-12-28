// GET /personagem-loop.mp4 — vídeo do personagem da landing (base64 em src/lib/personagem-loop.server.ts).
import { createFileRoute } from "@tanstack/react-router";
import { PERSONAGEM_LOOP_BASE64 } from "@/lib/personagem-loop.server";

let cached: Uint8Array | null = null;
function bytes(): Uint8Array {
  if (!cached) {
    const binary = atob(PERSONAGEM_LOOP_BASE64);
    cached = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) cached[i] = binary.charCodeAt(i);
  }
  return cached;
}

export const Route = createFileRoute("/personagem-loop.mp4")({
  server: {
    handlers: {
      GET: ({ request }: { request: Request }) => {
        const data = bytes();
        const range = request.headers.get("range");
        const headers: Record<string, string> = {
          "Content-Type": "video/mp4",
          "Cache-Control": "public, max-age=31536000, immutable",
          "Accept-Ranges": "bytes",
        };
        const m = range?.match(/bytes=(\d*)-(\d*)/);
        if (m) {
          const start = m[1] ? parseInt(m[1], 10) : 0;
          const end = m[2] ? Math.min(parseInt(m[2], 10), data.length - 1) : data.length - 1;
          if (start <= end) {
            return new Response(data.subarray(start, end + 1), {
              status: 206,
              headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${data.length}`, "Content-Length": String(end - start + 1) },
            });
          }
        }
        return new Response(data, { headers: { ...headers, "Content-Length": String(data.length) } });
      },
    },
  },
});
