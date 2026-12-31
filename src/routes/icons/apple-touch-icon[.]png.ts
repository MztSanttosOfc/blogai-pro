import { createFileRoute } from "@tanstack/react-router";
import { PWA_APPLE_TOUCH_ICON_BASE64 } from "@/lib/pwa-icons.server";
import { pwaIconResponse } from "@/lib/pwa-icon-response.server";

export const Route = createFileRoute("/icons/apple-touch-icon.png")({
  server: {
    handlers: {
      GET: () => pwaIconResponse(PWA_APPLE_TOUCH_ICON_BASE64),
    },
  },
});
