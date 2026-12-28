// GET    /api/v1/articles/:id — detalhes de um artigo do usuário.
// PATCH  /api/v1/articles/:id — edita campos da biblioteca.
// DELETE /api/v1/articles/:id — remove o artigo do usuário.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { deleteArticleFor, getArticleFor, updateArticleFor } from "@/lib/articles.server";

const PatchSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    content: z.string().max(500_000).optional(),
    meta_description: z.string().trim().max(500).optional(),
    keyword: z.string().trim().min(1).max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    status: z.enum(["draft", "published"]).optional(),
  })
  .strict();

function articleId(request: Request): string {
  return new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "";
}

export const Route = createFileRoute("/api/v1/articles/$id")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId, request }) => {
          const article = await getArticleFor(ctx.supabase, ctx.userId, articleId(request));
          if (!article) throw new ApiError("not_found", "Artigo não encontrado.", 404);
          return jsonOk(article, { requestId });
        },
        { scope: "articles:read" },
      ),
      PATCH: withAuth(
        async ({ ctx, request, requestId }) => {
          let raw: unknown;
          try {
            raw = await request.json();
          } catch {
            throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
          }
          const parsed = PatchSchema.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Dados inválidos.",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          if (Object.keys(parsed.data).length === 0) {
            throw new ApiError("invalid_body", "Nenhum campo para atualizar.", 400);
          }
          const article = await updateArticleFor(
            ctx.supabase,
            ctx.userId,
            articleId(request),
            parsed.data,
          );
          if (!article) throw new ApiError("not_found", "Artigo não encontrado.", 404);
          return jsonOk(article, { requestId });
        },
        { scope: "articles:write" },
      ),
      DELETE: withAuth(
        async ({ ctx, requestId, request }) => {
          const id = articleId(request);
          const deleted = await deleteArticleFor(ctx.supabase, ctx.userId, id);
          if (!deleted) throw new ApiError("not_found", "Artigo não encontrado.", 404);
          return jsonOk({ deleted: true, id }, { requestId });
        },
        { scope: "articles:write" },
      ),
    },
  },
});
