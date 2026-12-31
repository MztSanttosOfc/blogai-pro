// POST /api/v1/blogger/select — { blogId } (aceita blog_id). O servidor
// valida que o blog pertence à conta conectada; o nome vem do Google.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { mapContentError, readJsonBody } from "@/lib/api/v1/content-guard.server";
import { selectBloggerBlogForUser } from "@/lib/blogger-connection.server";

const Body = z
  .object({
    blogId: z.string().trim().min(1).max(60).optional(),
    blog_id: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const Route = createFileRoute("/api/v1/blogger/select")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          const parsed = Body.safeParse(await readJsonBody(request));
          const blogId = parsed.success ? (parsed.data.blogId ?? parsed.data.blog_id) : undefined;
          if (!blogId) throw new ApiError("validation_error", "Informe blogId.", 422);
          try {
            return jsonOk(await selectBloggerBlogForUser(ctx.userId, blogId), { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao selecionar o blog.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
