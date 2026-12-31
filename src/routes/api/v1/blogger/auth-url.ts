// POST /api/v1/blogger/auth-url — URL de consentimento Google com state
// assinado de uso único. { returnTo: "mobile" | "web" } -> { url, expires_at }
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { mapContentError, readJsonBody } from "@/lib/api/v1/content-guard.server";
import { createBloggerAuthUrl } from "@/lib/blogger-connection.server";

const Body = z.object({ returnTo: z.enum(["mobile", "web"]).default("mobile") }).strict();

export const Route = createFileRoute("/api/v1/blogger/auth-url")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, url, requestId }) => {
          const parsed = Body.safeParse(await readJsonBody(request).catch(() => ({})));
          if (!parsed.success) {
            throw new ApiError("validation_error", 'Informe returnTo: "mobile" ou "web".', 422);
          }
          try {
            const result = await createBloggerAuthUrl(ctx.userId, url.origin, parsed.data.returnTo);
            return jsonOk(result, { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao iniciar a conexão com o Google.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
