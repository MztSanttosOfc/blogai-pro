// POST /api/v1/articles/:id/blogger — publica ou atualiza o artigo no
// blog Blogger selecionado. Confirmação é feita no app antes da chamada;
// envie Idempotency-Key para retry seguro (não duplica post).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { assertEndpointRateLimit, mapContentError } from "@/lib/api/v1/content-guard.server";
import { publishArticleToBloggerForUser } from "@/lib/blogger-connection.server";

export const Route = createFileRoute("/api/v1/articles/$id/blogger")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
          if (!z.string().uuid().safeParse(id).success) {
            throw new ApiError("not_found", "Artigo não encontrado.", 404);
          }
          await assertEndpointRateLimit(ctx.userId, "/api/v1/articles/%/blogger", 30, 60);
          try {
            const result = await publishArticleToBloggerForUser(ctx.userId, id);
            return jsonOk({ article_id: id, ...result }, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao publicar no Blogger.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
