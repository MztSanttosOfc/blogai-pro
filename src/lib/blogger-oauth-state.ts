// Estado OAuth do Blogger assinado no servidor (HMAC-SHA256, WebCrypto).
// O `state` carrega apenas: versão, user_id, destino do retorno
// (mobile|web), expiração curta e um nonce de uso único (consumido na
// tabela public.blogger_oauth_states). Nunca carrega código nem token.
// Módulo puro (sem imports) para ser testável fora do Worker.

export type BloggerReturnTo = "mobile" | "web";

export interface BloggerOAuthStatePayload {
  v: 1;
  uid: string;
  rt: BloggerReturnTo;
  /** Expiração em segundos Unix. */
  exp: number;
  nonce: string;
}

export const BLOGGER_STATE_PREFIX = "bap1.";
export const BLOGGER_STATE_TTL_SECONDS = 600; // 10 minutos

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export function newOAuthNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function signBloggerOAuthState(
  secret: string,
  payload: BloggerOAuthStatePayload,
): Promise<string> {
  const body = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return `${BLOGGER_STATE_PREFIX}${body}.${base64UrlEncode(sig)}`;
}

export type VerifyStateResult =
  | { ok: true; payload: BloggerOAuthStatePayload }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

export async function verifyBloggerOAuthState(
  secret: string,
  state: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<VerifyStateResult> {
  if (!state.startsWith(BLOGGER_STATE_PREFIX)) return { ok: false, reason: "malformed" };
  const rest = state.slice(BLOGGER_STATE_PREFIX.length);
  const dot = rest.lastIndexOf(".");
  if (dot <= 0) return { ok: false, reason: "malformed" };
  const body = rest.slice(0, dot);
  const sigPart = rest.slice(dot + 1);
  let sig: Uint8Array;
  let payload: BloggerOAuthStatePayload;
  try {
    sig = base64UrlDecode(sigPart);
    payload = JSON.parse(
      new TextDecoder().decode(base64UrlDecode(body)),
    ) as BloggerOAuthStatePayload;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (
    payload.v !== 1 ||
    typeof payload.uid !== "string" ||
    !payload.uid ||
    (payload.rt !== "mobile" && payload.rt !== "web") ||
    typeof payload.exp !== "number" ||
    typeof payload.nonce !== "string" ||
    !payload.nonce
  ) {
    return { ok: false, reason: "malformed" };
  }
  const key = await hmacKey(secret);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    sig as BufferSource,
    new TextEncoder().encode(body),
  );
  if (!valid) return { ok: false, reason: "bad_signature" };
  if (payload.exp < nowSeconds) return { ok: false, reason: "expired" };
  return { ok: true, payload };
}

export function isSignedBloggerState(state: string | null | undefined): boolean {
  return typeof state === "string" && state.startsWith(BLOGGER_STATE_PREFIX);
}

/** Deep link de retorno ao app: só status, nunca código/token. */
export function bloggerDeepLink(status: "connected" | "error"): string {
  return `blogaipro://blogger/callback?status=${status}`;
}
