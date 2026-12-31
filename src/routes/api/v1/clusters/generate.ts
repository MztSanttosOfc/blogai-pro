// POST /api/v1/clusters/generate — gera cluster com IA e salva
// (save:false = só prévia). Sem créditos; rate limit por plano e teto
// de clusters salvos por plano. Idempotency-Key evita salvar duplicado.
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
import {
  GenerateClusterInput,
  generateClusterForUser,
  saveClusterFor,
} from "@/lib/clusters.server";
import { aiFreeCallLimit, clusterSaveLimit } from "@/lib/content-api.shared";

export const Route = createFileRoute("/api/v1/clusters/generate")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const body = await readJsonBody(request);
          const parsed = GenerateClusterInput.safeParse({
            topic: body.topic,
            language: body.language,
            satelliteCount: body.satelliteCount ?? body.satellite_count,
          });
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Informe topic (3 a 160 caracteres) e satelliteCount entre 3 e 10.",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          const save = body.save !== false;
          const { plan, isAdmin } = await getPlanAndRole(ctx.userId);
          await assertEndpointRateLimit(
            ctx.userId,
            "/api/v1/clusters/generate",
            aiFreeCallLimit(plan, isAdmin),
            10,
          );
          if (save) {
            const { count } = await ctx.supabase
              .from("content_clusters")
              .select("id", { count: "exact", head: true })
              .eq("user_id", ctx.userId);
            if ((count ?? 0) >= clusterSaveLimit(plan, isAdmin)) {
              throw new ApiError(
                "plan_required",
                `Limite de ${clusterSaveLimit(plan, isAdmin)} clusters salvos no seu plano. Exclua um cluster ou faça upgrade.`,
                403,
              );
            }
          }
          try {
            const cluster = await generateClusterForUser(parsed.data);
            if (!save) return jsonOk({ cluster, saved: false }, { requestId });
            const { id } = await saveClusterFor(ctx.supabase, ctx.userId, cluster);
            return jsonOk(
              { cluster: { ...cluster, id, created_at: new Date().toISOString() }, saved: true },
              { requestId, status: 201 },
            );
          } catch (err) {
            throw mapContentError(err, "Falha ao gerar o cluster.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
