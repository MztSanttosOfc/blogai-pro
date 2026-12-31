import { createFileRoute } from "@tanstack/react-router";
import { PWA_FAVICON_32_BASE64 } from "@/lib/pwa-icons.server";
import { pwaIconResponse } from "@/lib/pwa-icon-response.server";

export const Route = createFileRoute("/icons/favicon-32.png")({
  server: {
    handlers: {
      GET: () => pwaIconResponse(PWA_FAVICON_32_BASE64),
    },
  },
});
