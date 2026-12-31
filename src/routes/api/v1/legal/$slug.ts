// GET /api/v1/legal/:slug — documento oficial vigente (público, mesma fonte
// da web: src/lib/legal-content.ts). Slugs: privacidade, termos, cookies,
// licencas (+ aliases privacy/terms/licenses). ?lang=en-US p/ inglês.
import { createFileRoute } from "@tanstack/react-router";
import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { withPublic } from "@/lib/api/v1/_middleware";

export const Route = createFileRoute("/api/v1/legal/$slug")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withPublic(async ({ request, url, requestId }) => {
        const slug = decodeURIComponent(
          new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "",
        );
        const { getLegalDocument } = await import("@/lib/account-backend.server");
        const doc = await getLegalDocument(slug, url.searchParams.get("lang"), url.origin);
        return jsonOk(doc, {
          requestId,
          extraHeaders: { "Cache-Control": "public, max-age=3600" },
        });
      }),
    },
  },
});
