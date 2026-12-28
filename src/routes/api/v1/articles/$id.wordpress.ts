// POST /api/v1/articles/:id/wordpress — callback do plugin após publicar
// ou atualizar o post no WordPress. Registra vínculo (post/URL/status) e,
// quando status=publish, marca o artigo como published na biblioteca.
// Idempotente: repetir a chamada com os mesmos dados não duplica nada.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { recordWordPressPublicationFor } from "@/lib/articles.server";

// Contrato canônico + aliases do plugin (wp_post_id/wp_url/wp_status/
// scheduled_at): os dois conjuntos são aceitos e normalizados aqui.
const Body = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const r = raw as Record<string, unknown>;
    return {
      ...r,
      wordpress_post_id: r.wordpress_post_id ?? r.wp_post_id,
      wordpress_post_url: r.wordpress_post_url ?? r.wp_url,
      status: r.status ?? r.wp_status,
      published_at: r.published_at ?? r.scheduled_at ?? null,
    };
  },
  z.object({
    wordpress_post_id: z.number().int().positive(),
    wordpress_post_url: z.string().url().max(2000),
    site_url: z.string().url().max(2000).optional().nullable(),
    status: z.enum(["publish", "draft", "pending", "private", "future", "trash"]),
    published_at: z.string().datetime({ offset: true }).optional().nullable(),
  }),
);

export const Route = createFileRoute("/api/v1/articles/$id/wordpress")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          let raw: unknown;
          try {
            raw = await request.json();
          } catch {
            throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
          }
          const parsed = Body.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Informe wordpress_post_id, wordpress_post_url e status do WordPress.",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          const parts = new URL(request.url).pathname.split("/").filter(Boolean);
          const id = parts[parts.length - 2] ?? "";
          const article = await recordWordPressPublicationFor(ctx.supabase, ctx.userId, id, {
            wordpressPostId: parsed.data.wordpress_post_id,
            wordpressPostUrl: parsed.data.wordpress_post_url,
            siteUrl: parsed.data.site_url ?? null,
            status: parsed.data.status,
            publishedAt: parsed.data.published_at ?? null,
          });
          if (!article) throw new ApiError("not_found", "Artigo não encontrado.", 404);
          return jsonOk(
            {
              id: article.id,
              status: article.status,
              wordpress_post_id: article.wordpress_post_id,
              wordpress_post_url: article.wordpress_post_url,
              wordpress_site_url: article.wordpress_site_url,
              wordpress_status: article.wordpress_status,
              wordpress_published_at: article.wordpress_published_at,
              wordpress_synced_at: article.wordpress_synced_at,
            },
            { requestId },
          );
        },
        { scope: "articles:write" },
      ),
    },
  },
});
