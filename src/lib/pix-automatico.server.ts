/**
 * Pix Automático (SyncPay) — server only.
 *
 * Setup preguiçoso e idempotente: na primeira adesão com renovação
 * automática, cria os planos Pro/Premium (30 dias) e cadastra os webhooks
 * de assinatura (um por evento). Tokens/segredos ficam em tabelas privadas
 * (service_role). Nenhum assinante existente é migrado: a adesão só
 * acontece quando o usuário escolhe a renovação automática no checkout.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<Database> & { from: (table: string) => any };

export const SUBSCRIPTION_EVENTS = [
  "assinatura_criada",
  "assinatura_ativada",
  "assinatura_renovada",
  "assinatura_em_atraso",
  "assinatura_inadimplente",
  "assinatura_cancelada",
  "assinatura_reativada",
  "assinatura_expirada",
  "cobranca_paga",
  "cobranca_falhou",
  "cobranca_retentativa",
] as const;

const PAID_PLANS = ["pro", "premium"] as const;

/** Ensures SyncPay plans + webhooks exist. Returns plan token for planId. */
export async function ensurePixAutomaticoSetup(
  supabaseAdmin: Admin,
  origin: string,
  planId: string,
): Promise<string> {
  const { createSubscriptionPlan, createSubscriptionWebhook } = await import(
    "./syncpay.server"
  );

  // Planos Pro/Premium 30 dias
  for (const id of PAID_PLANS) {
    const { data: existing } = await supabaseAdmin
      .from("syncpay_subscription_plans")
      .select("syncpay_plan_token, amount_cents")
      .eq("plan_id", id)
      .maybeSingle();
    const { data: plan } = await supabaseAdmin
      .from("plans")
      .select("name, price_cents")
      .eq("id", id)
      .single();
    if (!plan) continue;
    if (existing && existing.amount_cents === plan.price_cents) continue;
    // Preço mudou ou plano ainda não existe: cria plano novo para adesões
    // futuras (assinaturas antigas seguem no plano em que nasceram).
    const created = await createSubscriptionPlan({
      name: `BlogAI Pro ${plan.name} — mensal`,
      amountCents: plan.price_cents,
    });
    await supabaseAdmin.from("syncpay_subscription_plans").upsert({
      plan_id: id,
      syncpay_plan_token: created.token,
      amount_cents: plan.price_cents,
      periodicity_days: 30,
      updated_at: new Date().toISOString(),
    });
  }

  // Webhooks de assinatura (um por evento, segredo próprio)
  const webhookUrl = `${origin}/api/public/webhooks/syncpay`;
  const { data: hooks } = await supabaseAdmin
    .from("syncpay_webhooks")
    .select("event, url");
  const registered = new Set(
    (hooks ?? []).filter((h: { url: string }) => h.url === webhookUrl).map((h: { event: string }) => h.event),
  );
  for (const event of SUBSCRIPTION_EVENTS) {
    if (registered.has(event)) continue;
    const created = await createSubscriptionWebhook({ event, url: webhookUrl });
    await supabaseAdmin.from("syncpay_webhooks").upsert({
      event,
      webhook_id: created.id,
      secret: created.secret,
      url: webhookUrl,
      updated_at: new Date().toISOString(),
    });
  }

  const { data: row } = await supabaseAdmin
    .from("syncpay_subscription_plans")
    .select("syncpay_plan_token")
    .eq("plan_id", planId)
    .single();
  if (!row?.syncpay_plan_token) {
    throw new Error("Plano de renovação automática indisponível no momento.");
  }
  return row.syncpay_plan_token as string;
}

/** Constant-time HMAC-SHA256 validation of X-Webhook-Signature. */
export async function verifySubscriptionSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader) return false;
  const expected = signatureHeader.replace(/^sha256=/, "").trim().toLowerCase();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

interface ChargeBlock {
  reference_id?: string;
  id?: string;
  amount?: string | number;
  paid_at?: string | null;
  cycle_number?: number;
}

/**
 * Processes one validated subscription webhook event. Idempotent:
 * cobranca_paga credita uma vez por referência de cobrança; eventos
 * repetidos/fora de ordem não retiram acesso já pago.
 */
export async function processSubscriptionEvent(
  supabaseAdmin: Admin,
  event: string,
  body: Record<string, unknown>,
): Promise<void> {
  const subscription = (body.subscription as Record<string, unknown>) ?? {};
  const token =
    (subscription.token as string) ||
    (body.subscription_token as string) ||
    null;
  if (!token) return;

  const charge = (body.charge as ChargeBlock) ?? {};
  const eventKey = [
    event,
    token,
    charge.reference_id ?? charge.id ?? "",
    charge.cycle_number ?? "",
    (body.paid_at as string) ?? charge.paid_at ?? "",
  ].join(":");

  const { error: dupError } = await supabaseAdmin
    .from("syncpay_webhook_events")
    .insert({ event_key: eventKey, event, subscription_token: token, payload: body });
  if (dupError) return; // já processado

  // Acha o usuário: assinatura ativa ou adesão pendente.
  let { data: sub } = await supabaseAdmin
    .from("subscriptions")
    .select("user_id, plan_id, status, current_period_end, pending_plan_id, pending_mandate_id, syncpay_mandate_id")
    .eq("syncpay_subscription_id", token)
    .maybeSingle();
  let pending = false;
  if (!sub) {
    const found = await supabaseAdmin
      .from("subscriptions")
      .select("user_id, plan_id, status, current_period_end, pending_plan_id, pending_mandate_id, syncpay_mandate_id")
      .eq("pending_subscription_token", token)
      .maybeSingle();
    sub = found.data;
    pending = !!sub;
  }
  if (!sub) {
    await supabaseAdmin.from("financial_logs").insert({
      event: "webhook.subscription_unknown",
      level: "warn",
      payload: { event, subscription_token: token },
    });
    return;
  }

  const userId = sub.user_id as string;
  const planId = (pending ? sub.pending_plan_id : sub.plan_id) as string;
  const now = new Date().toISOString();
  const log = (name: string, payload: Record<string, unknown> = {}) =>
    supabaseAdmin.from("financial_logs").insert({
      event: name,
      level: "info",
      user_id: userId,
      payload: { event, subscription_token: token, plan_id: planId, ...payload },
    });

  switch (event) {
    case "cobranca_paga":
    case "assinatura_renovada": {
      const amount =
        charge.amount != null ? Math.round(Number(charge.amount) * 100) : null;
      const nextChargeAt =
        (subscription.next_charge_at as string) ||
        (body.next_charge_at as string) ||
        null;
      const { error } = await supabaseAdmin.rpc(
        "activate_syncpay_subscription_charge",
        {
          p_user_id: userId,
          p_plan_id: planId,
          p_subscription_token: token,
          p_mandate_id: sub.pending_mandate_id ?? sub.syncpay_mandate_id ?? null,
          p_charge_reference:
            charge.reference_id ?? (body.transaction_id as string) ?? eventKey,
          p_amount_cents: amount,
          p_paid_at: charge.paid_at ?? (body.paid_at as string) ?? now,
          p_next_charge_at: nextChargeAt,
        },
      );
      if (error) throw new Error(`Falha ao ativar cobrança: ${error.message}`);
      break;
    }
    case "assinatura_ativada": {
      // Autorização no banco registrada; acesso só no cobranca_paga.
      await supabaseAdmin
        .from("subscriptions")
        .update({ provider_status: "authorized", updated_at: now })
        .eq("user_id", userId);
      await log("subscription.authorized");
      break;
    }
    case "assinatura_em_atraso":
    case "cobranca_falhou":
    case "cobranca_retentativa": {
      // Tolerância: mantém acesso até o fim do período/tolerância.
      await supabaseAdmin
        .from("subscriptions")
        .update({ provider_status: "past_due", updated_at: now })
        .eq("user_id", userId);
      await log("subscription.past_due");
      break;
    }
    case "assinatura_inadimplente": {
      // Tolerância acabou sem pagamento: retira o acesso pago.
      await supabaseAdmin
        .from("subscriptions")
        .update({
          plan_id: "free",
          status: "expired",
          provider_status: "delinquent",
          updated_at: now,
        })
        .eq("user_id", userId);
      await supabaseAdmin
        .from("profiles")
        .update({ plan: "free", updated_at: now })
        .eq("id", userId);
      await log("subscription.delinquent");
      break;
    }
    case "assinatura_cancelada":
    case "assinatura_expirada": {
      if (pending) {
        // Adesão nunca paga/autorizada: limpa o pendente, nada muda no plano.
        await supabaseAdmin
          .from("subscriptions")
          .update({
            pending_plan_id: null,
            pending_subscription_token: null,
            pending_mandate_id: null,
            pending_qr_code: null,
            pending_since: null,
            updated_at: now,
          })
          .eq("user_id", userId);
      } else {
        // Mantém acesso até o fim do período já pago.
        const periodEnded =
          !sub.current_period_end ||
          new Date(sub.current_period_end as string).getTime() <= Date.now();
        await supabaseAdmin
          .from("subscriptions")
          .update(
            periodEnded
              ? {
                  plan_id: "free",
                  status: "canceled",
                  provider_status: "cancelled",
                  cancel_at_period_end: true,
                  updated_at: now,
                }
              : {
                  status: "canceled",
                  provider_status: "cancelled",
                  cancel_at_period_end: true,
                  updated_at: now,
                },
          )
          .eq("user_id", userId);
        if (periodEnded) {
          await supabaseAdmin
            .from("profiles")
            .update({ plan: "free", updated_at: now })
            .eq("id", userId);
        }
      }
      await log("subscription.canceled_webhook");
      break;
    }
    case "assinatura_reativada": {
      await supabaseAdmin
        .from("subscriptions")
        .update({ provider_status: "active", updated_at: now })
        .eq("user_id", userId);
      await log("subscription.reactivated");
      break;
    }
    default:
      await log("subscription.event");
  }
}
