// BlogAI Pro — API Oficial v1: suporte a Idempotency-Key.
//
// Modelo forte (reserva antes de executar):
//  1. reserveIdempotency insere uma linha "em andamento"
//     (response_status=0) ANTES do handler; a UNIQUE
//     (user_id, idempotency_key, method, path) arbitra corrida.
//  2. finalizeIdempotency grava status/corpo reais ao concluir (2xx).
//  3. releaseIdempotency apaga a reserva quando o handler falha, para
//     o retry poder executar.
// Retry com a mesma chave:
//  - concluída  -> replay da resposta original (sem reexecutar);
//  - em andamento recente -> 409 idempotency_in_progress (o cliente
//    aguarda/confere o estado e repete com a MESMA chave);
//  - em andamento velha (>15min, handler certamente morreu) ou
//    expirada -> a reserva é descartada e a execução recomeça.
// Antes, a resposta só era salva DEPOIS do handler (best-effort, erro
// ignorado): se o Worker morria/resposta se perdia após concluir a
// ação (ex.: artigo gerado), nada ficava gravado e o retry duplicava.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ApiError } from "./errors";
import { sha256Hex } from "./api-keys.server";

const MAX_KEY_LEN = 255;
const PROCESSING_STATUS = 0;
const STALE_PROCESSING_MS = 15 * 60 * 1000;

export function readIdempotencyKey(request: Request): string | null {
  const raw = request.headers.get("idempotency-key") ?? request.headers.get("Idempotency-Key");
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_KEY_LEN) return null;
  return trimmed;
}

export interface CachedIdempotentResponse {
  response_status: number;
  response_body: unknown;
}

interface IdemOpts {
  userId: string;
  key: string;
  method: string;
  path: string;
  requestBody: unknown;
}

async function requestHash(opts: IdemOpts): Promise<string> {
  return sha256Hex(JSON.stringify(opts.requestBody ?? null) + "|" + opts.method + "|" + opts.path);
}

async function fetchRow(admin: SupabaseClient<Database>, opts: IdemOpts) {
  const { data } = await admin
    .from("api_idempotency_keys")
    .select("request_hash, response_status, response_body, created_at, expires_at")
    .eq("user_id", opts.userId)
    .eq("idempotency_key", opts.key)
    .eq("method", opts.method)
    .eq("path", opts.path)
    .maybeSingle();
  return data;
}

async function deleteRow(admin: SupabaseClient<Database>, opts: IdemOpts): Promise<void> {
  await admin
    .from("api_idempotency_keys")
    .delete()
    .eq("user_id", opts.userId)
    .eq("idempotency_key", opts.key)
    .eq("method", opts.method)
    .eq("path", opts.path);
}

/**
 * Reserva a chave antes de executar.
 * Retorna a resposta cacheada (replay) ou null quando a reserva foi
 * feita e o handler deve executar. Lança 409 em conflito/em andamento.
 */
export async function reserveIdempotency(
  admin: SupabaseClient<Database>,
  opts: IdemOpts,
): Promise<CachedIdempotentResponse | null> {
  const request_hash = await requestHash(opts);

  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await admin.from("api_idempotency_keys").insert({
      user_id: opts.userId,
      idempotency_key: opts.key,
      method: opts.method,
      path: opts.path,
      request_hash,
      response_status: PROCESSING_STATUS,
      response_body: { __processing: true } as never,
    });
    if (!error) return null; // reservado: executar o handler

    const existing = await fetchRow(admin, opts);
    if (!existing) {
      // Erro de inserção sem linha correspondente: não bloquear a
      // requisição por causa da idempotência.
      console.error("[api:v1] idempotency reserve failed", error);
      return null;
    }
    if (existing.request_hash !== request_hash) {
      throw new ApiError(
        "idempotency_conflict",
        "Idempotency-Key já usada com corpo diferente.",
        409,
      );
    }
    const expired = new Date(existing.expires_at).getTime() < Date.now();
    const processing = existing.response_status === PROCESSING_STATUS;
    const stale =
      processing && Date.now() - new Date(existing.created_at).getTime() > STALE_PROCESSING_MS;
    if (expired || stale) {
      await deleteRow(admin, opts);
      continue; // tenta reservar de novo
    }
    if (processing) {
      throw new ApiError(
        "idempotency_in_progress",
        "Requisição com esta Idempotency-Key ainda em andamento; aguarde e repita com a mesma chave.",
        409,
      );
    }
    return {
      response_status: existing.response_status,
      response_body: existing.response_body,
    };
  }
  throw new ApiError(
    "idempotency_in_progress",
    "Requisição com esta Idempotency-Key ainda em andamento; aguarde e repita com a mesma chave.",
    409,
  );
}

/** Grava a resposta final na reserva (só 2xx; erro é logado, não ignorado em silêncio). */
export async function finalizeIdempotency(
  admin: SupabaseClient<Database>,
  opts: IdemOpts & { responseStatus: number; responseBody: unknown },
): Promise<void> {
  const { error } = await admin
    .from("api_idempotency_keys")
    .update({
      response_status: opts.responseStatus,
      response_body: opts.responseBody as never,
    })
    .eq("user_id", opts.userId)
    .eq("idempotency_key", opts.key)
    .eq("method", opts.method)
    .eq("path", opts.path)
    .eq("response_status", PROCESSING_STATUS);
  if (error) console.error("[api:v1] idempotency finalize failed", error);
}

/** Libera a reserva após falha do handler, permitindo retry real. */
export async function releaseIdempotency(
  admin: SupabaseClient<Database>,
  opts: IdemOpts,
): Promise<void> {
  const { error } = await admin
    .from("api_idempotency_keys")
    .delete()
    .eq("user_id", opts.userId)
    .eq("idempotency_key", opts.key)
    .eq("method", opts.method)
    .eq("path", opts.path)
    .eq("response_status", PROCESSING_STATUS);
  if (error) console.error("[api:v1] idempotency release failed", error);
}

// Compatibilidade com imports antigos.
export const lookupIdempotency = reserveIdempotency;
export async function saveIdempotency(
  admin: SupabaseClient<Database>,
  opts: IdemOpts & { responseStatus: number; responseBody: unknown },
): Promise<void> {
  await finalizeIdempotency(admin, opts);
}
