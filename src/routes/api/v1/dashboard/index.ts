// GET /api/v1/dashboard — resumo agregado da conta (plugin WordPress/app).
// Todas as contagens filtram por user_id do dono da chave/JWT.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { getCreditsBalanceFor } from "@/lib/credits.server";
import { listArticlesFor } from "@/lib/articles.server";

export const Route = createFileRoute("/api/v1/dashboard/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          const sb = ctx.supabase;
          const uid = ctx.userId;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const count = async (table: string, extra?: (q: any) => any) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const base = () =>
              (sb.from(table as never) as any)
                .select("id", { count: "exact", head: true })
                .eq("user_id", uid);
            const { count: total, error } = await (extra ? extra(base()) : base());
            if (error) throw new ApiError("internal_error", error.message, 500);
            return total ?? 0;
          };

          const [
            balance,
            profileRes,
            articlesTotal,
            articlesDraft,
            articlesPublished,
            articlesWordPress,
            pagesTotal,
            pagesPublished,
            schedulingPending,
            clustersTotal,
            recent,
          ] = await Promise.all([
            getCreditsBalanceFor(sb, uid),
            sb.from("profiles").select("id, email, full_name, plan, credits").eq("id", uid).maybeSingle(),
            count("articles"),
            count("articles", (q) => q.eq("status", "draft")),
            count("articles", (q) => q.eq("status", "published")),
            count("articles", (q) => q.not("wordpress_post_id", "is", null)),
            count("site_pages"),
            count("site_pages", (q) => q.eq("status", "published")),
            count("scheduled_posts", (q) => q.eq("status", "pending")),
            count("content_clusters"),
            listArticlesFor(sb, uid, { limit: 5 }),
          ]);

          if (profileRes.error) throw new ApiError("internal_error", profileRes.error.message, 500);
          if (!profileRes.data) throw new ApiError("not_found", "Perfil não encontrado.", 404);

          return jsonOk(
            {
              profile: profileRes.data,
              plan: balance.plan,
              credits: balance.credits,
              articles: {
                total: articlesTotal,
                draft: articlesDraft,
                published: articlesPublished,
                wordpress: articlesWordPress,
              },
              pages: { total: pagesTotal, published: pagesPublished },
              scheduling: { pending: schedulingPending },
              clusters: { total: clustersTotal },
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
