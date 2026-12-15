import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "blogai-pro",
    compatibilityDate: "2026-12-15",
    entrypoint: "src/server.ts",
    observability: {
      enabled: true,
    },
  },
});
