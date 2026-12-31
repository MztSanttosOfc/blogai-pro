// POST /api/v1/articles/analyze — análise automática de tema
// (Inteligente/Automático). IA só no servidor, sem consumir créditos;
// rate limit por plano porque a chamada de IA é gratuita para o usuário.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import {
  assertEndpointRateLimit,
  getPlanAndRole,
  mapContentError,
  readJsonBody,
} from "@/lib/api/v1/content-guard.server";
import { AnalyzeInput, analyzeTopicForUser } from "@/lib/articles-analyze.server";
import { aiFreeCallLimit } from "@/lib/content-api.shared";

export const Route = createFileRoute("/api/v1/articles/analyze")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const body = await readJsonBody(request);
          const parsed = AnalyzeInput.safeParse({
            topic: body.topic ?? body.keyword,
            language: body.language,
            country: body.country,
          });
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Informe topic (2 a 120 caracteres).",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          const { plan, isAdmin } = await getPlanAndRole(ctx.userId);
          await assertEndpointRateLimit(
            ctx.userId,
            "/api/v1/articles/analyze",
            aiFreeCallLimit(plan, isAdmin),
            10,
          );
          try {
            const analysis = await analyzeTopicForUser(parsed.data);
            return jsonOk({ analysis }, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao analisar o tema.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
