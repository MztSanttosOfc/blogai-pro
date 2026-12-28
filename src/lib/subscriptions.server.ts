// Fonte única para assinatura atual e expiração de plano.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SB = SupabaseClient<Database>;

export interface CurrentSubscription {
  plan_id: string;
  status: string;
  started_at: string | null;
  current_period_end: string | null;
  stripe_subscription_id?: string | null;
  billing_method?: string | null;
  provider_status?: string | null;
}

export interface ExpirableSubscription {
  plan_id: string;
  status: string;
  current_period_end: string | null;
  stripe_subscription_id?: string | null;
  billing_method?: string | null;
  provider_status?: string | null;
}

/**
 * Pix is one-off (no auto-renewal): once the paid period ends the plan
 * expires, whether it was canceled or simply not renewed. Stripe is
 * recurring and its webhook extends current_period_end on renewal, so an
 * active Stripe subscription is never downgraded here; only a canceled
 * Stripe subscription expires at period end.
 */
export function shouldExpireSubscription(
  sub: ExpirableSubscription | null,
  now: Date = new Date(),
): boolean {
  if (!sub || sub.plan_id === "free" || !sub.current_period_end) return false;
  if (new Date(sub.current_period_end).getTime() > now.getTime()) return false;
  if (sub.stripe_subscription_id && sub.status === "active") return false;
  // Pix Automático ativo: tolerância de 7 dias após o fim do período para
  // a cobrança automática confirmar; inadimplência confirmada pelo webhook
  // (provider_status=delinquent) retira o acesso sem esperar a tolerância.
  if (sub.billing_method === "pix_automatico" && sub.status === "active") {
    if (sub.provider_status === "delinquent") return true;
    const graceEnd = new Date(sub.current_period_end).getTime() + 7 * 24 * 60 * 60 * 1000;
    return now.getTime() > graceEnd;
  }
  return sub.status === "active" || sub.status === "canceled";
}

/**
 * Lazy enforcement: downgrades an expired paid plan to free, preserving
 * articles and blogs. Pro keeps its remaining credits; Premium's cosmetic
 * 999999 balance is reset to the 10 welcome credits so an expired Premium
 * does not keep unlimited usable credits on the free plan. Idempotent — the conditional
 * update only fires while the row still holds the expired paid plan, so
 * concurrent calls log at most once. Returns true when it downgraded.
 */
export async function enforceExpiredSubscription(
  supabaseAdmin: SB,
  userId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const { data: sub } = await supabaseAdmin
    .from("subscriptions")
    .select("plan_id, status, current_period_end, stripe_subscription_id, billing_method, provider_status")
    .eq("user_id", userId)
    .maybeSingle();
  if (!shouldExpireSubscription(sub, now)) return false;

  const { data: updated, error } = await supabaseAdmin
    .from("subscriptions")
    .update({ plan_id: "free", status: "expired", updated_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("plan_id", sub!.plan_id)
    .lte("current_period_end", now.toISOString())
    .select("user_id");
  if (error || !updated?.length) return false;

  await supabaseAdmin
    .from("profiles")
    .update({
      plan: "free",
      ...(sub!.plan_id === "premium" ? { credits: 10 } : {}),
      updated_at: now.toISOString(),
    })
    .eq("id", userId);
  await supabaseAdmin.from("financial_logs").insert({
    event: "subscription.expired",
    level: "info",
    user_id: userId,
    payload: {
      plan_id: sub!.plan_id,
      current_period_end: sub!.current_period_end,
      provider: sub!.stripe_subscription_id ? "stripe" : sub!.billing_method === "pix_automatico" ? "syncpay_pix_automatico" : "syncpay_pix",
    },
  });
  return true;
}

export async function getCurrentSubscriptionFor(
  supabase: SB,
  userId?: string,
): Promise<CurrentSubscription | null> {
  if (userId) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await enforceExpiredSubscription(supabaseAdmin, userId);
  }
  const { data, error } = await supabase
    .from("subscriptions")
    .select("plan_id, status, started_at, current_period_end")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a assinatura.");
  return (data as CurrentSubscription | null) ?? null;
}
