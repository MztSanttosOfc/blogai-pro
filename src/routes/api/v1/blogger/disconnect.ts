// POST /api/v1/blogger/disconnect — revoga (best-effort) e apaga a
// conexão. Idempotente: desconectar sem conexão retorna was_connected:false.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";
import { mapContentError } from "@/lib/api/v1/content-guard.server";
import { disconnectBloggerForUser } from "@/lib/blogger-connection.server";

export const Route = createFileRoute("/api/v1/blogger/disconnect")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, requestId }) => {
          try {
            return jsonOk(await disconnectBloggerForUser(ctx.userId), { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao desconectar a conta.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
