// POST /api/v1/subscriptions/cancel-renewal — encerra cobranças futuras,
// mantém acesso até o fim do período pago. Idempotente.
import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/subscriptions/cancel-renewal")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, requestId }) => {
          const { getAdminClient, cancelRenewalForUser } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await cancelRenewalForUser(admin, ctx.userId);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
