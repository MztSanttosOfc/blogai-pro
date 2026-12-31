// POST /api/v1/rewards/missions/:id/submit — corrige e entrega créditos 1×.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

const Body = z
  .object({
    attempt_id: z.string().uuid().optional().nullable(),
    attempt_key: z.string().trim().min(1).max(255).optional().nullable(),
    read_seconds: z
      .number()
      .int()
      .min(0)
      .max(60 * 60 * 4),
    scroll_percent: z.number().int().min(0).max(100),
    answers: z
      .array(
        z.object({
          id: z.number().int().min(0).max(50),
          answer: z.string().max(500),
        }),
      )
      .min(1)
      .max(50),
  })
  .strict();

export const Route = createFileRoute("/api/v1/rewards/missions/$id/submit")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const id = new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "";
          if (!z.string().uuid().safeParse(id).success) {
            throw new ApiError("validation_error", "Missão inválida.", 422);
          }
          const raw = await request.json().catch(() => null);
          const parsed = Body.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Dados inválidos.",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          const { getAdminClient, submitRewardMission } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await submitRewardMission(admin, ctx.userId, id, {
            attemptId: parsed.data.attempt_id ?? null,
            // Idempotency-Key do middleware também serve como chave da
            // tentativa: retry não entrega crédito duas vezes.
            attemptKey: parsed.data.attempt_key ?? request.headers.get("idempotency-key") ?? null,
            readSeconds: parsed.data.read_seconds,
            scrollPercent: parsed.data.scroll_percent,
            answers: parsed.data.answers,
          });
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
