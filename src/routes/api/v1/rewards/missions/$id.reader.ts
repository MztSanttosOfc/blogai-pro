// POST /api/v1/rewards/missions/:id/reader — HTML sanitizado do artigo.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/rewards/missions/$id/reader")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
          if (!z.string().uuid().safeParse(id).success) {
            throw new ApiError("validation_error", "Missão inválida.", 422);
          }
          void ctx;
          const { getAdminClient, getRewardMissionReader } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await getRewardMissionReader(admin, id);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
