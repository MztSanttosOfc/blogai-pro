// BlogAI Pro — API Oficial v1: middleware compartilhado (Fase 3).
// Suporta duas formas de autenticação Bearer:
//   1) JWT do Supabase (usuário logado no app)   → context.authType = "jwt"
//   2) API Key BlogAI Pro (bap_live_...)          → context.authType = "api_key"
// Também aplica: rate limiting, idempotência, logging centralizado.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { ApiError } from "./errors";
import { corsPreflight, jsonError, jsonOk, newRequestId, toErrorResponse } from "./envelope";
import { isTokenLikeApiKey, verifyApiKey, type ApiKeyRow } from "./api-keys.server";
import { checkRateLimit, rateLimitHeaders } from "./rate-limit";
import { extractIp, logRequest, type RequestLogEntry } from "./logging";
import {
  finalizeIdempotency,
  readIdempotencyKey,
  releaseIdempotency,
  reserveIdempotency,
} from "./idempotency";
import { hasScope, type ApiScope } from "./scopes";

export type AuthType = "jwt" | "api_key";

export interface AuthContext {
  supabase: SupabaseClient<Database>;
  userId: string;
  token: string;
  claims: Record<string, unknown>;
  authType: AuthType;
  apiKey: ApiKeyRow | null;
}

export interface HandlerContext {
  request: Request;
  url: URL;
  requestId: string;
}

export interface AuthedHandlerContext extends HandlerContext {
  ctx: AuthContext;
}

export type PublicHandler = (ctx: HandlerContext) => Promise<Response> | Response;
export type AuthedHandler = (ctx: AuthedHandlerContext) => Promise<Response> | Response;

function readEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new ApiError("internal_error", `Configuração ausente (${name}).`, 500);
  return value;
}

function userClient(token: string): SupabaseClient<Database> {
  const SUPABASE_URL = readEnv("SUPABASE_URL");
  const SUPABASE_PUBLISHABLE_KEY = readEnv("SUPABASE_PUBLISHABLE_KEY");
  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

async function adminClient(): Promise<SupabaseClient<Database>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as SupabaseClient<Database>;
}

async function verifyBearer(request: Request): Promise<AuthContext> {
  const authHeader = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!authHeader) throw new ApiError("unauthorized", "Token não informado.", 401);
  if (!authHeader.startsWith("Bearer ")) {
    throw new ApiError("unauthorized", "Apenas tokens Bearer são aceitos.", 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) throw new ApiError("unauthorized", "Token vazio.", 401);

  // ---- API Key path (bap_live_...) ------------------------------------
  if (isTokenLikeApiKey(token)) {
    const admin = await adminClient();
    const row = await verifyApiKey(admin, token);
    if (!row) throw new ApiError("api_key_invalid", "API Key inválida.", 401);
    if (row.revoked_at) throw new ApiError("api_key_revoked", "API Key revogada.", 401);
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      throw new ApiError("api_key_expired", "API Key expirada.", 401);
    }

    // Awaited: promise solta após a resposta pode ser cancelada no Worker.
    await admin
      .from("api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", row.id);

    // ATENÇÃO (P0): o client abaixo é service-role e IGNORA RLS. O
    // isolamento entre usuários depende de TODA consulta filtrar por
    // ctx.userId (helpers em src/lib/*.server.ts exigem userId) e de o
    // escopo da chave ser conferido em withAuth antes do handler.
    return {
      supabase: admin,
      userId: row.user_id,
      token,
      claims: { sub: row.user_id, api_key_id: row.id },
      authType: "api_key",
      apiKey: row,
    };
  }

  // ---- JWT path -------------------------------------------------------
  const supabase = userClient(token);
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) {
    throw new ApiError("invalid_token", "Token inválido ou expirado.", 401);
  }

  return {
    supabase,
    userId: data.claims.sub as string,
    token,
    claims: data.claims as Record<string, unknown>,
    authType: "jwt",
    apiKey: null,
  };
}

function mergeHeaders(res: Response, extra: Record<string, string>): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

export interface WithAuthOptions {
  /** Escopo exigido quando a autenticação é por API Key. JWT sempre passa. */
  scope?: ApiScope;
  /** Rota exclusiva do app logado: API Key recebe 403 mesmo com "*". */
  jwtOnly?: boolean;
}

export function withAuth(handler: AuthedHandler, options: WithAuthOptions = {}) {
  return async ({ request }: { request: Request }): Promise<Response> => {
    if (request.method === "OPTIONS") return corsPreflight();
    const requestId = newRequestId();
    const started = Date.now();
    const url = new URL(request.url);

    let ctx: AuthContext | null = null;
    let response: Response;
    // Reserva de idempotência ativa (para liberar se o handler falhar).
    let idemReservation: {
      userId: string;
      key: string;
      method: string;
      path: string;
      requestBody: unknown;
    } | null = null;

    try {
      ctx = await verifyBearer(request);

      // Escopos da API Key (P0): chave de plugin não é login do usuário.
      if (ctx.authType === "api_key") {
        if (options.jwtOnly) {
          throw new ApiError(
            "forbidden",
            "Este recurso exige login no BlogAI Pro e não aceita API Key.",
            403,
          );
        }
        if (options.scope && !hasScope(ctx.apiKey?.scopes, options.scope)) {
          throw new ApiError(
            "forbidden",
            `API Key sem o escopo necessário (${options.scope}). Gere uma nova chave em Conectar WordPress.`,
            403,
          );
        }
      }

      // Rate limit (aplicado apenas quando existir client admin disponível)
      const admin = await adminClient();
      const info = await checkRateLimit(admin, {
        userId: ctx.userId,
        apiKeyId: ctx.apiKey?.id ?? null,
        limitOverride: ctx.apiKey?.rate_limit_per_minute,
      });

      // Idempotency: apenas para métodos de escrita.
      const idKey = readIdempotencyKey(request);
      const isWrite = ["POST", "PATCH", "PUT", "DELETE"].includes(request.method);
      let requestBodyForIdem: unknown = null;

      if (idKey && isWrite) {
        try {
          const cloned = request.clone();
          const text = await cloned.text();
          try {
            requestBodyForIdem = text ? JSON.parse(text) : null;
          } catch {
            // Corpo não-JSON (ex.: multipart do avatar): o hash precisa
            // distinguir payloads diferentes com a mesma chave.
            requestBodyForIdem = text
              ? { __raw_length: text.length, __raw_head: text.slice(0, 65536) }
              : null;
          }
        } catch {
          requestBodyForIdem = null;
        }

        // Reserva ANTES de executar: se a resposta se perder depois de
        // a ação concluir, o retry encontra a reserva/resposta e não
        // reexecuta (não duplica artigo nem cobra de novo).
        const reservation = {
          userId: ctx.userId,
          key: idKey,
          method: request.method,
          path: url.pathname,
          requestBody: requestBodyForIdem,
        };
        const cached = await reserveIdempotency(admin, reservation);
        // Só marca como nossa depois de reservar: um 409 (conflito/em
        // andamento de outra requisição) não pode liberar a reserva alheia.
        if (!cached) idemReservation = reservation;
        if (cached) {
          response = new Response(JSON.stringify(cached.response_body), {
            status: cached.response_status,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "X-Request-Id": requestId,
              "X-Idempotent-Replayed": "true",
              ...rateLimitHeaders(info),
            },
          });
          await logRequest(
            admin,
            buildLog(ctx, request, url, response.status, null, requestId, Date.now() - started),
          );
          return response;
        }
      }

      response = await handler({ request, url, requestId, ctx });
      response = mergeHeaders(response, rateLimitHeaders(info));

      // Finalizar a reserva com a resposta real (2xx) ANTES do log:
      // é o que o retry vai receber em replay. Falha do handler
      // (não-2xx) libera a reserva para o retry poder executar.
      if (idemReservation) {
        if (response.status >= 200 && response.status < 300) {
          try {
            const bodyText = await response.clone().text();
            const bodyJson = bodyText ? JSON.parse(bodyText) : null;
            await finalizeIdempotency(admin, {
              ...idemReservation,
              responseStatus: response.status,
              responseBody: bodyJson,
            });
          } catch (e) {
            console.error("[api:v1] idempotency finalize failed", e);
          }
        } else {
          await releaseIdempotency(admin, idemReservation);
        }
        idemReservation = null;
      }

      await logRequest(
        admin,
        buildLog(ctx, request, url, response.status, null, requestId, Date.now() - started),
      );
      return response;
    } catch (err) {
      response = toErrorResponse(err, requestId, request.headers);
      if (ctx && idemReservation) {
        // Handler falhou: libera a reserva (retry com a mesma chave
        // executa de verdade em vez de replay de erro).
        try {
          const admin = await adminClient();
          await releaseIdempotency(admin, idemReservation);
        } catch (e) {
          console.error("[api:v1] idempotency release failed", e);
        }
        idemReservation = null;
      }
      if (ctx) {
        const admin = await adminClient();
        const code = err instanceof ApiError ? err.code : "internal_error";
        await logRequest(
          admin,
          buildLog(ctx, request, url, response.status, code, requestId, Date.now() - started),
        );
      }
      return response;
    }
  };
}

function buildLog(
  ctx: AuthContext,
  request: Request,
  url: URL,
  status: number,
  errorCode: string | null,
  requestId: string,
  durationMs: number,
): RequestLogEntry {
  return {
    requestId,
    userId: ctx.userId,
    apiKeyId: ctx.apiKey?.id ?? null,
    authType: ctx.authType,
    method: request.method,
    path: url.pathname,
    statusCode: status,
    errorCode,
    durationMs,
    ipAddress: extractIp(request),
    userAgent: request.headers.get("user-agent"),
  };
}

export function withPublic(handler: PublicHandler) {
  return async ({ request }: { request: Request }): Promise<Response> => {
    if (request.method === "OPTIONS") return corsPreflight();
    const requestId = newRequestId();
    try {
      const url = new URL(request.url);
      return await handler({ request, url, requestId });
    } catch (err) {
      return toErrorResponse(err, requestId, request.headers);
    }
  };
}

export function createServerPublishableClient(): SupabaseClient<Database> {
  const SUPABASE_URL = readEnv("SUPABASE_URL");
  const key = readEnv("SUPABASE_PUBLISHABLE_KEY");
  return createClient<Database>(SUPABASE_URL, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export function methodNotAllowed(requestId: string): Response {
  return jsonError("method_not_allowed", "Método HTTP não suportado.", {
    status: 405,
    requestId,
  });
}

// Reexport for existing endpoints
export { jsonOk };
