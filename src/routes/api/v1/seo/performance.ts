// GET /api/v1/seo/performance?site_url=https://exemplo.com&days=28
// Desempenho no Search Console para qualquer site do usuário (ex.: o
// WordPress do plugin), sem depender de blog do Blogger. Sem conexão,
// sem propriedade ou sem dados, retorna available:false com o motivo.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { getSeoPerformanceForSite } from "@/lib/seo-performance.server";

export const Route = createFileRoute("/api/v1/seo/performance")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, url, requestId }) => {
          const siteUrl = url.searchParams.get("site_url")?.trim() ?? "";
          let parsed: URL;
          try {
            parsed = new URL(siteUrl);
          } catch {
            throw new ApiError(
              "validation_error",
              "Informe site_url válido, ex.: ?site_url=https://seusite.com.br",
              422,
            );
          }
          if (!["http:", "https:"].includes(parsed.protocol)) {
            throw new ApiError("validation_error", "site_url deve ser http(s).", 422);
          }
          const daysRaw = Number(url.searchParams.get("days") ?? 28);
          const days = Number.isFinite(daysRaw) ? Math.min(365, Math.max(1, daysRaw)) : 28;
          const result = await getSeoPerformanceForSite(ctx.userId, parsed.toString(), days);
          return jsonOk(result, { requestId });
        },
        { scope: "seo:read" },
      ),
    },
  },
});
