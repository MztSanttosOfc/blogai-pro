// GET /api/v1/admin/feedback — lista com e-mail do autor (só admin).
import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";
import { buildPagination, parseListParams } from "@/lib/api/v1/pagination";

export const Route = createFileRoute("/api/v1/admin/feedback/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, url, requestId }) => {
          const params = parseListParams(url);
          const minRating = Number(url.searchParams.get("min_rating")) || undefined;
          const maxRating = Number(url.searchParams.get("max_rating")) || undefined;
          const { getAdminClient, listAdminFeedback } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const { items, total } = await listAdminFeedback(admin, ctx.userId, {
            limit: params.per_page,
            offset: (params.page - 1) * params.per_page,
            minRating,
            maxRating,
          });
          return jsonOk(items, {
            requestId,
            pagination: buildPagination(params, total),
          });
        },
        { jwtOnly: true },
      ),
    },
  },
});
