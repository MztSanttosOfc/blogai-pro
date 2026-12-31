// POST /api/v1/subscriptions/pix-automatico — adesão à renovação automática.
// Retorna o QR de autorização; plano só ativa após cobranca_paga (webhook).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";

const Body = z
  .object({
    plan_id: z.enum(["pro", "premium"]),
    cpf: z
      .string()
      .trim()
      .regex(/^\d{11}$/, "CPF deve conter 11 dígitos."),
    phone: z
      .string()
      .trim()
      .regex(/^\d{10,11}$/, "Telefone deve conter DDD + número."),
  })
  .strict();

export const Route = createFileRoute("/api/v1/subscriptions/pix-automatico")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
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
          const { getAdminClient, enrollPixAutomaticoForUser } =
            await import("@/lib/account-backend.server");
          const admin = await getAdminClient();
          const result = await enrollPixAutomaticoForUser(
            admin,
            ctx.userId,
            ctx.claims,
            new URL(request.url).origin,
            {
              planId: parsed.data.plan_id,
              cpf: parsed.data.cpf,
              phone: parsed.data.phone,
            },
          );
          return jsonOk(result, { requestId });
        },
        { jwtOnly: true },
      ),
    },
  },
});
