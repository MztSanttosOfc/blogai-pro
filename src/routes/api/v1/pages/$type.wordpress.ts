// POST /api/v1/pages/:type/wordpress — callback do plugin após publicar
// a página no WordPress. Idempotente; status=publish marca published.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { PAGE_TYPES } from "@/lib/pages.shared";

const Body = z.object({
  wordpress_page_id: z.number().int().positive(),
  wordpress_page_url: z.string().url().max(2000),
  site_url: z.string().url().max(2000).optional().nullable(),
  status: z.enum(["publish", "draft", "pending", "private", "future", "trash"]),
  published_at: z.string().datetime({ offset: true }).optional().nullable(),
});

export const Route = createFileRoute("/api/v1/pages/$type/wordpress")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parts = new URL(request.url).pathname.split("/").filter(Boolean);
          const type = parts[parts.length - 2] ?? "";
          if (!(PAGE_TYPES as string[]).includes(type)) {
            throw new ApiError("not_found", "Página não encontrada.", 404);
          }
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
              "Informe wordpress_page_id, wordpress_page_url e status do WordPress.",
              422,
            );
          }
          const now = new Date().toISOString();
          const { data: existing } = await ctx.supabase
            .from("site_pages")
            .select("id, status, wordpress_site_url, wordpress_published_at")
            .eq("user_id", ctx.userId)
            .eq("type", type)
            .maybeSingle();
          if (!existing) throw new ApiError("not_found", "Página não encontrada.", 404);

          const { data, error } = await ctx.supabase
            .from("site_pages")
            .update({
              wordpress_page_id: parsed.data.wordpress_page_id,
              wordpress_page_url: parsed.data.wordpress_page_url,
              wordpress_site_url: parsed.data.site_url ?? existing.wordpress_site_url ?? null,
              wordpress_status: parsed.data.status,
              wordpress_synced_at: now,
              ...(parsed.data.status === "publish"
                ? {
                    status: "published",
                    wordpress_published_at:
                      parsed.data.published_at ?? existing.wordpress_published_at ?? now,
                  }
                : {}),
              updated_at: now,
            })
            .eq("user_id", ctx.userId)
            .eq("type", type)
            .select("*")
            .maybeSingle();
          if (error) throw new ApiError("internal_error", error.message, 500);
          if (!data) throw new ApiError("not_found", "Página não encontrada.", 404);
          return jsonOk(data, { requestId });
        },
        { scope: "pages:write" },
      ),
    },
  },
});
