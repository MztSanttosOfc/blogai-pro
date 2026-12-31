// POST /api/v1/blog-check — { url } análise server-side (Premium/admin)
//      com SSRF guard, salva no histórico e devolve o relatório.
// GET  /api/v1/blog-check?limit=20 — histórico do usuário.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import {
  assertEndpointRateLimit,
  mapContentError,
  readJsonBody,
} from "@/lib/api/v1/content-guard.server";
import { BlogCheckInput, analyzeBlogForUser, listBlogChecksFor } from "@/lib/blog-check.server";
import { assertPublicHttpUrl } from "@/lib/ssrf-guard";

export const Route = createFileRoute("/api/v1/blog-check/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, url, requestId }) => {
          const limitRaw = Number(url.searchParams.get("limit") ?? 20);
          const limit = Number.isFinite(limitRaw) ? limitRaw : 20;
          try {
            const items = await listBlogChecksFor(ctx.supabase, ctx.userId, limit);
            return jsonOk({ items }, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao carregar o histórico.");
          }
        },
        { jwtOnly: true },
      ),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parsed = BlogCheckInput.safeParse(await readJsonBody(request));
          if (!parsed.success) {
            throw new ApiError("validation_error", "Informe url (3 a 300 caracteres).", 422);
          }
          // SSRF guard já na entrada (quando há protocolo); o núcleo
          // revalida cada candidato e cada redirecionamento.
          if (/^https?:\/\//i.test(parsed.data.url)) {
            try {
              assertPublicHttpUrl(parsed.data.url);
            } catch (err) {
              throw new ApiError(
                "validation_error",
                err instanceof Error ? err.message : "URL inválida.",
                422,
              );
            }
          }
          await assertEndpointRateLimit(ctx.userId, "/api/v1/blog-check", 10, 60);
          try {
            const result = await analyzeBlogForUser(ctx.supabase, ctx.userId, parsed.data);
            return jsonOk(result, { requestId, status: 201 });
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            // Falha de acesso ao site do usuário não é erro nosso: 422 claro.
            if (
              /não foi possível acessar|bloqueou|demorou|não foi encontrado|certificado|redirecion|indisponível \(|status inesperado|endereços internos|apenas URLs|URL inválida/i.test(
                msg,
              )
            ) {
              throw new ApiError("validation_error", msg, 422);
            }
            throw mapContentError(err, "Falha ao verificar o blog.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
