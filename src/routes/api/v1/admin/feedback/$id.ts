// DELETE /api/v1/admin/feedback/:id — exclui feedback (só admin, auditado).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/admin/feedback/$id")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      DELETE: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "";
          if (!z.string().uuid().safeParse(id).success) {
            throw new ApiError("validation_error", "Feedback inválido.", 422);
          }
          const { getAdminClient, deleteAdminFeedback } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await deleteAdminFeedback(admin, ctx.userId, id);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
