/**
 * Server-only SyncPay API client. NEVER import this from client code.
 * Credentials are read from environment secrets at call time.
 *
 * Docs: https://syncpay.apidog.io
 *  - Auth:        POST /api/partner/v1/auth-token       (client_id + client_secret -> Bearer, 1h)
 *  - Cash-in:     POST /api/partner/v1/cash-in          (creates a Pix charge)
 *  - Transaction: GET  /api/partner/v1/transaction/{id} (independent status check)
 */

const DEFAULT_BASE = "https://api.syncpayments.com.br";

function baseUrl(): string {
  return (process.env.SYNCPAY_API_BASE || DEFAULT_BASE).replace(/\/$/, "");
}

// Simple in-process token cache (token is valid ~1h).
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAuthToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.token;
  }

  const clientId = process.env.SYNCPAY_CLIENT_ID;
  const clientSecret = process.env.SYNCPAY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Credenciais da SyncPay não configuradas.");
  }

  const res = await fetch(`${baseUrl()}/api/partner/v1/auth-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[syncpay] auth failed", res.status, text.slice(0, 500));
    throw new Error(`Falha na autenticação SyncPay (${res.status}).`);
  }

  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("SyncPay não retornou token de acesso.");

  cachedToken = {
    token: json.access_token,
    expiresAt: now + (json.expires_in ?? 3600) * 1000,
  };
  return cachedToken.token;
}

export interface CashInClient {
  name: string;
  cpf: string;
  email: string;
  phone: string;
}

export interface CashInResult {
  message: string;
  pixCode: string;
  identifier: string;
}

/** Creates a Pix charge (Cash-In) and returns the copy-paste/QR code + identifier. */
export async function createCashIn(params: {
  amount: number; // in BRL (reais)
  description: string;
  webhookUrl: string;
  client: CashInClient;
}): Promise<CashInResult> {
  const token = await getAuthToken();

  const res = await fetch(`${baseUrl()}/api/partner/v1/cash-in`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      amount: Number(params.amount.toFixed(2)),
      description: params.description,
      webhook_url: params.webhookUrl,
      client: {
        name: params.client.name,
        cpf: params.client.cpf,
        email: params.client.email,
        phone: params.client.phone,
      },
    }),
    signal: AbortSignal.timeout(20000),
  });

  const json = (await res.json().catch(() => ({}))) as {
    message?: string;
    pix_code?: string;
    identifier?: string;
    errors?: Record<string, string[]>;
  };

  if (!res.ok || !json.pix_code || !json.identifier) {
    const detail =
      json.message ||
      (json.errors ? Object.values(json.errors).flat().join(" ") : "") ||
      `HTTP ${res.status}`;
    throw new Error(`Falha ao gerar o Pix: ${detail}`);
  }

  return {
    message: json.message ?? "",
    pixCode: json.pix_code,
    identifier: json.identifier,
  };
}

export type SyncPayStatus = "pending" | "completed" | "failed" | "refunded" | "med";

export interface TransactionStatus {
  identifier: string;
  status: SyncPayStatus | string;
  amount: number | null;
}

/** Independently queries the real status of a transaction by its identifier. */
export async function getTransaction(identifier: string): Promise<TransactionStatus> {
  const token = await getAuthToken();

  const res = await fetch(
    `${baseUrl()}/api/partner/v1/transaction/${encodeURIComponent(identifier)}`,
    {
      method: "GET",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!res.ok) {
    throw new Error(`Falha ao consultar transação SyncPay (${res.status}).`);
  }

  const json = (await res.json()) as {
    data?: { reference_id?: string; status?: string; amount?: number };
  };
  const data = json.data ?? {};
  return {
    identifier: data.reference_id ?? identifier,
    status: (data.status as SyncPayStatus) ?? "pending",
    amount: typeof data.amount === "number" ? data.amount : null,
  };
}

// ===== Assinaturas / Pix Automático =====
// Docs: https://docs.syncpayments.com.br/assinaturas/webhooks
//  - Plano:    POST /api/partner/v1/subscription-plans
//  - Adesão:   POST /api/partner/v1/subscription-plans/{token}/enroll
//  - Cancelar: PATCH /api/partner/v1/subscriptions/{token}/cancel
//  - Webhook:  POST /api/partner/v1/webhooks (um por evento, segredo único)

async function syncpayRequest(
  path: string,
  init: { method: string; body?: unknown; idempotencyKey?: string },
): Promise<Record<string, unknown>> {
  const token = await getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const res = await fetch(`${baseUrl()}/api/partner/v1${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errors = json.errors as Record<string, string[]> | undefined;
    const detail =
      (json.message as string) ||
      (errors ? Object.values(errors).flat().join(" ") : "") ||
      `HTTP ${res.status}`;
    throw new Error(`SyncPay: ${detail}`);
  }
  return (json.data as Record<string, unknown>) ?? json;
}

export interface SyncPayPlanResult {
  token: string;
}

/** Creates a 30-day Pix Automático subscription plan (Pro/Premium). */
export async function createSubscriptionPlan(params: {
  name: string;
  amountCents: number;
}): Promise<SyncPayPlanResult> {
  const data = await syncpayRequest("/subscription-plans", {
    method: "POST",
    body: {
      name: params.name,
      amount: (params.amountCents / 100).toFixed(2),
      periodicity_days: 30,
      billing_methods: ["pix_automatico"],
      default_billing_method: "pix_automatico",
      billing_method: "pix_automatico",
    },
  });
  const token = (data.token as string) || (data.id as string);
  if (!token) throw new Error("SyncPay não retornou o token do plano.");
  return { token };
}

export interface EnrollResult {
  subscriptionToken: string;
  mandateId: string | null;
  qrCode: string | null;
  status: string;
}

/**
 * Enrolls a subscriber in Pix Automático. Returns the authorization QR code
 * the customer scans in their bank app. 201 does NOT mean paid — access is
 * only granted on the cobranca_paga webhook.
 */
export async function enrollPixAutomatico(params: {
  planToken: string;
  name: string;
  email: string;
  document: string;
  phone: string;
  idempotencyKey: string;
}): Promise<EnrollResult> {
  const data = await syncpayRequest(
    `/subscription-plans/${encodeURIComponent(params.planToken)}/enroll`,
    {
      method: "POST",
      idempotencyKey: params.idempotencyKey,
      body: {
        name: params.name,
        email: params.email,
        document: params.document,
        phone: params.phone,
        billing_method: "pix_automatico",
      },
    },
  );
  const payment = (data.payment as Record<string, unknown>) ?? {};
  const subscriptionToken =
    (data.subscription_token as string) || (data.token as string) || "";
  if (!subscriptionToken) throw new Error("SyncPay não retornou a assinatura.");
  return {
    subscriptionToken,
    mandateId: (payment.mandate_id as string) ?? null,
    qrCode: (payment.qr_code as string) ?? null,
    status: (data.status as string) ?? "pending_first_payment",
  };
}

/** Cancels future automatic charges; bank authorization is terminated too. */
export async function cancelSyncPaySubscription(
  subscriptionToken: string,
): Promise<void> {
  try {
    await syncpayRequest(
      `/subscriptions/${encodeURIComponent(subscriptionToken)}/cancel`,
      { method: "PATCH", body: {} },
    );
  } catch (err) {
    // Already ended on SyncPay side: treat as canceled.
    if (err instanceof Error && /subscription_status_not_allowed|já.*encerrad|already/i.test(err.message)) {
      return;
    }
    throw err;
  }
}

export interface WebhookResult {
  id: string | null;
  secret: string;
}

/** Registers one subscription webhook; the signing secret is shown once. */
export async function createSubscriptionWebhook(params: {
  event: string;
  url: string;
}): Promise<WebhookResult> {
  const data = await syncpayRequest("/webhooks", {
    method: "POST",
    body: {
      title: `BlogAI Pro — ${params.event}`,
      url: params.url,
      event: params.event,
    },
  });
  const secret = (data.token as string) || (data.secret as string);
  if (!secret) throw new Error("SyncPay não retornou o segredo do webhook.");
  return { id: data.id != null ? String(data.id) : null, secret };
}
