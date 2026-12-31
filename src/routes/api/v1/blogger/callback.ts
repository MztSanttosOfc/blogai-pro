// POST /api/v1/blogger/callback — conclui o OAuth do fluxo assinado.
// Público de propósito: quem chama é a página /blogger/callback no
// navegador do sistema (sem sessão web). A autorização é o state
// assinado + nonce de uso único emitido para o usuário logado no app.
// Nunca devolve token/código; só status e destino do retorno.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withPublic } from "@/lib/api/v1/_middleware";
import { mapContentError, readJsonBody } from "@/lib/api/v1/content-guard.server";
import { completeBloggerOAuthCallback } from "@/lib/blogger-connection.server";
import { bloggerDeepLink } from "@/lib/blogger-oauth-state";

const Body = z
  .object({
    code: z.string().min(10).max(2000),
    state: z.string().min(10).max(1000),
  })
  .strict();

export const Route = createFileRoute("/api/v1/blogger/callback")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withPublic(async ({ request, url, requestId }) => {
        const parsed = Body.safeParse(await readJsonBody(request));
        if (!parsed.success) {
          throw new ApiError("validation_error", "Código ou state ausente.", 422);
        }
        try {
          const done = await completeBloggerOAuthCallback({
            code: parsed.data.code,
            state: parsed.data.state,
            origin: url.origin,
          });
          return jsonOk(
            {
              status: "connected",
              return_to: done.returnTo,
              deep_link: done.deepLink,
              google_email: done.result.email,
              selected_blog_id: done.result.selectedBlogId,
              selected_blog_name: done.result.selectedBlogName,
              blogs_count: done.result.blogs.length,
            },
            { requestId },
          );
        } catch (err) {
          const mapped = mapContentError(err, "Falha ao conectar a conta do Google.");
          // A página de callback precisa do deep link de erro também.
          throw new ApiError(mapped.code, mapped.message, mapped.status, [
            { field: "deep_link", message: bloggerDeepLink("error") },
          ]);
        }
      }),
    },
  },
});
