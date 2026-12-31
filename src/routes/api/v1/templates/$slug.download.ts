// GET|POST /api/v1/templates/:slug/download — download Pro autorizado
// (dono/admin ou pedido pago com o e-mail da conta) com URL assinada de
// 10 min. Titãs bloqueado. Não autorizado nunca recebe arquivo/URL.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth, type AuthedHandlerContext } from "@/lib/api/v1/_middleware";
import { assertEndpointRateLimit } from "@/lib/api/v1/content-guard.server";
import {
  TemplateDownloadError,
  getTemplateProDownloadForUser,
} from "@/lib/templates-download.server";

async function handle({ ctx, request, requestId }: AuthedHandlerContext) {
  const slug = decodeURIComponent(
    new URL(request.url).pathname.split("/").filter(Boolean).at(-2) ?? "",
  );
  await assertEndpointRateLimit(ctx.userId, "/api/v1/templates/%/download", 20, 60);
  try {
    const email = typeof ctx.claims.email === "string" ? ctx.claims.email : null;
    const result = await getTemplateProDownloadForUser(ctx.userId, email, slug);
    return jsonOk(result, { requestId });
  } catch (err) {
    if (err instanceof TemplateDownloadError) {
      const code =
        err.code === "template_not_found"
          ? "not_found"
          : err.code === "template_unavailable"
            ? "upstream_error"
            : err.code;
      throw new ApiError(code, err.message, err.status);
    }
    throw err;
  }
}

export const Route = createFileRoute("/api/v1/templates/$slug/download")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(handle, { jwtOnly: true }),
      POST: withAuth(handle, { jwtOnly: true }),
    },
  },
});
