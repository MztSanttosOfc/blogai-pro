// BlogAI Pro 1.2.0 — lógica pura do backend de conta/dinheiro/recompensas.
// Sem I/O, sem segredos: pode ser testada isoladamente (scripts/test-*.mjs
// espelham estes contratos) e importada por rotas/serviços server-only.

// ---------------------------------------------------------------------------
// Recompensas / quiz
// ---------------------------------------------------------------------------

export interface StoredQuizQuestion {
  question: string;
  options: string[];
  /** Índice da alternativa correta. NUNCA sai do servidor antes do submit. */
  correct: number;
}

export interface PublicQuizQuestion {
  id: number;
  question: string;
  options: string[];
}

export function validateStoredQuiz(raw: unknown): StoredQuizQuestion[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 20) return null;
  const out: StoredQuizQuestion[] = [];
  for (const item of raw) {
    const q = item as Partial<StoredQuizQuestion> | null;
    if (!q || typeof q.question !== "string" || !q.question.trim()) return null;
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) return null;
    const options = q.options.map((o) => (typeof o === "string" ? o.trim() : ""));
    if (options.some((o) => !o) || new Set(options).size !== options.length) return null;
    if (
      !Number.isInteger(q.correct) ||
      (q.correct as number) < 0 ||
      (q.correct as number) >= options.length
    ) {
      return null;
    }
    out.push({ question: q.question.trim(), options, correct: q.correct as number });
  }
  return out;
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Perguntas públicas: embaralha perguntas e alternativas e REMOVE o índice
 * correto. A resposta é conferida pelo texto da alternativa no servidor,
 * então o embaralhamento não vaza o gabarito.
 */
export function publicQuizQuestions(
  stored: StoredQuizQuestion[],
  rng: () => number = Math.random,
): PublicQuizQuestion[] {
  return shuffled(
    stored.map((q, idx) => ({ id: idx, question: q.question, options: shuffled(q.options, rng) })),
    rng,
  );
}

export interface QuizAnswerInput {
  id: number;
  answer: string;
}

export function gradeQuiz(
  stored: StoredQuizQuestion[],
  answers: QuizAnswerInput[],
): { correct: number; total: number; score: number } {
  const seen = new Set<number>();
  let correct = 0;
  for (const a of answers) {
    if (seen.has(a.id)) continue; // resposta duplicada não conta duas vezes
    seen.add(a.id);
    const q = stored[a.id];
    if (!q) continue;
    const correctText = q.options[q.correct];
    if (typeof correctText === "string" && a.answer.trim() === correctText.trim()) correct++;
  }
  const total = stored.length;
  return { correct, total, score: total > 0 ? Math.round((correct / total) * 100) : 0 };
}

// ---------------------------------------------------------------------------
// Avatar (validação por conteúdo, não pelo Content-Type declarado)
// ---------------------------------------------------------------------------

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MIN_DIMENSION = 16;
export const AVATAR_MAX_DIMENSION = 4096;

export interface DetectedImage {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
  width: number;
  height: number;
}

function u32be(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function u16be(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function u24le(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
}
function ascii(b: Uint8Array, o: number, len: number): string {
  return String.fromCharCode(...b.slice(o, o + len));
}

/** Detecta tipo real + dimensões a partir dos magic bytes. Null = inválido. */
export function detectImage(bytes: Uint8Array): DetectedImage | null {
  // PNG: assinatura + IHDR
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    ascii(bytes, 12, 4) === "IHDR"
  ) {
    return { mime: "image/png", ext: "png", width: u32be(bytes, 16), height: u32be(bytes, 20) };
  }
  // JPEG: SOI + varredura de marcadores até SOF0/SOF1/SOF2
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let o = 2;
    while (o + 9 < bytes.length) {
      if (bytes[o] !== 0xff) return null;
      const marker = bytes[o + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return {
          mime: "image/jpeg",
          ext: "jpg",
          height: u16be(bytes, o + 5),
          width: u16be(bytes, o + 7),
        };
      }
      if (marker === 0xd9 || marker === 0xda) return null; // EOI/SOS sem SOF
      const len = u16be(bytes, o + 2);
      if (len < 2) return null;
      o += 2 + len;
    }
    return null;
  }
  // WebP: RIFF....WEBP + VP8 / VP8L / VP8X
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8X") {
      return {
        mime: "image/webp",
        ext: "webp",
        width: u24le(bytes, 24) + 1,
        height: u24le(bytes, 27) + 1,
      };
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
      return {
        mime: "image/webp",
        ext: "webp",
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return {
        mime: "image/webp",
        ext: "webp",
        width: (bytes[26] | (bytes[27] << 8)) & 0x3fff,
        height: (bytes[28] | (bytes[29] << 8)) & 0x3fff,
      };
    }
    return null;
  }
  return null;
}

export type AvatarValidation =
  | { ok: true; image: DetectedImage }
  | { ok: false; reason: "empty" | "too_large" | "unsupported_type" | "bad_dimensions" };

export function validateAvatarBytes(bytes: Uint8Array): AvatarValidation {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > AVATAR_MAX_BYTES) return { ok: false, reason: "too_large" };
  const image = detectImage(bytes);
  if (!image) return { ok: false, reason: "unsupported_type" };
  if (
    image.width < AVATAR_MIN_DIMENSION ||
    image.height < AVATAR_MIN_DIMENSION ||
    image.width > AVATAR_MAX_DIMENSION ||
    image.height > AVATAR_MAX_DIMENSION
  ) {
    return { ok: false, reason: "bad_dimensions" };
  }
  return { ok: true, image };
}

/** Decodifica `data:image/...;base64,...` com teto de tamanho antes de alocar. */
export function decodeAvatarDataUrl(dataUrl: string): Uint8Array | null {
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const b64 = m[1].replace(/\s/g, "");
  // Teto aproximado: rejeita antes de decodificar payloads gigantes.
  if (b64.length > Math.ceil((AVATAR_MAX_BYTES * 4) / 3) + 4) return null;
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Pagamentos / assinatura
// ---------------------------------------------------------------------------

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "expired" | "canceled";

/** Normaliza status do provedor (SyncPay/Stripe) para o contrato da API. */
export function mapProviderPaymentStatus(raw: string | null | undefined): PaymentStatus | null {
  switch ((raw ?? "").toLowerCase()) {
    case "completed":
    case "paid":
    case "approved":
    case "succeeded":
    case "complete":
      return "paid";
    case "pending":
    case "processing":
    case "requires_payment_method":
    case "requires_confirmation":
    case "requires_action":
    case "open":
      return "pending";
    case "failed":
    case "payment_failed":
    case "declined":
      return "failed";
    case "refunded":
    case "med": // devolução Pix (MED) — dinheiro voltou ao pagador
      return "refunded";
    case "expired":
      return "expired";
    case "canceled":
    case "cancelled":
      return "canceled";
    default:
      return null;
  }
}

export interface SubscriptionLike {
  plan_id: string;
  status: string;
  current_period_end: string | null;
  billing_method?: string | null;
  provider_status?: string | null;
  cancel_at_period_end?: boolean | null;
  stripe_subscription_id?: string | null;
  syncpay_subscription_id?: string | null;
  pending_plan_id?: string | null;
  pending_subscription_token?: string | null;
}

export type CancelDecision =
  | { kind: "no_paid_plan" }
  | { kind: "already_canceled"; accessUntil: string | null }
  | {
      kind: "cancel";
      provider: "stripe" | "syncpay_pix_automatico" | "syncpay_pix_one_time";
      periodEnded: boolean;
      accessUntil: string | null;
      /** true quando o plano volta para free já (período pago acabou). */
      downgradeNow: boolean;
    };

/**
 * Efeito correto do cancelamento de renovação: nunca retira acesso já pago;
 * só encerra cobranças futuras. Pix único não tem renovação para cancelar no
 * provedor — registra-se a intenção e o plano expira no fim do período.
 */
export function decideCancelRenewal(
  sub: SubscriptionLike | null,
  now: Date = new Date(),
): CancelDecision {
  if (!sub) return { kind: "no_paid_plan" };
  if (sub.plan_id === "free") {
    // Só adesão pendente (QR não autorizado): cancelar encerra a autorização.
    if (sub.pending_subscription_token) {
      return {
        kind: "cancel",
        provider: "syncpay_pix_automatico",
        periodEnded: false,
        accessUntil: null,
        downgradeNow: false,
      };
    }
    return { kind: "no_paid_plan" };
  }
  if (sub.status === "canceled" || sub.cancel_at_period_end) {
    return { kind: "already_canceled", accessUntil: sub.current_period_end };
  }
  const periodEnded =
    sub.current_period_end != null && new Date(sub.current_period_end).getTime() <= now.getTime();
  const provider = sub.stripe_subscription_id
    ? "stripe"
    : sub.billing_method === "pix_automatico" && sub.syncpay_subscription_id
      ? "syncpay_pix_automatico"
      : "syncpay_pix_one_time";
  return {
    kind: "cancel",
    provider,
    periodEnded,
    accessUntil: periodEnded ? null : sub.current_period_end,
    downgradeNow: periodEnded,
  };
}

// ---------------------------------------------------------------------------
// Exclusão de conta (confirmação forte)
// ---------------------------------------------------------------------------

export const DELETE_CONFIRMATION_WORD = "EXCLUIR";
export const REAUTH_WINDOW_SECONDS = 10 * 60;

export type DeleteGuardResult =
  | { ok: true; method: "password" | "recent_auth" }
  | {
      ok: false;
      reason: "confirmation_mismatch" | "reauth_required";
      message: string;
    };

/**
 * Guarda pura da exclusão: exige a palavra EXCLUIR e prova recente de
 * identidade — senha (verificada no servidor) OU autenticação recente
 * (claim `amr` do Supabase Auth com timestamp dentro da janela). Contas
 * só-Google não têm senha: o caminho delas é login recente (reauth).
 */
export function evaluateDeleteGuard(
  body: { confirmation?: unknown; password?: unknown },
  claims: Record<string, unknown>,
  now: Date = new Date(),
): DeleteGuardResult {
  if (body.confirmation !== DELETE_CONFIRMATION_WORD) {
    return {
      ok: false,
      reason: "confirmation_mismatch",
      message: `Digite ${DELETE_CONFIRMATION_WORD} para confirmar a exclusão definitiva.`,
    };
  }
  if (typeof body.password === "string" && body.password.length > 0) {
    return { ok: true, method: "password" };
  }
  const amr = claims.amr;
  if (Array.isArray(amr)) {
    const nowSec = Math.floor(now.getTime() / 1000);
    for (const entry of amr) {
      const ts = (entry as { timestamp?: unknown })?.timestamp;
      if (typeof ts === "number" && nowSec - ts >= 0 && nowSec - ts <= REAUTH_WINDOW_SECONDS) {
        return { ok: true, method: "recent_auth" };
      }
    }
  }
  return {
    ok: false,
    reason: "reauth_required",
    message:
      "Confirme sua identidade: informe sua senha ou entre novamente na conta e repita a exclusão em até 10 minutos.",
  };
}

// ---------------------------------------------------------------------------
// Legal
// ---------------------------------------------------------------------------

export type LegalSlug = "privacidade" | "termos" | "cookies" | "licencas";

const LEGAL_ALIASES: Record<string, LegalSlug> = {
  privacidade: "privacidade",
  privacy: "privacidade",
  "politica-de-privacidade": "privacidade",
  termos: "termos",
  terms: "termos",
  "termos-de-uso": "termos",
  cookies: "cookies",
  licencas: "licencas",
  licenses: "licencas",
  licences: "licencas",
};

export function normalizeLegalSlug(raw: string): LegalSlug | null {
  return LEGAL_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
