// POST /api/v1/pages/:type/blogger — publica ou atualiza a página
// institucional no blog Blogger selecionado. Idempotency-Key no retry.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { assertEndpointRateLimit, mapContentError } from "@/lib/api/v1/content-guard.server";
import { publishPageToBloggerForUser } from "@/lib/blogger-connection.server";
import { PAGE_TYPES, type SitePageType } from "@/lib/pages.shared";

export const Route = createFileRoute("/api/v1/pages/$type/blogger")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const type = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
          if (!(PAGE_TYPES as string[]).includes(type)) {
            throw new ApiError("not_found", "Página não encontrada.", 404);
          }
          await assertEndpointRateLimit(ctx.userId, "/api/v1/pages/%/blogger", 30, 60);
          try {
            const result = await publishPageToBloggerForUser(ctx.userId, type as SitePageType);
            return jsonOk(result, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao publicar a página no Blogger.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
