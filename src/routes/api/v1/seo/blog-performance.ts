// GET /api/v1/seo/blog-performance?period=28&blog_id=&refresh=1
// Desempenho SEO completo do blog (mesmo payload da web): totais,
// anterior, série, consultas, páginas, países, dispositivos, aparência,
// tendências e diagnóstico. Autorização: conexão Google do usuário.
// Sem conexão/propriedade/dados: 200 com available:false + reason.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { assertEndpointRateLimit, mapContentError } from "@/lib/api/v1/content-guard.server";
import { getBlogSeoPerformance } from "@/lib/seo-performance.server";
import { parseSeoPeriod } from "@/lib/content-api.shared";

export const Route = createFileRoute("/api/v1/seo/blog-performance")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, url, requestId }) => {
          const days = parseSeoPeriod(url.searchParams.get("period"), url.searchParams.get("days"));
          if (days === null) {
            throw new ApiError(
              "validation_error",
              "period inválido. Use 7, 28, 90, 180 ou 365 (dias).",
              422,
            );
          }
          const blogId =
            url.searchParams.get("blog_id") ?? url.searchParams.get("blogId") ?? undefined;
          if (blogId && blogId.length > 60) {
            throw new ApiError("validation_error", "blog_id inválido.", 422);
          }
          const refresh = ["1", "true"].includes(
            (url.searchParams.get("refresh") ?? "").toLowerCase(),
          );
          await assertEndpointRateLimit(ctx.userId, "/api/v1/seo/blog-performance", 60, 10);
          try {
            const result = await getBlogSeoPerformance(ctx.userId, {
              days,
              blogId: blogId || undefined,
              refresh,
            });
            return jsonOk({ period: days, ...result }, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao carregar o desempenho SEO.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
