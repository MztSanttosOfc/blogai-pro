import { createFileRoute } from "@tanstack/react-router";
import { PWA_MASKABLE_512_BASE64 } from "@/lib/pwa-icons.server";
import { pwaIconResponse } from "@/lib/pwa-icon-response.server";

export const Route = createFileRoute("/icons/maskable-512.png")({
  server: {
    handlers: {
      GET: () => pwaIconResponse(PWA_MASKABLE_512_BASE64),
    },
  },
});
