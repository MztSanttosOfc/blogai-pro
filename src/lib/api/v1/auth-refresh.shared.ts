/**
 * Classificação do erro de refresh (sessão persistente, 01/01/2027).
 *
 * Só recusa definitiva do refresh token pode fazer o cliente apagar a
 * sessão. Instabilidade do Supabase/rede/rate limit vira erro temporário
 * (503/429) para o app continuar logado e tentar de novo depois.
 */

export interface AuthRefreshErrorLike {
  status?: number;
  code?: string;
  name?: string;
  message?: string;
}

export type AuthRefreshFailure =
  | { kind: "definitive"; code: "invalid_token"; status: 401 }
  | { kind: "temporary"; code: "auth_unavailable" | "rate_limited"; status: 503 | 429 };

const DEFINITIVE_CODES = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_not_found",
  "session_expired",
  "user_not_found",
  "user_banned",
  "invalid_grant",
]);

export function classifyAuthRefreshError(error: AuthRefreshErrorLike | null | undefined): AuthRefreshFailure {
  const status = typeof error?.status === "number" ? error.status : 0;
  const code = typeof error?.code === "string" ? error.code : "";
  const message = typeof error?.message === "string" ? error.message.toLowerCase() : "";

  if (status === 429 || code === "over_request_rate_limit" || code === "rate_limited") {
    return { kind: "temporary", code: "rate_limited", status: 429 };
  }
  if (DEFINITIVE_CODES.has(code)) {
    return { kind: "definitive", code: "invalid_token", status: 401 };
  }
  if (
    (status === 400 || status === 401 || status === 403) &&
    /invalid refresh token|refresh token.*(invalid|expired|revoked|not found)|session.*(expired|not found)/.test(message)
  ) {
    return { kind: "definitive", code: "invalid_token", status: 401 };
  }
  // Rede, 5xx, timeout, erro desconhecido: preservar a sessão do cliente.
  return { kind: "temporary", code: "auth_unavailable", status: 503 };
}
