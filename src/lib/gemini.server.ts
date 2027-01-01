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

/**
 * Cadeia de modelos de texto para erro transitório do provedor.
 * A cota gratuita do Gemini é por modelo e o modelo principal também
 * responde 503 em pico de demanda. Em 01/01/2027 o log de produção
 * mostrou a cota diária do gemini-3.6-flash esgotada (20/dia no
 * gratuito) e os reservas gemini-2.5-* respondendo 404, porque não
 * estão mais disponíveis para usuários novos; o próprio Google
 * indicou o gemini-3.5-flash-lite. Os Flash-Lite atuais têm cota
 * diária bem maior, então são os reservas certos. Tentar o próximo
 * modelo da cadeia usa outra cota e resolve sem o usuário repetir o
 * toque. Nunca chamar dois modelos em paralelo para a mesma
 * resposta: isso queima a cota em dobro e piora o limite.
 */
export function geminiTextModelChain(): string[] {
  const configured = process.env.GEMINI_TEXT_MODELS?.split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const chain = configured?.length
    ? configured
    : [
        geminiTextModel(),
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-3.8-flash",
      ];
  return [...new Set(chain)];
}

export function geminiImageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1";
}
