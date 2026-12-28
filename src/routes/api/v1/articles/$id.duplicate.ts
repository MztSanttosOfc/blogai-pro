// POST /api/v1/articles/:id/duplicate — duplica o artigo como rascunho.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { duplicateArticleFor } from "@/lib/articles.server";

export const Route = createFileRoute("/api/v1/articles/$id/duplicate")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parts = new URL(request.url).pathname.split("/").filter(Boolean);
          const id = parts[parts.length - 2] ?? "";
          const article = await duplicateArticleFor(ctx.supabase, ctx.userId, id);
          if (!article) throw new ApiError("not_found", "Artigo não encontrado.", 404);
          return jsonOk(article, { requestId, status: 201 });
        },
        { scope: "articles:write" },
      ),
    },
  },
});
