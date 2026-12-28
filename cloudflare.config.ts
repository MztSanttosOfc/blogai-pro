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
      ACTIVATION_REMINDER_ENABLED: { type: "text", value: "true" },
      ACTIVATION_REMINDER_DRY_RUN: { type: "text", value: "false" },
      ACTIVATION_REMINDER_DAILY_LIMIT: { type: "text", value: "90" },
      ACTIVATION_REMINDER_TEST_EMAIL: {
        type: "text",
        value: "junnior.monzart.santtos1997@gmail.com",
      },
      // Secret values live only in the Cloudflare dashboard.
      GEMINI_API_KEY: { type: "secret" },
      RESEND_API_KEY: { type: "secret" },
      ACTIVATION_REMINDER_CRON_SECRET: { type: "secret" },
    },
  },
});
