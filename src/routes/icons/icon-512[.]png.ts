import { createFileRoute } from "@tanstack/react-router";
import { PWA_ICON_512_BASE64 } from "@/lib/pwa-icons.server";
import { pwaIconResponse } from "@/lib/pwa-icon-response.server";

export const Route = createFileRoute("/icons/icon-512.png")({
  server: {
    handlers: {
      GET: () => pwaIconResponse(PWA_ICON_512_BASE64),
    },
  },
});
