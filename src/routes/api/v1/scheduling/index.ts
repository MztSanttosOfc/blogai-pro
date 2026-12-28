// GET  /api/v1/scheduling — lista agendamentos do usuário.
// POST /api/v1/scheduling — cria um novo agendamento.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { createScheduledPostFor, listScheduledPostsFor } from "@/lib/scheduling.server";

// scheduled_at: ISO 8601 com fuso ou "Y-m-d H:i:s" (interpretado em
// UTC). Formato inválido é rejeitado (422) — nunca vira "agora".
const ScheduledAt = z.string().transform((value, ctx) => {
  const raw = value.trim();
  const naiveUtc = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(?:\s*UTC)?$/i.exec(raw);
  const iso = naiveUtc ? `${naiveUtc[1]}T${naiveUtc[2]}Z` : raw;
  const when = new Date(iso);
  const isoLike = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  if (!isoLike || Number.isNaN(when.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Use ISO 8601 ou Y-m-d H:i:s (UTC) para scheduled_at.",
    });
    return z.NEVER;
  }
  return when.toISOString();
});

const CreateInput = z.object({
  article_id: z.string().uuid(),
  scheduled_at: ScheduledAt,
});

export const Route = createFileRoute("/api/v1/scheduling/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(async ({ ctx, requestId }) => {
        const items = await listScheduledPostsFor(ctx.supabase, ctx.userId);
        return jsonOk(items, { requestId });
      }, { scope: "scheduling:read" }),
      POST: withAuth(async ({ ctx, request, requestId }) => {
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
        }
        const parsed = CreateInput.safeParse(raw);
        if (!parsed.success) {
          throw new ApiError(
            "validation_error",
            "Dados inválidos.",
            422,
            parsed.error.issues.map((i) => ({
              field: i.path.join("."),
              message: i.message,
            })),
          );
        }
        let created;
        try {
          created = await createScheduledPostFor(ctx.supabase, ctx.userId, {
            articleId: parsed.data.article_id,
            scheduledAt: parsed.data.scheduled_at,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Não foi possível agendar.";
          throw new ApiError(
            /futuros/.test(msg) ? "validation_error" : "not_found",
            msg,
            /futuros/.test(msg) ? 422 : 404,
          );
        }
        return jsonOk(created, { requestId, status: 201 });
      }, { scope: "scheduling:write" }),
    },
  },
});
