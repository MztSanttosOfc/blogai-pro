// POST /api/v1/blogger/connect-provider — conclui a conexão Blogger com
// provider_token do Supabase Auth Google. Somente JWT da conta atual;
// o backend valida o token no Google e guarda os tokens só no servidor.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import {
  assertEndpointRateLimit,
  mapContentError,
  readJsonBody,
} from "@/lib/api/v1/content-guard.server";
import { connectBloggerWithProviderTokens } from "@/lib/blogger-connection.server";

const Body = z
  .object({
    provider_token: z.string().trim().min(20).max(4096),
    provider_refresh_token: z.string().trim().min(10).max(4096).nullable().optional(),
  })
  .strict();

export const Route = createFileRoute("/api/v1/blogger/connect-provider")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parsed = Body.safeParse(await readJsonBody(request));
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Token do Google ausente. Toque em Conectar conta Google novamente.",
              422,
            );
          }
          await assertEndpointRateLimit(ctx.userId, "/api/v1/blogger/connect-provider", 10, 10);
          try {
            const result = await connectBloggerWithProviderTokens(ctx.userId, {
              accessToken: parsed.data.provider_token,
              refreshToken: parsed.data.provider_refresh_token ?? null,
            });
            return jsonOk(
              {
                connected: true,
                google_email: result.email,
                blogs: result.blogs,
                selected_blog_id: result.selectedBlogId,
                selected_blog_name: result.selectedBlogName,
                token_expires_at: result.tokenExpiresAt,
                has_refresh_token: result.hasRefreshToken,
              },
              { requestId },
            );
          } catch (err) {
            throw mapContentError(err, "Falha ao conectar a conta do Google.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
