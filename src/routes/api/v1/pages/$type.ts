// PATCH  /api/v1/pages/:type — edita título/conteúdo/status da página.
// DELETE /api/v1/pages/:type — exclui a página do usuário.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { PAGE_TYPES } from "@/lib/pages.shared";

const PatchSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    content: z.string().max(200_000).optional(),
    status: z.enum(["draft", "published"]).optional(),
  })
  .strict();

function pageType(request: Request): string {
  const type = new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "";
  if (!(PAGE_TYPES as string[]).includes(type)) {
    throw new ApiError("not_found", "Página não encontrada.", 404);
  }
  return type;
}

export const Route = createFileRoute("/api/v1/pages/$type")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      PATCH: withAuth(
        async ({ ctx, request, requestId }) => {
          const type = pageType(request);
          let raw: unknown;
          try {
            raw = await request.json();
          } catch {
            throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
          }
          const parsed = PatchSchema.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError("validation_error", "Dados inválidos.", 422);
          }
          if (Object.keys(parsed.data).length === 0) {
            throw new ApiError("invalid_body", "Nenhum campo para atualizar.", 400);
          }
          const { data, error } = await ctx.supabase
            .from("site_pages")
            .update({ ...parsed.data, updated_at: new Date().toISOString() })
            .eq("user_id", ctx.userId)
            .eq("type", type)
            .select("*")
            .maybeSingle();
          if (error) throw new ApiError("internal_error", error.message, 500);
          if (!data) throw new ApiError("not_found", "Página não encontrada.", 404);
          return jsonOk(data, { requestId });
        },
        { scope: "pages:write" },
      ),
      DELETE: withAuth(
        async ({ ctx, request, requestId }) => {
          const type = pageType(request);
          const { data, error } = await ctx.supabase
            .from("site_pages")
            .delete()
            .eq("user_id", ctx.userId)
            .eq("type", type)
            .select("id");
          if (error) throw new ApiError("internal_error", error.message, 500);
          if ((data ?? []).length === 0) {
            throw new ApiError("not_found", "Página não encontrada.", 404);
          }
          return jsonOk({ deleted: true, type }, { requestId });
        },
        { scope: "pages:write" },
      ),
    },
  },
});
