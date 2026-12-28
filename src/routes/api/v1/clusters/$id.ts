// DELETE /api/v1/clusters/:id — remove um cluster salvo.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";
import { deleteClusterFor } from "@/lib/clusters.server";

export const Route = createFileRoute("/api/v1/clusters/$id")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      DELETE: withAuth(async ({ ctx, request, requestId }) => {
        const id = new URL(request.url).pathname.split("/").pop() ?? "";
        const deleted = await deleteClusterFor(ctx.supabase, ctx.userId, id);
        if (!deleted) {
          const { ApiError } = await import("@/lib/api/v1/errors");
          throw new ApiError("not_found", "Cluster não encontrado.", 404);
        }
        return jsonOk({ deleted: true, id }, { requestId });
      }, { scope: "clusters:write" }),
    },
  },
});
