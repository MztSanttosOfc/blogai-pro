// GET /api/v1/payments/:id/status — status preciso (provedor + local).
// :id é o uuid do pagamento (Pix único/Stripe) ou o token da assinatura
// Pix Automático devolvido na adesão.
import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/payments/$id/status")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = decodeURIComponent(
            new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "",
          );
          if (!id || id.length > 200) {
            throw new ApiError("validation_error", "Pagamento inválido.", 422);
          }
          const { getAdminClient, getPaymentStatusForUser } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await getPaymentStatusForUser(admin, ctx.userId, id);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
