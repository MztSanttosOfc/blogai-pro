// GET /api/v1/blogger/blogs — blogs da conta Google conectada.
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withAuth } from "@/lib/api/v1/_middleware";
import { mapContentError } from "@/lib/api/v1/content-guard.server";
import { listBloggerBlogsForUser } from "@/lib/blogger-connection.server";

export const Route = createFileRoute("/api/v1/blogger/blogs")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          try {
            return jsonOk(await listBloggerBlogsForUser(ctx.userId), { requestId });
          } catch (err) {
            throw mapContentError(err, "Falha ao listar os blogs.");
          }
        },
        { jwtOnly: true },
      ),
    },
  },
});
