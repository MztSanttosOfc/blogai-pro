// POST /api/v1/rewards/missions/:id/open — abre missão + quiz SEM gabarito.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/rewards/missions/$id/open")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
          if (!z.string().uuid().safeParse(id).success) {
            throw new ApiError("validation_error", "Missão inválida.", 422);
          }
          const { getAdminClient, openRewardMission } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await openRewardMission(admin, ctx.userId, id);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
