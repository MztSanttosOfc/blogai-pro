// GET  /api/v1/clusters — lista clusters salvos do usuário.
// POST /api/v1/clusters — salva um cluster (gerado ou manual), jwtOnly.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { getPlanAndRole, readJsonBody } from "@/lib/api/v1/content-guard.server";
import { listClustersFor, saveClusterFor } from "@/lib/clusters.server";
import { clusterSaveLimit } from "@/lib/content-api.shared";

const str = (max: number) => z.string().trim().max(max);
const SaveSchema = z
  .object({
    topic: str(160).min(1),
    language: str(40).min(2).default("Português"),
    pillar: z.object({ title: str(200), description: str(600), keyword: str(120) }),
    satellites: z
      .array(
        z.object({
          title: str(200),
          angle: str(300),
          keyword: str(120),
          searchIntent: str(40),
        }),
      )
      .min(1)
      .max(10),
    primaryKeywords: z.array(str(120)).max(10).default([]),
    secondaryKeywords: z.array(str(120)).max(20).default([]),
    internalLinks: z
      .array(z.object({ from: str(200), to: str(200), anchor: str(120) }))
      .max(40)
      .default([]),
  })
  .strict();

export const Route = createFileRoute("/api/v1/clusters/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          const items = await listClustersFor(ctx.supabase, ctx.userId);
          return jsonOk(items, { requestId });
        },
        { scope: "clusters:read" },
      ),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parsed = SaveSchema.safeParse(await readJsonBody(request));
          if (!parsed.success) {
            throw new ApiError("validation_error", "Cluster inválido.", 422);
          }
          const { plan, isAdmin } = await getPlanAndRole(ctx.userId);
          const { count } = await ctx.supabase
            .from("content_clusters")
            .select("id", { count: "exact", head: true })
            .eq("user_id", ctx.userId);
          if ((count ?? 0) >= clusterSaveLimit(plan, isAdmin)) {
            throw new ApiError(
              "plan_required",
              `Limite de ${clusterSaveLimit(plan, isAdmin)} clusters salvos no seu plano.`,
              403,
            );
          }
          const { id } = await saveClusterFor(ctx.supabase, ctx.userId, parsed.data);
          return jsonOk({ id }, { requestId, status: 201 });
        },
        { jwtOnly: true },
      ),
    },
  },
});
