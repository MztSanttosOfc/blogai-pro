/**
 * Server-only configuration for calling the Gemini API directly.
 *
 * This replaces the Lovable AI gateway: the app now talks to Google with its
 * own key (`GEMINI_API_KEY`, server environment only — never commit it and
 * never expose it to the client bundle).
 *
 * We use Gemini's OpenAI-compatible endpoint, so the existing
 * chat-completions / images request and response shapes keep working.
 * Models can be overridden through the environment when Google retires or
 * reprices a model, without a code change:
 *   GEMINI_TEXT_MODEL   (default: gemini-3.8-flash)
 *   GEMINI_IMAGE_MODEL  (default: gemini-nano-banana-2.1)
 *
 * Import only from server-function handlers or other `.server.ts` modules.
 */

export const GEMINI_CHAT_COMPLETIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

/**
 * Native Gemini image generation endpoint. The OpenAI-compatible images
 * endpoint does not support the Nano Banana image models (it returns 404
 * "not supported for predict"), so images go through generateContent.
 */
export function geminiImageGenerateContentUrl(): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${geminiImageModel()}:generateContent`;
}

export function getGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY;
}

export function geminiTextModel(): string {
  return process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.8-flash";
}

export function geminiImageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1";
}
