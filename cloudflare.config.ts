import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "blogai-pro",
    compatibilityDate: "2026-12-15",
    entrypoint: "src/server.ts",
    observability: {
      enabled: true,
    },
    previewUrls: false,
    env: {
      // Public runtime variables, declared here so deploys from the
      // repository never wipe the values configured in the dashboard.
      GEMINI_TEXT_MODEL: { type: "text", value: "gemini-3.6-flash" },
      SUPABASE_URL: {
        type: "text",
        value: "https://ewypxhxjapiwbtwbeeym.supabase.co",
      },
      SUPABASE_PUBLISHABLE_KEY: {
        type: "text",
        value: "sb_publishable_QwKAf2TmyynUsolmwVMkWQ_8Z34EisB",
      },
      TEMPLATE_PRO_PRICE_CENTS: { type: "text", value: "2500" },
      TEMPLATE_PRO_PRICE_USD_CENTS: { type: "text", value: "490" },
      // Secret values live only in the Cloudflare dashboard.
      SYNCPAY_CLIENT_ID: { type: "secret" },
      SYNCPAY_CLIENT_SECRET: { type: "secret" },
      SUPABASE_SERVICE_ROLE_KEY: { type: "secret" },
      TEMPLATE_PRO_DOWNLOAD_URL: { type: "secret" },
      GEMINI_API_KEY: { type: "secret" },
    },
  },
});
