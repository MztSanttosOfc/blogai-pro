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
      const isAdmin = (roleRows ?? []).some(
        (r) => r.role === "owner" || r.role === "admin",
      );
      if (!isAdmin) throw new Error("Plano inválido para pagamento.");
    }

    if (data.billingChoice === "automatic") {
      if (data.planId === "teste") {
        throw new Error("Renovação automática vale para os planos Pro e Premium.");
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const admin = supabaseAdmin as any;
      const { data: current } = await admin
        .from("subscriptions")
        .select("plan_id, status, billing_method, syncpay_subscription_id, pending_plan_id, pending_subscription_token, pending_qr_code")
        .eq("user_id", userId)
        .maybeSingle();
      if (
        current?.billing_method === "pix_automatico" &&
        current?.status === "active" &&
        current?.plan_id === data.planId
      ) {
        throw new Error("Você já tem renovação automática ativa neste plano.");
      }
      // Adesão pendente do mesmo plano: devolve o QR já gerado.
      if (
        current?.pending_plan_id === data.planId &&
        current?.pending_subscription_token &&
        current?.pending_qr_code
      ) {
        return {
          paymentId: current.pending_subscription_token as string,
          pixCode: current.pending_qr_code as string,
          amountCents: plan.price_cents,
          planName: plan.name as string,
          billingChoice: "automatic" as const,
        };
      }
      const { ensurePixAutomaticoSetup } = await import("./pix-automatico.server");
      const { enrollPixAutomatico } = await import("./syncpay.server");
      const planToken = await ensurePixAutomaticoSetup(admin, origin, data.planId);
      const enrollment = await enrollPixAutomatico({
        planToken,
        name,
        email,
        document: data.cpf,
        phone: data.phone,
        idempotencyKey: `blogai-${userId}-${data.planId}-${Date.now()}`,
      });
      if (!enrollment.qrCode) {
        throw new Error(
          "A SyncPay ainda está gerando o QR de autorização. Tente de novo em instantes.",
        );
      }
      // Guarda a adesão como pendente: plano atual NÃO muda até cobranca_paga.
      await admin
        .from("subscriptions")
        .update({
          pending_plan_id: data.planId,
          pending_subscription_token: enrollment.subscriptionToken,
          pending_mandate_id: enrollment.mandateId,
          pending_qr_code: enrollment.qrCode,
          pending_since: new Date().toISOString(),
          syncpay_plan_token: planToken,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId);
      await supabaseAdmin.from("financial_logs").insert({
        event: "subscription.enrollment_created",
        level: "info",
        user_id: userId,
        payload: {
          plan_id: plan.id,
          subscription_token: enrollment.subscriptionToken,
          billing_method: "pix_automatico",
        },
      });
      return {
        paymentId: enrollment.subscriptionToken,
        pixCode: enrollment.qrCode,
        amountCents: plan.price_cents,
        planName: plan.name as string,
        billingChoice: "automatic" as const,
      };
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
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getTransaction } = await import("./syncpay.server");

    // Pix Automático: paymentId é o token da assinatura; pago quando a
    // adesão pendente vira assinatura ativa (webhook cobranca_paga).
    if (!/^[0-9a-f-]{36}$/i.test(data.paymentId)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: sub } = await (supabaseAdmin as any)
        .from("subscriptions")
        .select("status, billing_method, syncpay_subscription_id, pending_subscription_token")
        .eq("user_id", userId)
        .maybeSingle();
      if (
        sub?.syncpay_subscription_id === data.paymentId &&
        sub?.billing_method === "pix_automatico" &&
        sub?.status === "active"
      ) {
        return { status: "paid" as const };
      }
      return { status: "pending" as const };
    }

    const { data: payment } = await supabaseAdmin
      .from("payments")
      .select("id, user_id, status, external_id")
      .eq("id", data.paymentId)
      .single();

    if (!payment || payment.user_id !== userId) {
      throw new Error("Pagamento não encontrado.");
    }
    if (payment.status === "paid") return { status: "paid" as const };
    if (!payment.external_id) return { status: "pending" as const };

    const tx = await getTransaction(payment.external_id);
    if (tx.status === "completed") {
      const { error } = await supabaseAdmin.rpc("activate_payment", {
        p_payment_id: payment.id,
        p_external_id: payment.external_id,
      });
      if (error) throw new Error("Falha ao ativar o plano.");
      return { status: "paid" as const };
    }
    if (tx.status === "failed" || tx.status === "refunded") {
      return { status: "failed" as const };
    }
    return { status: "pending" as const };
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
        .select("plan_id, status, started_at, current_period_end, stripe_subscription_id, billing_method, provider_status, cancel_at_period_end")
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
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: subscription } = await supabaseAdmin
      .from("subscriptions")
      .select("plan_id, status, current_period_end, stripe_subscription_id, billing_method, syncpay_subscription_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (!subscription || subscription.plan_id === "free") {
      throw new Error("Você não tem um plano pago ativo para cancelar.");
    }
    if (subscription.status === "canceled") {
      return {
        status: "canceled" as const,
        currentPeriodEnd: subscription.current_period_end,
        alreadyCanceled: true,
      };
    }

    if (subscription.stripe_subscription_id) {
      const { cancelStripeSubscriptionAtPeriodEnd } = await import("./stripe.server");
      await cancelStripeSubscriptionAtPeriodEnd(subscription.stripe_subscription_id);
    }
    // Pix Automático: cancela na SyncPay (encerra autorização no banco e
    // as próximas cobranças); acesso segue até o fim do período pago.
    if (
      subscription.billing_method === "pix_automatico" &&
      subscription.syncpay_subscription_id
    ) {
      const { cancelSyncPaySubscription } = await import("./syncpay.server");
      await cancelSyncPaySubscription(subscription.syncpay_subscription_id);
    }

    const periodEnded =
      subscription.current_period_end != null &&
      new Date(subscription.current_period_end).getTime() <= Date.now();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabaseAdmin as any)
      .from("subscriptions")
      .update(
        periodEnded
          ? {
              status: "canceled",
              plan_id: "free",
              cancel_at_period_end: true,
              provider_status: "cancelled",
              updated_at: new Date().toISOString(),
            }
          : {
              status: "canceled",
              cancel_at_period_end: true,
              provider_status: "cancelled",
              updated_at: new Date().toISOString(),
            },
      )
      .eq("user_id", userId);
    if (error) throw new Error("Não foi possível cancelar a assinatura.");

    if (periodEnded) {
      await supabaseAdmin
        .from("profiles")
        .update({ plan: "free", updated_at: new Date().toISOString() })
        .eq("id", userId);
    }

    await supabaseAdmin.from("financial_logs").insert({
      event: "subscription.canceled",
      level: "info",
      user_id: userId,
      payload: {
        plan_id: subscription.plan_id,
        current_period_end: subscription.current_period_end,
        provider: subscription.stripe_subscription_id
          ? "stripe"
          : subscription.billing_method === "pix_automatico"
            ? "syncpay_pix_automatico"
            : "syncpay_pix",
      },
    });

    return {
      status: "canceled" as const,
      currentPeriodEnd: subscription.current_period_end,
      alreadyCanceled: false,
    };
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
