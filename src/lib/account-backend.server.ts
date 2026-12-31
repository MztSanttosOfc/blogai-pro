// BlogAI Pro 1.2.0 — backend seguro de conta/dinheiro/recompensas/admin/legal.
// Server-only: usa service_role DEPOIS de a rota validar o JWT (jwtOnly) e
// sempre filtra pelo userId do token. Nenhum gabarito, token de provedor ou
// segredo sai daqui para o cliente.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ApiError } from "@/lib/api/v1/errors";
import {
  decideCancelRenewal,
  escapeHtml,
  evaluateDeleteGuard,
  gradeQuiz,
  mapProviderPaymentStatus,
  normalizeLegalSlug,
  publicQuizQuestions,
  validateAvatarBytes,
  validateStoredQuiz,
  type LegalSlug,
  type PaymentStatus,
  type QuizAnswerInput,
  type StoredQuizQuestion,
  type SubscriptionLike,
} from "@/lib/account-backend.shared";

export type AdminClient = Omit<SupabaseClient<Database>, "from" | "rpc"> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ) => Promise<{ data: any; error: { message: string } | null }>;
};

export async function getAdminClient(): Promise<AdminClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as AdminClient;
}

function fail(
  code: ConstructorParameters<typeof ApiError>[0],
  message: string,
  status: number,
): never {
  throw new ApiError(code, message, status);
}

// ---------------------------------------------------------------------------
// Autorização / auditoria
// ---------------------------------------------------------------------------

export async function getUserRoles(admin: AdminClient, userId: string): Promise<string[]> {
  const { data, error } = await admin.from("user_roles").select("role").eq("user_id", userId);
  if (error) fail("internal_error", "Falha ao verificar permissões.", 500);
  return (data ?? []).map((r: { role: string }) => r.role);
}

export async function assertAdminUser(admin: AdminClient, userId: string): Promise<void> {
  const roles = await getUserRoles(admin, userId);
  if (!roles.includes("admin") && !roles.includes("owner")) {
    fail("not_admin", "Acesso restrito à administração.", 403);
  }
}

async function auditFinancial(
  admin: AdminClient,
  userId: string | null,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const { error } = await admin
    .from("financial_logs")
    .insert({ event, level: "info", user_id: userId, payload });
  if (error) console.error("[account-backend] financial audit failed", event, error.message);
}

// ---------------------------------------------------------------------------
// Recompensas (quiz seguro)
// ---------------------------------------------------------------------------

interface RewardSettingsRow {
  enabled: boolean;
  min_scroll_percent: number;
  pass_threshold: number;
  daily_credit_limit: number;
  daily_mission_limit: number;
  [key: string]: unknown;
}

interface RewardMissionRow {
  id: string;
  title: string;
  content: string;
  url: string;
  word_count: number;
  estimated_read_seconds: number;
  credits: number;
  quiz: unknown;
  status: string;
  [key: string]: unknown;
}

async function loadRewardContext(
  admin: AdminClient,
  missionId: string,
): Promise<{ settings: RewardSettingsRow; mission: RewardMissionRow }> {
  const [{ data: settings, error: sErr }, { data: mission, error: mErr }] = await Promise.all([
    admin.from("reward_settings").select("*").eq("id", true).maybeSingle(),
    admin
      .from("reward_missions")
      .select("*")
      .eq("id", missionId)
      .eq("status", "approved")
      .maybeSingle(),
  ]);
  if (sErr || mErr) fail("internal_error", "Falha ao carregar a missão.", 500);
  if (!mission) fail("not_found", "Missão não encontrada ou indisponível.", 404);
  if (!settings?.enabled) fail("conflict", "A Central de Recompensas está desativada.", 409);
  return { settings, mission };
}

async function ensureQuiz(
  admin: AdminClient,
  mission: RewardMissionRow,
): Promise<StoredQuizQuestion[]> {
  const existing = validateStoredQuiz(mission.quiz);
  if (existing) return existing;
  const { getGeminiApiKey } = await import("@/lib/gemini.server");
  const apiKey = getGeminiApiKey();
  if (!apiKey) fail("ai_unavailable", "Serviço de IA indisponível no momento.", 503);
  const { generateQuiz } = await import("@/lib/rewards.server");
  const generated = await generateQuiz(
    apiKey,
    mission.title,
    mission.content ?? "",
    mission.word_count ?? 0,
  );
  const valid = validateStoredQuiz(generated);
  if (!valid) fail("ai_content_empty", "Não foi possível gerar o quiz desta missão.", 502);
  // Grava só se ainda estiver vazio (corrida entre dois opens): quem perder
  // relê o quiz vencedor, para perguntas/gabarito serem os mesmos no submit.
  const { data: updated } = await admin
    .from("reward_missions")
    .update({ quiz: valid })
    .eq("id", mission.id)
    .is("quiz", null)
    .select("quiz")
    .maybeSingle();
  if (updated) return valid;
  const { data: fresh } = await admin
    .from("reward_missions")
    .select("quiz")
    .eq("id", mission.id)
    .maybeSingle();
  return validateStoredQuiz(fresh?.quiz) ?? valid;
}

const ATTEMPT_TTL_MS = 4 * 60 * 60 * 1000;

async function ensureAttempt(
  admin: AdminClient,
  userId: string,
  missionId: string,
): Promise<{ id: string; opened_at: string }> {
  const { data: open } = await admin
    .from("reward_attempts")
    .select("id, opened_at")
    .eq("user_id", userId)
    .eq("mission_id", missionId)
    .is("consumed_at", null)
    .order("opened_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (open && Date.now() - new Date(open.opened_at).getTime() < ATTEMPT_TTL_MS) return open;
  const { data: created, error } = await admin
    .from("reward_attempts")
    .insert({ user_id: userId, mission_id: missionId })
    .select("id, opened_at")
    .single();
  if (error || !created) fail("internal_error", "Falha ao iniciar a missão.", 500);
  return created;
}

export interface OpenMissionResult {
  mission_id: string;
  attempt_id: string;
  opened_at: string;
  title: string;
  content: string;
  url: string;
  word_count: number;
  estimated_read_seconds: number;
  min_scroll_percent: number;
  pass_threshold: number;
  credits: number;
  already_completed: boolean;
  questions: ReturnType<typeof publicQuizQuestions>;
}

export async function openRewardMission(
  admin: AdminClient,
  userId: string,
  missionId: string,
): Promise<OpenMissionResult> {
  const { settings, mission } = await loadRewardContext(admin, missionId);
  const [{ data: completion }, quiz, attempt] = await Promise.all([
    admin
      .from("reward_completions")
      .select("id")
      .eq("user_id", userId)
      .eq("mission_id", missionId)
      .maybeSingle(),
    ensureQuiz(admin, mission),
    ensureAttempt(admin, userId, missionId),
  ]);
  // Estatística de leitura (atômica, service_role). Falha aqui não bloqueia.
  await admin.rpc("reward_record_read", { p_mission_id: missionId }).then(
    () => undefined,
    () => undefined,
  );
  return {
    mission_id: mission.id,
    attempt_id: attempt.id,
    opened_at: attempt.opened_at,
    title: mission.title,
    content: mission.content ?? "",
    url: mission.url ?? "",
    word_count: mission.word_count ?? 0,
    estimated_read_seconds: mission.estimated_read_seconds ?? 60,
    min_scroll_percent: settings.min_scroll_percent,
    pass_threshold: settings.pass_threshold,
    credits: mission.credits ?? 0,
    already_completed: Boolean(completion),
    questions: publicQuizQuestions(quiz),
  };
}

export async function getRewardMissionReader(
  admin: AdminClient,
  missionId: string,
): Promise<{ mission_id: string; title: string; html: string; url: string }> {
  const { mission } = await loadRewardContext(admin, missionId);
  const url = mission.url ?? "";
  const { fetchReaderHtml } = await import("@/lib/rewards.server");
  const reader = url ? await fetchReaderHtml(url) : null;
  if (reader) return { mission_id: mission.id, title: reader.title, html: reader.html, url };
  const paragraphs = (mission.content ?? "")
    .split(/\n{2,}|(?<=\.)\s{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("");
  return {
    mission_id: mission.id,
    title: mission.title,
    html: paragraphs || "<p></p>",
    url,
  };
}

export interface SubmitMissionInput {
  attemptId?: string | null;
  attemptKey?: string | null;
  readSeconds: number;
  scrollPercent: number;
  answers: QuizAnswerInput[];
}

export interface SubmitMissionResult {
  ok: boolean;
  reason?: string;
  already_completed?: boolean;
  credits_awarded: number;
  score: number;
  correct: number;
  total: number;
  balance: number | null;
}

/**
 * Corrige no servidor e entrega créditos uma única vez via RPC transacional
 * (reward_claim_for_user, service_role): limites diários, tempo real de
 * leitura (attempt), conclusão única e auditoria em credit_transactions.
 */
export async function submitRewardMission(
  admin: AdminClient,
  userId: string,
  missionId: string,
  input: SubmitMissionInput,
): Promise<SubmitMissionResult> {
  const { mission } = await loadRewardContext(admin, missionId);
  const quiz = validateStoredQuiz(mission.quiz);
  if (!quiz) {
    return {
      ok: false,
      reason: "no_quiz",
      credits_awarded: 0,
      score: 0,
      correct: 0,
      total: 0,
      balance: null,
    };
  }
  const graded = gradeQuiz(quiz, input.answers);
  const { data, error } = await admin.rpc("reward_claim_for_user", {
    p_user_id: userId,
    p_mission_id: missionId,
    p_attempt_id: input.attemptId ?? null,
    p_attempt_key: input.attemptKey ?? null,
    p_total: graded.total,
    p_correct: graded.correct,
    p_read_seconds: input.readSeconds,
    p_scroll_percent: input.scrollPercent,
  });
  if (error) {
    console.error("[account-backend] reward claim failed", error.message);
    fail("internal_error", "Falha ao registrar a recompensa. Tente novamente.", 500);
  }
  const claim = (data ?? {}) as Record<string, unknown>;
  return {
    ok: Boolean(claim.ok),
    reason: typeof claim.reason === "string" ? claim.reason : undefined,
    already_completed: Boolean(claim.already_completed),
    credits_awarded: Number(claim.credits_awarded ?? 0),
    score: Number(claim.score ?? graded.score),
    correct: graded.correct,
    total: graded.total,
    balance: claim.balance != null ? Number(claim.balance) : null,
  };
}

// ---------------------------------------------------------------------------
// Pagamentos / assinatura
// ---------------------------------------------------------------------------

const SUBSCRIPTION_COLUMNS =
  "plan_id, status, started_at, current_period_end, billing_method, provider_status, " +
  "cancel_at_period_end, stripe_subscription_id, syncpay_subscription_id, " +
  "pending_plan_id, pending_subscription_token, pending_qr_code";

async function loadSubscription(
  admin: AdminClient,
  userId: string,
): Promise<(SubscriptionLike & { pending_qr_code?: string | null }) | null> {
  const { data, error } = await admin
    .from("subscriptions")
    .select(SUBSCRIPTION_COLUMNS)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("internal_error", "Falha ao carregar a assinatura.", 500);
  return data ?? null;
}

export interface PaymentStatusResult {
  payment_id: string;
  status: PaymentStatus;
  /** Status bruto do provedor quando consultado (transparência p/ suporte). */
  provider_status: string | null;
  plan_id: string | null;
  amount_cents: number | null;
  currency: string;
  method: string;
  paid_at: string | null;
  created_at: string | null;
  /** true quando esta consulta confirmou o pagamento e ativou o plano. */
  activated_now: boolean;
  subscription: {
    plan_id: string;
    status: string;
    current_period_end: string | null;
    billing_method: string | null;
    cancel_at_period_end: boolean;
  } | null;
}

function subscriptionSummary(sub: SubscriptionLike | null) {
  if (!sub) return null;
  return {
    plan_id: sub.plan_id,
    status: sub.status,
    current_period_end: sub.current_period_end,
    billing_method: sub.billing_method ?? null,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
  };
}

/**
 * Status preciso de um pagamento do próprio usuário.
 * - Pix único (uuid): consulta a SyncPay e ativa via RPC idempotente
 *   (activate_payment) se confirmado; nunca confia só no registro local.
 * - Pix Automático (token): pago quando a adesão virou assinatura ativa
 *   (webhook cobranca_paga) ou já existe pagamento pix_automatico pago.
 * - Stripe (session id em payments.external_id): consulta a sessão.
 * Pagamento de outro usuário = 404 (não vaza existência).
 */
export async function getPaymentStatusForUser(
  admin: AdminClient,
  userId: string,
  paymentId: string,
): Promise<PaymentStatusResult> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId);

  if (!isUuid) {
    // Token de assinatura Pix Automático.
    const sub = await loadSubscription(admin, userId);
    if (!sub) fail("not_found", "Pagamento não encontrado.", 404);
    const isActiveToken =
      sub!.syncpay_subscription_id === paymentId && sub!.billing_method === "pix_automatico";
    const isPendingToken = sub!.pending_subscription_token === paymentId;
    if (!isActiveToken && !isPendingToken) fail("not_found", "Pagamento não encontrado.", 404);
    const paid = isActiveToken && sub!.status === "active";
    return {
      payment_id: paymentId,
      status: paid ? "paid" : sub!.status === "canceled" && isPendingToken ? "canceled" : "pending",
      provider_status: sub!.provider_status ?? (paid ? "active" : "pending_authorization"),
      plan_id: isPendingToken ? (sub!.pending_plan_id ?? null) : sub!.plan_id,
      amount_cents: null,
      currency: "BRL",
      method: "pix_automatico",
      paid_at: null,
      created_at: null,
      activated_now: false,
      subscription: subscriptionSummary(sub),
    };
  }

  const { data: payment, error } = await admin
    .from("payments")
    .select(
      "id, user_id, plan_id, amount_cents, currency, method, status, external_id, paid_at, created_at",
    )
    .eq("id", paymentId)
    .maybeSingle();
  if (error) fail("internal_error", "Falha ao consultar o pagamento.", 500);
  if (!payment || payment.user_id !== userId) fail("not_found", "Pagamento não encontrado.", 404);

  let status: PaymentStatus = mapProviderPaymentStatus(payment.status) ?? "pending";
  let providerStatus: string | null = payment.status;
  let activatedNow = false;

  if (status === "pending" && payment.external_id) {
    try {
      if (payment.method === "stripe") {
        const { getStripeSession, isStripeConfigured } = await import("@/lib/stripe.server");
        if (isStripeConfigured()) {
          const session = await getStripeSession(payment.external_id);
          providerStatus = session.payment_status ?? session.status ?? providerStatus;
          const mapped =
            mapProviderPaymentStatus(session.payment_status) ??
            mapProviderPaymentStatus(session.status);
          // Ativação Stripe é do webhook (assinatura/recorrência); aqui só
          // refletimos o provedor sem ativar por conta própria.
          if (mapped) status = mapped;
        }
      } else {
        const { getTransaction } = await import("@/lib/syncpay.server");
        const tx = await getTransaction(payment.external_id);
        providerStatus = tx.status;
        const mapped = mapProviderPaymentStatus(tx.status);
        if (mapped === "paid") {
          const { error: rpcError } = await admin.rpc("activate_payment", {
            p_payment_id: payment.id,
            p_external_id: payment.external_id,
          });
          if (rpcError)
            fail(
              "internal_error",
              "Pagamento confirmado, mas falhou a ativação. Tente novamente.",
              500,
            );
          status = "paid";
          activatedNow = true;
        } else if (mapped) {
          status = mapped;
          if (mapped === "failed" || mapped === "refunded" || mapped === "canceled") {
            await admin
              .from("payments")
              .update({
                status: mapped === "refunded" ? "refunded" : mapped,
                updated_at: new Date().toISOString(),
              })
              .eq("id", payment.id)
              .eq("status", "pending");
          }
        }
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      // Provedor indisponível: devolve o status local honesto, sem inventar.
      console.error("[account-backend] provider status check failed", err);
      providerStatus = "provider_unavailable";
    }
  }

  const sub = await loadSubscription(admin, userId);
  const { data: fresh } = activatedNow
    ? await admin.from("payments").select("paid_at").eq("id", payment.id).maybeSingle()
    : { data: null };
  return {
    payment_id: payment.id,
    status,
    provider_status: providerStatus,
    plan_id: payment.plan_id,
    amount_cents: payment.amount_cents,
    currency: payment.currency ?? "BRL",
    method: payment.method,
    paid_at: fresh?.paid_at ?? payment.paid_at ?? null,
    created_at: payment.created_at ?? null,
    activated_now: activatedNow,
    subscription: subscriptionSummary(sub),
  };
}

export interface PixAutomaticoResult {
  payment_id: string;
  pix_code: string;
  amount_cents: number;
  plan_id: string;
  plan_name: string;
  billing_method: "pix_automatico";
  status: "pending_authorization" | "already_active";
  reused_pending: boolean;
}

/**
 * Adesão ao Pix Automático (SyncPay suporta: planos de assinatura, enroll
 * com QR de autorização, cancelamento e webhooks — ver syncpay.server.ts).
 * Não cobra na adesão: o plano só ativa no webhook cobranca_paga.
 * Idempotente por usuário+plano: adesão pendente devolve o mesmo QR.
 */
export async function enrollPixAutomaticoForUser(
  admin: AdminClient,
  userId: string,
  claims: Record<string, unknown>,
  origin: string,
  input: { planId: "pro" | "premium"; cpf: string; phone: string },
): Promise<PixAutomaticoResult> {
  const { data: plan } = await admin
    .from("plans")
    .select("id, name, price_cents, active")
    .eq("id", input.planId)
    .maybeSingle();
  if (!plan?.active || plan.price_cents <= 0) {
    fail("validation_error", "Plano inválido para renovação automática.", 422);
  }
  const sub = await loadSubscription(admin, userId);
  if (
    sub?.billing_method === "pix_automatico" &&
    sub.status === "active" &&
    sub.plan_id === input.planId &&
    !sub.cancel_at_period_end
  ) {
    fail("conflict", "Você já tem renovação automática ativa neste plano.", 409);
  }
  if (
    sub?.pending_plan_id === input.planId &&
    sub.pending_subscription_token &&
    sub.pending_qr_code
  ) {
    return {
      payment_id: sub.pending_subscription_token,
      pix_code: sub.pending_qr_code,
      amount_cents: plan.price_cents,
      plan_id: plan.id,
      plan_name: plan.name,
      billing_method: "pix_automatico",
      status: "pending_authorization",
      reused_pending: true,
    };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, email")
    .eq("id", userId)
    .maybeSingle();
  const email = (profile?.email || (claims.email as string) || "").trim();
  const name = (profile?.full_name || email.split("@")[0] || "Cliente").trim();
  if (!email) fail("validation_error", "E-mail do usuário não encontrado.", 422);

  const { ensurePixAutomaticoSetup } = await import("@/lib/pix-automatico.server");
  const { enrollPixAutomatico } = await import("@/lib/syncpay.server");
  let planToken: string;
  let enrollment: Awaited<ReturnType<typeof enrollPixAutomatico>>;
  try {
    planToken = await ensurePixAutomaticoSetup(admin as never, origin, input.planId);
    enrollment = await enrollPixAutomatico({
      planToken,
      name,
      email,
      document: input.cpf,
      phone: input.phone,
      // Chave estável por usuário+plano+janela de 10min: retry da mesma
      // adesão não cria assinatura duplicada na SyncPay.
      idempotencyKey: `blogai-${userId}-${input.planId}-${Math.floor(Date.now() / 600_000)}`,
    });
  } catch (err) {
    console.error("[account-backend] pix automatico enroll failed", err);
    fail(
      "payment_provider_error",
      "Não foi possível iniciar a renovação automática agora. Tente novamente.",
      502,
    );
  }
  if (!enrollment!.qrCode) {
    fail(
      "payment_provider_error",
      "A SyncPay ainda está gerando o QR de autorização. Tente de novo em instantes.",
      502,
    );
  }

  const now = new Date().toISOString();
  // Garante a linha de assinatura (usuário novo pode não ter) sem mexer no
  // plano vigente: a adesão fica pendente até cobranca_paga.
  await admin
    .from("subscriptions")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  const { error: updateError } = await admin
    .from("subscriptions")
    .update({
      pending_plan_id: input.planId,
      pending_subscription_token: enrollment!.subscriptionToken,
      pending_mandate_id: enrollment!.mandateId,
      pending_qr_code: enrollment!.qrCode,
      pending_since: now,
      syncpay_plan_token: planToken!,
      updated_at: now,
    })
    .eq("user_id", userId);
  if (updateError) fail("internal_error", "Falha ao registrar a adesão.", 500);

  await auditFinancial(admin, userId, "subscription.enrollment_created", {
    plan_id: plan.id,
    subscription_token: enrollment!.subscriptionToken,
    billing_method: "pix_automatico",
    source: "api_v1",
  });

  return {
    payment_id: enrollment!.subscriptionToken,
    pix_code: enrollment!.qrCode,
    amount_cents: plan.price_cents,
    plan_id: plan.id,
    plan_name: plan.name,
    billing_method: "pix_automatico",
    status: "pending_authorization",
    reused_pending: false,
  };
}

export interface CancelRenewalResult {
  status: "canceled" | "already_canceled";
  plan_id: string;
  access_until: string | null;
  provider: string;
  downgraded_now: boolean;
}

/**
 * Cancela a renovação futura no provedor (Stripe/Pix Automático) ou registra
 * a intenção (Pix único, sem renovação). Acesso pago é mantido até o fim do
 * período; se o período já acabou, volta para free na hora. Idempotente.
 */
export async function cancelRenewalForUser(
  admin: AdminClient,
  userId: string,
): Promise<CancelRenewalResult> {
  const sub = await loadSubscription(admin, userId);
  const decision = decideCancelRenewal(sub);
  if (decision.kind === "no_paid_plan") {
    fail("conflict", "Você não tem um plano pago ativo para cancelar.", 409);
  }
  if (decision.kind === "already_canceled") {
    return {
      status: "already_canceled",
      plan_id: sub!.plan_id,
      access_until: decision.accessUntil,
      provider: sub!.billing_method ?? "unknown",
      downgraded_now: false,
    };
  }

  // Provedor primeiro: se ele recusar, nada muda localmente (retry seguro).
  try {
    if (decision.provider === "stripe" && sub!.stripe_subscription_id) {
      const { cancelStripeSubscriptionAtPeriodEnd } = await import("@/lib/stripe.server");
      await cancelStripeSubscriptionAtPeriodEnd(sub!.stripe_subscription_id);
    } else if (decision.provider === "syncpay_pix_automatico" && sub!.syncpay_subscription_id) {
      const { cancelSyncPaySubscription } = await import("@/lib/syncpay.server");
      await cancelSyncPaySubscription(sub!.syncpay_subscription_id);
    }
    // Adesão pendente (QR não autorizado) também é encerrada.
    if (sub!.pending_subscription_token) {
      const { cancelSyncPaySubscription } = await import("@/lib/syncpay.server");
      await cancelSyncPaySubscription(sub!.pending_subscription_token).catch(() => undefined);
    }
  } catch (err) {
    console.error("[account-backend] provider cancel failed", err);
    fail(
      "payment_provider_error",
      "O provedor não confirmou o cancelamento. Tente novamente.",
      502,
    );
  }

  const now = new Date().toISOString();
  const { error } = await admin
    .from("subscriptions")
    .update({
      status: "canceled",
      cancel_at_period_end: true,
      provider_status: "cancelled",
      pending_plan_id: null,
      pending_subscription_token: null,
      pending_mandate_id: null,
      pending_qr_code: null,
      pending_since: null,
      ...(decision.downgradeNow ? { plan_id: "free" } : {}),
      updated_at: now,
    })
    .eq("user_id", userId);
  if (error) fail("internal_error", "Não foi possível cancelar a assinatura.", 500);

  if (decision.downgradeNow) {
    await admin.from("profiles").update({ plan: "free", updated_at: now }).eq("id", userId);
  }

  await auditFinancial(admin, userId, "subscription.canceled", {
    plan_id: sub!.plan_id,
    current_period_end: sub!.current_period_end,
    provider: decision.provider,
    downgraded_now: decision.downgradeNow,
    source: "api_v1",
  });

  return {
    status: "canceled",
    plan_id: sub!.plan_id,
    access_until: decision.accessUntil,
    provider: decision.provider,
    downgraded_now: decision.downgradeNow,
  };
}

// ---------------------------------------------------------------------------
// Perfil / avatar
// ---------------------------------------------------------------------------

export interface AvatarResult {
  avatar_url: string;
  width: number;
  height: number;
  mime: string;
  size_bytes: number;
}

/**
 * Upload de avatar validado por conteúdo (magic bytes + dimensões + teto),
 * gravado em avatars/<userId>/... (pasta do dono) com URL assinada de 1 ano
 * (mesmo padrão da web). O arquivo anterior do dono é removido depois que o
 * novo está salvo e o perfil atualizado; falha na limpeza não quebra o fluxo.
 */
export async function uploadAvatarForUser(
  admin: AdminClient,
  userId: string,
  bytes: Uint8Array,
): Promise<AvatarResult> {
  const validation = validateAvatarBytes(bytes);
  if (!validation.ok) {
    const messages = {
      empty: "Arquivo vazio.",
      too_large: "A foto deve ter no máximo 2 MB.",
      unsupported_type: "Envie uma imagem JPEG, PNG ou WebP válida.",
      bad_dimensions: "A foto deve ter entre 16×16 e 4096×4096 pixels.",
    } as const;
    fail("validation_error", messages[validation.reason], 422);
  }
  const { image } = validation;

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) {
    console.error("[avatar] profile lookup failed", {
      code: profileError.code ?? null,
      message: profileError.message,
    });
    fail(
      "internal_error",
      "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
      500,
    );
  }
  if (!profile) fail("not_found", "Perfil não encontrado.", 404);

  const path = `${userId}/avatar-${Date.now()}.${image.ext}`;
  const { error: uploadError } = await admin.storage
    .from("avatars")
    .upload(path, bytes, { upsert: false, contentType: image.mime });
  if (uploadError) {
    console.error("[avatar] storage upload failed", {
      name: uploadError.name ?? null,
      message: uploadError.message,
      mime: image.mime,
      size_bytes: bytes.length,
    });
    fail(
      "internal_error",
      "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
      500,
    );
  }

  const { data: signed, error: signError } = await admin.storage
    .from("avatars")
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  if (signError || !signed?.signedUrl) {
    console.error("[avatar] signed url failed", {
      name: signError?.name ?? null,
      message: signError?.message ?? "missing signed url",
    });
    await admin.storage
      .from("avatars")
      .remove([path])
      .catch(() => undefined);
    fail(
      "internal_error",
      "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
      500,
    );
  }

  const { error: updateError } = await admin
    .from("profiles")
    .update({ avatar_url: signed!.signedUrl, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (updateError) {
    console.error("[avatar] profile update failed", {
      code: updateError.code ?? null,
      message: updateError.message,
    });
    await admin.storage
      .from("avatars")
      .remove([path])
      .catch(() => undefined);
    fail(
      "internal_error",
      "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
      500,
    );
  }

  // Remove avatares antigos do dono (só dentro da pasta dele).
  try {
    const { data: files } = await admin.storage.from("avatars").list(userId, { limit: 100 });
    const old = (files ?? [])
      .map((f: { name: string }) => `${userId}/${f.name}`)
      .filter((p: string) => p !== path);
    if (old.length) await admin.storage.from("avatars").remove(old);
  } catch {
    /* limpeza best-effort */
  }

  return {
    avatar_url: signed!.signedUrl,
    width: image.width,
    height: image.height,
    mime: image.mime,
    size_bytes: bytes.length,
  };
}

// ---------------------------------------------------------------------------
// Exclusão de conta
// ---------------------------------------------------------------------------

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface DeleteAccountResult {
  deleted: true;
  anonymized: string[];
  tables_processed: number;
}

/**
 * Exclusão definitiva com confirmação forte. Ordem segura:
 * 1) guarda (EXCLUIR + senha verificada ou login recente);
 * 2) dono (owner) não se autoexclui — evita travar a administração;
 * 3) cancela renovação nos provedores (sem reembolso automático);
 * 4) purge/anonimização + deleteUser (revoga sessões);
 * 5) auditoria mínima com hash do id (sem e-mail/nome).
 */
export async function deleteAccountForUser(
  admin: AdminClient,
  userId: string,
  claims: Record<string, unknown>,
  body: { confirmation?: unknown; password?: unknown },
): Promise<DeleteAccountResult> {
  const guard = evaluateDeleteGuard(body, claims);
  if (!guard.ok) {
    fail(
      guard.reason === "reauth_required" ? "unauthorized" : "validation_error",
      guard.message,
      guard.reason === "reauth_required" ? 401 : 422,
    );
  }

  const roles = await getUserRoles(admin, userId);
  if (roles.includes("owner")) {
    fail(
      "forbidden",
      "A conta proprietária não pode ser excluída por aqui. Transfira a propriedade antes.",
      403,
    );
  }

  if (guard.method === "password") {
    const email = typeof claims.email === "string" ? claims.email : "";
    if (!email) fail("unauthorized", "Não foi possível confirmar sua identidade.", 401);
    const { createServerPublishableClient } = await import("@/lib/api/v1/_middleware");
    const anon = createServerPublishableClient();
    const { data, error } = await anon.auth.signInWithPassword({
      email,
      password: body.password as string,
    });
    if (error || data.user?.id !== userId) {
      fail("unauthorized", "Senha incorreta.", 401);
    }
    // A sessão criada só para conferir a senha é encerrada na hora.
    if (data.session?.access_token) {
      await anon.auth.admin.signOut(data.session.access_token).catch(() => undefined);
    }
  }

  // Encerra cobranças futuras antes de apagar (best-effort por provedor:
  // falha de provedor não pode impedir o direito de exclusão; fica no log).
  const sub = await loadSubscription(admin, userId).catch(() => null);
  if (sub?.stripe_subscription_id) {
    const { cancelStripeSubscriptionAtPeriodEnd } = await import("@/lib/stripe.server");
    await cancelStripeSubscriptionAtPeriodEnd(sub.stripe_subscription_id).catch((err) =>
      console.error("[account-backend] stripe cancel on delete failed", err),
    );
  }
  for (const token of [sub?.syncpay_subscription_id, sub?.pending_subscription_token]) {
    if (token) {
      const { cancelSyncPaySubscription } = await import("@/lib/syncpay.server");
      await cancelSyncPaySubscription(token).catch((err) =>
        console.error("[account-backend] syncpay cancel on delete failed", err),
      );
    }
  }

  const { purgeUserData } = await import("@/lib/account.server");
  const result = await purgeUserData(admin as never, userId);

  // Auditoria mínima sem PII: hash irreversível do id + contagens.
  const { error: auditError } = await admin.from("account_deletion_audit").insert({
    user_id_hash: await sha256Hex(userId),
    method: guard.method,
    tables_processed: result.deleted.length,
    anonymized: result.anonymized,
  });
  if (auditError) console.error("[account-backend] deletion audit failed", auditError.message);

  return {
    deleted: true,
    anonymized: result.anonymized,
    tables_processed: result.deleted.length,
  };
}

// ---------------------------------------------------------------------------
// Admin: feedback
// ---------------------------------------------------------------------------

export async function listAdminFeedback(
  admin: AdminClient,
  userId: string,
  opts: { limit?: number; offset?: number; minRating?: number; maxRating?: number },
) {
  await assertAdminUser(admin, userId);
  const { adminListFeedback } = await import("@/lib/feedback.server");
  let countQuery = admin.from("user_feedback").select("id", { count: "exact", head: true });
  if (typeof opts.minRating === "number") countQuery = countQuery.gte("rating", opts.minRating);
  if (typeof opts.maxRating === "number") countQuery = countQuery.lte("rating", opts.maxRating);
  const [rows, countResult] = await Promise.all([
    adminListFeedback(admin as never, opts),
    countQuery,
  ]);
  // E-mail/nome do autor só saem daqui porque assertAdminUser passou.
  const items = rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    user_email: r.user_email ?? null,
    user_name: r.user_name ?? null,
    rating: r.rating,
    comment: r.comment,
    suggestion: r.suggestion,
    issue: r.issue,
    admin_reply: r.admin_reply,
    admin_reply_at: r.admin_reply_at,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
  return { items, total: countResult.count ?? items.length };
}

export async function deleteAdminFeedback(
  admin: AdminClient,
  userId: string,
  feedbackId: string,
): Promise<{ deleted: true; id: string }> {
  await assertAdminUser(admin, userId);
  // RPC transacional: confere admin de novo no banco, audita e apaga junto.
  const { data, error } = await admin.rpc("admin_delete_feedback", {
    p_admin_id: userId,
    p_feedback_id: feedbackId,
  });
  if (error) {
    if (/forbidden/.test(error.message)) fail("not_admin", "Acesso restrito à administração.", 403);
    fail("internal_error", "Falha ao excluir o feedback.", 500);
  }
  if (!data?.deleted) fail("not_found", "Feedback não encontrado.", 404);
  return { deleted: true, id: feedbackId };
}

// ---------------------------------------------------------------------------
// Legal (fonte única: src/lib/legal-content.ts, a mesma da web)
// ---------------------------------------------------------------------------

export interface LegalDocumentResult {
  slug: LegalSlug;
  title: string;
  subtitle: string;
  updated_at: string;
  updated_label: string;
  lang: "pt-BR" | "en-US";
  content: string;
  content_html: string;
  sections: { id: string; title: string; paragraphs: string[]; bullets: string[] }[];
  source_url: string;
}

export async function getLegalDocument(
  rawSlug: string,
  langRaw: string | null,
  origin: string,
): Promise<LegalDocumentResult> {
  const slug = normalizeLegalSlug(rawSlug);
  if (!slug) fail("not_found", "Documento legal não encontrado.", 404);
  const lang = (langRaw ?? "").toLowerCase().startsWith("en") ? "en-US" : "pt-BR";
  const { getLegalDoc, OPEN_SOURCE_LIBRARIES, LEGAL_ROUTES } = await import("@/lib/legal-content");
  const { LEGAL_LAST_UPDATED } = await import("@/lib/app-info");

  const doc =
    slug === "licencas"
      ? {
          title: lang === "en-US" ? "Open-source licenses" : "Licenças de código aberto",
          subtitle:
            lang === "en-US"
              ? "Libraries used by BlogAI Pro and their licenses."
              : "Bibliotecas usadas pelo BlogAI Pro e suas licenças.",
          sections: OPEN_SOURCE_LIBRARIES.map((lib) => ({
            id: lib.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            title: `${lib.name} — ${lib.license}`,
            paragraphs: [lib.usage[lang], lib.url],
            bullets: [] as string[],
          })),
        }
      : (() => {
          const d = getLegalDoc(lang, slug as "privacidade" | "termos" | "cookies");
          return {
            title: d.title,
            subtitle: d.subtitle,
            sections: d.sections.map((s) => ({
              id: s.id,
              title: s.title,
              paragraphs: s.paragraphs ?? [],
              bullets: s.bullets ?? [],
            })),
          };
        })();

  const content = [
    doc.title,
    doc.subtitle,
    ...doc.sections.flatMap((s) => [s.title, ...s.paragraphs, ...s.bullets.map((b) => `- ${b}`)]),
  ].join("\n\n");

  const contentHtml = [
    `<h1>${escapeHtml(doc.title)}</h1>`,
    `<p>${escapeHtml(doc.subtitle)}</p>`,
    ...doc.sections.flatMap((s) => [
      `<h2>${escapeHtml(s.title)}</h2>`,
      ...s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
      ...(s.bullets.length
        ? [`<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`]
        : []),
    ]),
  ].join("\n");

  return {
    slug: slug!,
    title: doc.title,
    subtitle: doc.subtitle,
    updated_at: LEGAL_LAST_UPDATED,
    updated_label: LEGAL_LAST_UPDATED,
    lang,
    content,
    content_html: contentHtml,
    sections: doc.sections,
    source_url: slug === "licencas" ? `${origin}/legal` : `${origin}${LEGAL_ROUTES[slug!]}`,
  };
}
