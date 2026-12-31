// GET /api/v1/blogger/status — estado da conexão do usuário com o Blogger.
// Leitura via service-role filtrada pelo dono: blogger_connections não é
// acessível por JWT/RLS (tokens), então ctx.supabase retornaria vazio.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";
import { getBloggerConnectionStatus } from "@/lib/blogger-connection.server";

export const Route = createFileRoute("/api/v1/blogger/status")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          return jsonOk(await getBloggerConnectionStatus(ctx.userId), { requestId });
        },
        { scope: "blogger:read" },
      ),
    },
  },
});
