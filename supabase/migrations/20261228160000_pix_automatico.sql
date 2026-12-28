-- Pix Automático (SyncPay): renovação automática opt-in.
-- Assinantes existentes NÃO são migrados: billing_method nasce
-- 'one_time_pix' para todos e só muda quando o usuário escolhe
-- explicitamente a renovação automática no checkout e autoriza no banco.

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS billing_method text NOT NULL DEFAULT 'one_time_pix',
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS syncpay_plan_token text,
  ADD COLUMN IF NOT EXISTS syncpay_mandate_id text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_plan_id text,
  ADD COLUMN IF NOT EXISTS pending_subscription_token text,
  ADD COLUMN IF NOT EXISTS pending_mandate_id text,
  ADD COLUMN IF NOT EXISTS pending_qr_code text,
  ADD COLUMN IF NOT EXISTS pending_since timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_syncpay_token
  ON public.subscriptions(syncpay_subscription_id)
  WHERE syncpay_subscription_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_pending_token
  ON public.subscriptions(pending_subscription_token)
  WHERE pending_subscription_token IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_external_id_unique
  ON public.payments(external_id)
  WHERE external_id IS NOT NULL;

-- Planos de assinatura criados na SyncPay (Pro/Premium, 30 dias).
-- Tabela privada: só service_role (sem policies para anon/authenticated).
CREATE TABLE IF NOT EXISTS public.syncpay_subscription_plans (
  plan_id text PRIMARY KEY,
  syncpay_plan_token text NOT NULL,
  amount_cents integer NOT NULL,
  periodicity_days integer NOT NULL DEFAULT 30,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.syncpay_subscription_plans ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.syncpay_subscription_plans TO service_role;

-- Webhooks de assinatura cadastrados na SyncPay (um por evento).
-- O segredo de assinatura de cada webhook fica só aqui (service_role).
CREATE TABLE IF NOT EXISTS public.syncpay_webhooks (
  event text PRIMARY KEY,
  webhook_id text,
  secret text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.syncpay_webhooks ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.syncpay_webhooks TO service_role;

-- Idempotência dos eventos de assinatura (entregas podem repetir).
CREATE TABLE IF NOT EXISTS public.syncpay_webhook_events (
  event_key text PRIMARY KEY,
  event text NOT NULL,
  subscription_token text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.syncpay_webhook_events ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.syncpay_webhook_events TO service_role;

-- Ativa/renova a partir de uma cobrança paga do Pix Automático.
-- Idempotente pela referência da cobrança: repetir não credita de novo.
CREATE OR REPLACE FUNCTION public.activate_syncpay_subscription_charge(
  p_user_id uuid,
  p_plan_id text,
  p_subscription_token text,
  p_mandate_id text DEFAULT NULL,
  p_charge_reference text DEFAULT NULL,
  p_amount_cents integer DEFAULT NULL,
  p_paid_at timestamptz DEFAULT now(),
  p_next_charge_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.plans%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_credits integer;
  v_period_end timestamptz;
  v_payment_id uuid;
BEGIN
  SELECT * INTO v_plan FROM public.plans WHERE id = p_plan_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'plan_not_found');
  END IF;

  IF p_charge_reference IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payments WHERE external_id = p_charge_reference AND status = 'paid'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'reason', 'already_paid', 'plan_id', p_plan_id);
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE user_id = p_user_id FOR UPDATE;

  -- Período: próxima cobrança informada pela SyncPay, senão 30 dias a
  -- partir do fim do período vigente (renovação) ou do pagamento (adesão).
  IF p_next_charge_at IS NOT NULL AND p_next_charge_at > COALESCE(p_paid_at, now()) THEN
    v_period_end := p_next_charge_at;
  ELSIF v_sub.current_period_end IS NOT NULL
        AND v_sub.current_period_end > COALESCE(p_paid_at, now())
        AND v_sub.syncpay_subscription_id = p_subscription_token THEN
    v_period_end := v_sub.current_period_end + interval '30 days';
  ELSE
    v_period_end := COALESCE(p_paid_at, now()) + interval '30 days';
  END IF;

  INSERT INTO public.payments (
    user_id, plan_id, amount_cents, method, status, external_id, paid_at, metadata
  ) VALUES (
    p_user_id, p_plan_id, COALESCE(p_amount_cents, v_plan.price_cents),
    'pix_automatico', 'paid', p_charge_reference, COALESCE(p_paid_at, now()),
    jsonb_build_object('provider', 'syncpay', 'billing_method', 'pix_automatico',
                       'subscription_token', p_subscription_token)
  )
  ON CONFLICT (external_id) WHERE external_id IS NOT NULL DO NOTHING
  RETURNING id INTO v_payment_id;

  IF v_payment_id IS NULL AND p_charge_reference IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'reason', 'already_paid', 'plan_id', p_plan_id);
  END IF;

  INSERT INTO public.subscriptions (
    user_id, plan_id, status, started_at, current_period_end,
    billing_method, provider_status, syncpay_subscription_id,
    syncpay_mandate_id, cancel_at_period_end,
    pending_plan_id, pending_subscription_token, pending_mandate_id,
    pending_qr_code, pending_since
  ) VALUES (
    p_user_id, p_plan_id, 'active', now(), v_period_end,
    'pix_automatico', 'active', p_subscription_token,
    p_mandate_id, false, NULL, NULL, NULL, NULL, NULL
  )
  ON CONFLICT (user_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    status = 'active',
    current_period_end = EXCLUDED.current_period_end,
    billing_method = 'pix_automatico',
    provider_status = 'active',
    syncpay_subscription_id = EXCLUDED.syncpay_subscription_id,
    syncpay_mandate_id = COALESCE(EXCLUDED.syncpay_mandate_id, public.subscriptions.syncpay_mandate_id),
    cancel_at_period_end = false,
    pending_plan_id = NULL,
    pending_subscription_token = NULL,
    pending_mandate_id = NULL,
    pending_qr_code = NULL,
    pending_since = NULL,
    updated_at = now();

  IF v_plan.is_unlimited THEN
    v_credits := 999999;
  ELSE
    v_credits := v_plan.monthly_credits;
  END IF;

  UPDATE public.profiles
    SET plan = p_plan_id::user_plan, credits = v_credits, updated_at = now()
    WHERE id = p_user_id;

  INSERT INTO public.credit_transactions (user_id, type, amount, balance_after, description)
  VALUES (
    p_user_id, 'renewal', v_credits, v_credits,
    CASE WHEN v_plan.is_unlimited
      THEN 'Plano ' || v_plan.name || ' (créditos ilimitados) — Pix Automático'
      ELSE 'Créditos do plano ' || v_plan.name || ' — Pix Automático'
    END
  );

  INSERT INTO public.financial_logs (event, level, payload, user_id)
  VALUES (
    'subscription.charge_paid', 'info',
    jsonb_build_object('plan_id', p_plan_id, 'subscription_token', p_subscription_token,
                       'charge_reference', p_charge_reference, 'period_end', v_period_end),
    p_user_id
  );

  RETURN jsonb_build_object('ok', true, 'plan_id', p_plan_id, 'period_end', v_period_end);
END;
$$;

REVOKE ALL ON FUNCTION public.activate_syncpay_subscription_charge(uuid, text, text, text, text, integer, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_syncpay_subscription_charge(uuid, text, text, text, text, integer, timestamptz, timestamptz)
  TO service_role;
