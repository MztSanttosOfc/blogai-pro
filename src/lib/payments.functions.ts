import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequestUrl } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CreatePixInput = z.object({
  planId: z.enum(["pro", "premium", "teste"]),
  // Escolha explícita no checkout: renovação automática (Pix Automático,
  // autorização no banco) ou pagamento único do período. Padrão: único.
  billingChoice: z.enum(["automatic", "one_time"]).default("one_time"),
  cpf: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "CPF deve conter 11 dígitos."),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10,11}$/, "Telefone deve conter DDD + número."),
});

/** Creates a Pix charge for a paid plan and persists a pending payment. */
export const createPixPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CreatePixInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId, claims } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createCashIn } = await import("./syncpay.server");

    const { data: plan } = await supabaseAdmin
      .from("plans")
      .select("id, name, price_cents, active")
      .eq("id", data.planId)
      .single();

    if (!plan || !plan.active || plan.price_cents <= 0) {
      throw new Error("Plano inválido para pagamento.");
    }

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name, email")
      .eq("id", userId)
      .single();

    const email = (profile?.email || (claims?.email as string) || "").trim();
    const name = (profile?.full_name || email.split("@")[0] || "Cliente").trim();
    if (!email) throw new Error("E-mail do usuário não encontrado.");

    const origin = new URL(getRequestUrl()).origin;
    const webhookUrl = `${origin}/api/public/webhooks/syncpay`;

    if (data.planId === "teste") {
      const { data: roleRows } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      const isAdmin = (roleRows ?? []).some((r) => r.role === "owner" || r.role === "admin");
      if (!isAdmin) throw new Error("Plano inválido para pagamento.");
    }

    if (data.billingChoice === "automatic") {
      if (data.planId === "teste") {
        throw new Error("Renovação automática vale para os planos Pro e Premium.");
      }
      const { enrollPixAutomaticoForUser } = await import("./account-backend.server");
      try {
        const r = await enrollPixAutomaticoForUser(
          supabaseAdmin as never,
          userId,
          (claims ?? {}) as Record<string, unknown>,
          origin,
          { planId: data.planId, cpf: data.cpf, phone: data.phone },
        );
        return {
          paymentId: r.payment_id,
          pixCode: r.pix_code,
          amountCents: r.amount_cents,
          planName: r.plan_name,
          billingChoice: "automatic" as const,
        };
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : "Falha na renovação automática.");
      }
    }

    const charge = await createCashIn({
      amount: plan.price_cents / 100,
      description: `Assinatura ${plan.name} — BlogAI Pro`,
      webhookUrl,
      client: { name, cpf: data.cpf, email, phone: data.phone },
    });

    const { data: payment, error } = await supabaseAdmin
      .from("payments")
      .insert({
        user_id: userId,
        plan_id: plan.id,
        amount_cents: plan.price_cents,
        method: "pix",
        status: "pending",
        external_id: charge.identifier,
        pix_copy_paste: charge.pixCode,
        pix_qr_code: charge.pixCode,
        metadata: { provider: "syncpay" },
      })
      .select("id")
      .single();

    if (error || !payment) throw new Error("Falha ao registrar o pagamento.");

    await supabaseAdmin.from("financial_logs").insert({
      event: "payment.created",
      level: "info",
      user_id: userId,
      payload: { payment_id: payment.id, plan_id: plan.id, identifier: charge.identifier },
    });

    return {
      paymentId: payment.id as string,
      pixCode: charge.pixCode,
      amountCents: plan.price_cents,
      planName: plan.name as string,
      billingChoice: "one_time" as const,
    };
  });

const CheckInput = z.object({ paymentId: z.string().min(1) });

/**
 * Verifies a payment by independently querying SyncPay for the real transaction
 * status, then activates the plan if confirmed. Used both as a manual fallback
 * and to confirm payments without relying on a webhook secret.
 */
export const checkPaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CheckInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getPaymentStatusForUser } = await import("./account-backend.server");
    try {
      const r = await getPaymentStatusForUser(
        supabaseAdmin as never,
        context.userId,
        data.paymentId,
      );
      return {
        status: (r.status === "paid" ? "paid" : r.status === "pending" ? "pending" : "failed") as
          | "paid"
          | "pending"
          | "failed",
      };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : "Falha ao conferir o pagamento.");
    }
  });

/** Returns the user's plan, subscription, payment history and credit ledger. */
export const getFinancialOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { enforceExpiredSubscription } = await import("./subscriptions.server");
    await enforceExpiredSubscription(supabaseAdmin, userId);

    const [{ data: subscription }, { data: payments }, { data: credits }] = await Promise.all([
      supabase
        .from("subscriptions")
        .select(
          "plan_id, status, started_at, current_period_end, stripe_subscription_id, billing_method, provider_status, cancel_at_period_end",
        )
        .maybeSingle(),
      supabase
        .from("payments")
        .select("id, plan_id, amount_cents, method, status, created_at, paid_at")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("credit_transactions")
        .select("id, type, amount, balance_after, description, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    return {
      subscription: subscription ?? null,
      payments: payments ?? [],
      credits: credits ?? [],
    };
  });

/**
 * Cancels future renewal of the user's paid plan.
 * Pix (SyncPay) is a one-off charge per period with no automatic renewal, so
 * canceling records the intent (status=canceled) and keeps access until
 * current_period_end; after that the account returns to free. Stripe
 * subscriptions are set to cancel at period end. No refund is issued here.
 */
export const cancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { cancelRenewalForUser } = await import("./account-backend.server");
    try {
      const r = await cancelRenewalForUser(supabaseAdmin as never, context.userId);
      return {
        status: "canceled" as const,
        currentPeriodEnd: r.access_until,
        alreadyCanceled: r.status === "already_canceled",
      };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : "Não foi possível cancelar.");
    }
  });

/** Lazy plan-expiration check, called when the dashboard loads. */
export const enforcePlanExpiration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { enforceExpiredSubscription } = await import("./subscriptions.server");
    const expired = await enforceExpiredSubscription(supabaseAdmin, context.userId);
    return { expired };
  });
