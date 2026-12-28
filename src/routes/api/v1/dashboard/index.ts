// GET /api/v1/dashboard — resumo agregado da conta (plugin WordPress/app).
// Todas as contagens filtram por user_id do dono da chave/JWT.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { listArticlesFor } from "@/lib/articles.server";

export const Route = createFileRoute("/api/v1/dashboard/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          const sb = ctx.supabase;
          const uid = ctx.userId;
          const [profileRes, articlesRes, pagesRes, schedulingRes, clustersRes, recent] =
            await Promise.all([
              sb
                .from("profiles")
                .select("id, email, full_name, plan, credits")
                .eq("id", uid)
                .maybeSingle(),
              sb.from("articles").select("status, wordpress_post_id").eq("user_id", uid),
              sb.from("site_pages").select("status").eq("user_id", uid),
              sb
                .from("scheduled_posts")
                .select("id", { count: "exact", head: true })
                .eq("user_id", uid)
                .eq("status", "pending"),
              sb
                .from("content_clusters")
                .select("id", { count: "exact", head: true })
                .eq("user_id", uid),
              listArticlesFor(sb, uid, { limit: 5 }),
            ]);
          const firstError =
            profileRes.error ?? articlesRes.error ?? pagesRes.error ?? schedulingRes.error ?? clustersRes.error;
          if (firstError) throw new ApiError("internal_error", firstError.message, 500);
          if (!profileRes.data) throw new ApiError("not_found", "Perfil não encontrado.", 404);
          const articles = articlesRes.data ?? [];
          const pages = pagesRes.data ?? [];
          return jsonOk(
            {
              profile: profileRes.data,
              plan: String(profileRes.data.plan),
              credits: profileRes.data.credits,
              articles: {
                total: articles.length,
                draft: articles.filter((a) => a.status === "draft").length,
                published: articles.filter((a) => a.status === "published").length,
                wordpress: articles.filter((a) => a.wordpress_post_id != null).length,
              },
              // Aliases planos (plugin <= 1.1.0 lia estes nomes).
              articles_generated: articles.length,
              articles_total: articles.length,
              articles_published: articles.filter((a) => a.status === "published").length,
              pages: {
                total: pages.length,
                published: pages.filter((p) => p.status === "published").length,
              },
              scheduling: { pending: schedulingRes.count ?? 0 },
              clusters: { total: clustersRes.count ?? 0 },
              recent_articles: recent.items,
            },
            { requestId },
          );
        },
        { scope: "dashboard:read" },
      ),
    },
  },
});
