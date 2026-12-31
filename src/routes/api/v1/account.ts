// DELETE /api/v1/account — exclusão definitiva com confirmação forte.
// Corpo: { confirmation: "EXCLUIR", password?: string }
// Sem senha, exige login recente (≤10 min, claim amr) — contas só-Google.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

const Body = z
  .object({
    confirmation: z.string(),
    password: z.string().min(1).max(200).optional(),
  })
  .strict();

export const Route = createFileRoute("/api/v1/account")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      DELETE: withAuth(
        async ({ ctx, request, requestId }) => {
          const raw = await request.json().catch(() => null);
          const parsed = Body.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              'Envie { confirmation: "EXCLUIR" } e sua senha ou entre novamente.',
              422,
            );
          }
          const { getAdminClient, deleteAccountForUser } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await deleteAccountForUser(admin, ctx.userId, ctx.claims, parsed.data);
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
