-- =========================================================================
-- BlogAI Pro 1.2.0 — backend seguro de conta/dinheiro/recompensas/admin.
--
-- Corrige vazamentos/escaladas encontrados na revisão de grants/RLS/RPCs:
--  1. reward_missions: SELECT da tabela expunha `quiz` (gabarito) e
--     `content` via PostgREST para qualquer autenticado.
--  2. reward_get_mission/reward_claim executáveis por authenticated:
--     gabarito direto e crédito fabricado (p_correct vindo do cliente).
--  3. profiles: GRANT UPDATE de tabela inteira (20260720135938) permitia
--     o próprio usuário mudar plan/credits/email via PostgREST.
--  4. user_feedback: dono podia forjar admin_reply; admin podia trocar
--     user_id/rating ao responder.
--  5. invite_qualify_and_reward não exigia artigo do convidado no banco.
--  6. payments.user_id NOT NULL impedia anonimizar na exclusão de conta.
--  7. Bucket avatars legível por qualquer um (policy pública de SELECT).
--
-- Deploy: aplicar esta migration e publicar o código 1.2.0 na mesma janela
-- (entre os dois, open/submit de recompensas da web antiga param — é o
-- fechamento do vazamento; config/lista de missões seguem funcionando).
-- Rollback documentado em mobile-app/docs/backend-1.2.0-conta.md.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1) Tentativas de missão (tempo real de leitura) + chave de tentativa
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reward_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id uuid NOT NULL REFERENCES public.reward_missions(id) ON DELETE CASCADE,
  opened_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reward_attempts_user_mission
  ON public.reward_attempts (user_id, mission_id, opened_at DESC);
ALTER TABLE public.reward_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reward_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.reward_attempts TO service_role;
COMMENT ON TABLE public.reward_attempts IS
  'Tentativas de leitura de missão (server-only). opened_at prova tempo real de leitura no claim.';

ALTER TABLE public.reward_completions
  ADD COLUMN IF NOT EXISTS attempt_key text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_completions_attempt_key
  ON public.reward_completions (user_id, attempt_key)
  WHERE attempt_key IS NOT NULL;

-- -------------------------------------------------------------------------
-- 2) Auditoria mínima de exclusão de conta (sem PII)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_deletion_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id_hash text NOT NULL,
  method text NOT NULL CHECK (method IN ('password', 'recent_auth')),
  tables_processed integer NOT NULL DEFAULT 0,
  anonymized text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_deletion_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_audit FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_deletion_audit TO service_role;
COMMENT ON TABLE public.account_deletion_audit IS
  'Auditoria de exclusão de conta: só hash do id + contagens, sem PII.';

-- -------------------------------------------------------------------------
-- 3) payments: anonimização possível (user_id NULL, FK SET NULL)
-- -------------------------------------------------------------------------
ALTER TABLE public.payments ALTER COLUMN user_id DROP NOT NULL;
DO $$
DECLARE v_constraint text;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.payments'::regclass
    AND contype = 'f'
    AND pg_get_constraintdef(oid) LIKE '%REFERENCES auth.users%';
  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT %I', v_constraint);
  END IF;
END $$;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- -------------------------------------------------------------------------
-- 4) Claim transacional server-only (crédito uma única vez)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reward_claim_for_user(
  p_user_id uuid,
  p_mission_id uuid,
  p_attempt_id uuid DEFAULT NULL,
  p_attempt_key text DEFAULT NULL,
  p_total int DEFAULT 0,
  p_correct int DEFAULT 0,
  p_read_seconds int DEFAULT 0,
  p_scroll_percent int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_s public.reward_settings;
  v_m public.reward_missions;
  v_attempt public.reward_attempts;
  v_existing public.reward_completions;
  v_today_credits int;
  v_today_missions int;
  v_ratio numeric;
  v_score int;
  v_award int;
  v_balance int;
  v_min_seconds int;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;

  -- Serializa claims do mesmo usuário (limites diários sem corrida).
  PERFORM pg_advisory_xact_lock(hashtext('reward_claim:' || p_user_id::text));

  SELECT * INTO v_s FROM public.reward_settings WHERE id = true;
  IF NOT COALESCE(v_s.enabled, false) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'disabled');
  END IF;

  SELECT * INTO v_m FROM public.reward_missions
  WHERE id = p_mission_id AND status = 'approved';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'mission_not_found');
  END IF;

  -- Idempotência: já concluiu (ou mesma attempt_key) devolve o resultado
  -- original sem entregar crédito de novo.
  SELECT * INTO v_existing FROM public.reward_completions
  WHERE user_id = p_user_id
    AND (mission_id = p_mission_id
         OR (p_attempt_key IS NOT NULL AND attempt_key = p_attempt_key))
  ORDER BY created_at
  LIMIT 1;
  IF FOUND THEN
    SELECT credits INTO v_balance FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'ok', true,
      'reason', 'already_completed',
      'already_completed', true,
      'credits_awarded', v_existing.credits_awarded,
      'score', v_existing.score,
      'balance', v_balance
    );
  END IF;

  -- Tentativa: precisa ter aberto a missão; tempo real de leitura conta.
  IF p_attempt_id IS NOT NULL THEN
    SELECT * INTO v_attempt FROM public.reward_attempts
    WHERE id = p_attempt_id AND user_id = p_user_id AND mission_id = p_mission_id;
  ELSE
    SELECT * INTO v_attempt FROM public.reward_attempts
    WHERE user_id = p_user_id AND mission_id = p_mission_id AND consumed_at IS NULL
    ORDER BY opened_at DESC
    LIMIT 1;
  END IF;
  IF NOT FOUND OR v_attempt.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_opened');
  END IF;
  IF v_attempt.consumed_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'attempt_consumed');
  END IF;

  v_min_seconds := FLOOR(v_m.estimated_read_seconds * 0.6);
  IF p_scroll_percent < v_s.min_scroll_percent THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'insufficient_scroll');
  END IF;
  IF p_read_seconds < v_min_seconds
     OR EXTRACT(EPOCH FROM (now() - v_attempt.opened_at)) < v_min_seconds THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_fast');
  END IF;

  IF p_total <= 0 OR p_correct < 0 OR p_correct > p_total THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_answers');
  END IF;
  v_ratio := p_correct::numeric / p_total;
  v_score := ROUND(v_ratio * 100);
  IF v_score < v_s.pass_threshold THEN
    -- Nota baixa não consome a tentativa: pode reler e tentar de novo.
    RETURN jsonb_build_object('ok', false, 'reason', 'low_score', 'score', v_score);
  END IF;

  SELECT COALESCE(sum(credits_awarded), 0), count(*)
    INTO v_today_credits, v_today_missions
  FROM public.reward_completions
  WHERE user_id = p_user_id AND created_at::date = now()::date;
  IF v_today_missions >= v_s.daily_mission_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'daily_mission_limit');
  END IF;

  v_award := GREATEST(0, ROUND(v_m.credits * v_ratio));
  IF v_today_credits + v_award > v_s.daily_credit_limit THEN
    v_award := GREATEST(0, v_s.daily_credit_limit - v_today_credits);
  END IF;

  INSERT INTO public.reward_completions (
    user_id, mission_id, credits_awarded, score, total_questions,
    correct_answers, read_seconds, scroll_percent, attempt_key
  ) VALUES (
    p_user_id, p_mission_id, v_award, v_score, p_total,
    p_correct, p_read_seconds, p_scroll_percent, p_attempt_key
  );

  UPDATE public.reward_attempts SET consumed_at = now() WHERE id = v_attempt.id;
  UPDATE public.reward_missions
  SET completion_count = completion_count + 1
  WHERE id = p_mission_id;

  IF v_award > 0 THEN
    UPDATE public.profiles
    SET credits = credits + v_award, updated_at = now()
    WHERE id = p_user_id
    RETURNING credits INTO v_balance;
    INSERT INTO public.credit_transactions (user_id, type, amount, balance_after, description)
    VALUES (p_user_id, 'grant', v_award, v_balance,
            'Recompensa: leitura concluída - ' || left(v_m.title, 80));
  ELSE
    SELECT credits INTO v_balance FROM public.profiles WHERE id = p_user_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'credits_awarded', v_award,
    'score', v_score,
    'balance', v_balance
  );
END;
$$;
REVOKE ALL ON FUNCTION public.reward_claim_for_user(uuid, uuid, uuid, text, int, int, int, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_claim_for_user(uuid, uuid, uuid, text, int, int, int, int)
  TO service_role;
COMMENT ON FUNCTION public.reward_claim_for_user(uuid, uuid, uuid, text, int, int, int, int) IS
  'Server-only (service_role). Corrige já foi feito no servidor; aqui: attempt, limites diários, conclusão única e crédito auditado.';

CREATE OR REPLACE FUNCTION public.reward_record_read(p_mission_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.reward_missions SET read_count = read_count + 1 WHERE id = p_mission_id;
$$;
REVOKE ALL ON FUNCTION public.reward_record_read(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_record_read(uuid) TO service_role;

-- Fecha o caminho direto do cliente ao gabarito/crédito fabricado.
REVOKE ALL ON FUNCTION public.reward_get_mission(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_get_mission(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.reward_claim(uuid, int, int, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_claim(uuid, int, int, int, int) TO service_role;
REVOKE ALL ON FUNCTION public.reward_save_quiz(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_save_quiz(uuid, jsonb) TO service_role;

-- reward_missions: cliente só lê colunas públicas (sem quiz/content).
REVOKE SELECT ON public.reward_missions FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, source, url, external_id, title, excerpt, category, difficulty,
  word_count, estimated_read_seconds, credits, status, published_at,
  read_count, completion_count, created_at, updated_at
) ON public.reward_missions TO authenticated;
GRANT ALL ON public.reward_missions TO service_role;

-- -------------------------------------------------------------------------
-- 5) profiles: escrita do cliente só em colunas seguras
-- -------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (id, email, full_name) ON public.profiles TO authenticated;
GRANT UPDATE (
  full_name, display_name, avatar_url, birth_date, country, timezone,
  locale, preferred_currency
) ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
-- plan/credits/email/stripe_customer_id: só service_role/RPCs guardadas.

-- payments/subscriptions: cliente lê o próprio histórico sem tokens/códigos.
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.payments FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, user_id, plan_id, amount_cents, currency, method, status,
  paid_at, created_at, updated_at
) ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;

REVOKE SELECT, INSERT, UPDATE, DELETE ON public.subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, user_id, plan_id, status, started_at, current_period_end,
  stripe_subscription_id, syncpay_subscription_id, billing_method,
  provider_status, cancel_at_period_end, created_at, updated_at
) ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
-- pending_* (QR/token de adesão), syncpay_plan_token e mandate: server-only.

-- -------------------------------------------------------------------------
-- 6) Feedback: colunas + guarda de campos admin/dono
-- -------------------------------------------------------------------------
REVOKE INSERT, UPDATE ON public.user_feedback FROM PUBLIC, anon, authenticated;
GRANT INSERT (user_id, rating, comment, suggestion, issue)
  ON public.user_feedback TO authenticated;
GRANT UPDATE (rating, comment, suggestion, issue, admin_reply, admin_reply_at, admin_reply_by)
  ON public.user_feedback TO authenticated;
GRANT SELECT, DELETE ON public.user_feedback TO authenticated;
GRANT ALL ON public.user_feedback TO service_role;

CREATE OR REPLACE FUNCTION public.guard_user_feedback_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- service_role (auth.uid() NULL) é o servidor: sem trava.
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'forbidden: feedback owner is immutable';
  END IF;
  IF (NEW.admin_reply IS DISTINCT FROM OLD.admin_reply
      OR NEW.admin_reply_at IS DISTINCT FROM OLD.admin_reply_at
      OR NEW.admin_reply_by IS DISTINCT FROM OLD.admin_reply_by)
     AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden: admin reply is admin-only';
  END IF;
  IF auth.uid() <> OLD.user_id
     AND (NEW.rating <> OLD.rating
          OR NEW.comment IS DISTINCT FROM OLD.comment
          OR NEW.suggestion IS DISTINCT FROM OLD.suggestion
          OR NEW.issue IS DISTINCT FROM OLD.issue) THEN
    RAISE EXCEPTION 'forbidden: admin cannot edit feedback content';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_user_feedback_update ON public.user_feedback;
CREATE TRIGGER trg_guard_user_feedback_update
  BEFORE UPDATE ON public.user_feedback
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_feedback_update();

-- Exclusão admin transacional + auditoria (server-only; confere admin).
CREATE OR REPLACE FUNCTION public.admin_delete_feedback(
  p_admin_id uuid,
  p_feedback_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.user_feedback;
  v_admin_email text;
  v_target_email text;
BEGIN
  IF NOT public.is_admin(p_admin_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO v_row FROM public.user_feedback WHERE id = p_feedback_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('deleted', false); END IF;
  SELECT email INTO v_admin_email FROM public.profiles WHERE id = p_admin_id;
  SELECT email INTO v_target_email FROM public.profiles WHERE id = v_row.user_id;
  DELETE FROM public.user_feedback WHERE id = p_feedback_id;
  INSERT INTO public.admin_audit_logs (
    action, admin_id, admin_email, target_user_id, target_email, old_value, details
  ) VALUES (
    'feedback.delete', p_admin_id, v_admin_email, v_row.user_id, v_target_email,
    jsonb_build_object('feedback_id', v_row.id, 'rating', v_row.rating),
    'Feedback excluído pela administração'
  );
  RETURN jsonb_build_object('deleted', true, 'id', p_feedback_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_feedback(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_feedback(uuid, uuid) TO service_role;

-- -------------------------------------------------------------------------
-- 7) Convites: recompensa só após o 1º artigo do convidado (no banco)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invite_qualify_and_reward(_invitee_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.invite_redemptions%ROWTYPE;
  v_credits INTEGER := 30;
  v_balance INTEGER;
BEGIN
  IF auth.uid() IS NULL AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF auth.role() <> 'service_role'
     AND auth.uid() <> _invitee_id
     AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT * INTO v_row FROM public.invite_redemptions
  WHERE invitee_id = _invitee_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true, 'reason', 'not_invited');
  END IF;
  IF v_row.status = 'rewarded' THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true, 'reason', 'already_rewarded');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.articles WHERE user_id = _invitee_id) THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true, 'reason', 'no_articles');
  END IF;

  UPDATE public.profiles
  SET credits = credits + v_credits, updated_at = now()
  WHERE id = v_row.inviter_id
  RETURNING credits INTO v_balance;

  INSERT INTO public.credit_transactions (user_id, type, amount, balance_after, description)
  VALUES (v_row.inviter_id, 'grant', v_credits, v_balance,
          'Recompensa por indicação qualificada');

  UPDATE public.invite_redemptions
  SET status = 'rewarded',
      credits_awarded = v_credits,
      qualified_at = COALESCE(qualified_at, now()),
      rewarded_at = now()
  WHERE id = v_row.id;

  INSERT INTO public.user_activity_logs (user_id, category, event, description, metadata)
  VALUES (v_row.inviter_id, 'invite', 'invite.rewarded',
          'Indicação recompensada (+' || v_credits || ' créditos)',
          jsonb_build_object('invitee_id', _invitee_id, 'credits', v_credits));

  RETURN jsonb_build_object('ok', true, 'credits', v_credits);
END;
$$;
REVOKE ALL ON FUNCTION public.invite_qualify_and_reward(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_qualify_and_reward(uuid) TO authenticated, service_role;

-- -------------------------------------------------------------------------
-- 8) Atividade: service_role também pode registrar (auth.uid() é NULL)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_user_activity(
  _user_id UUID,
  _category public.activity_category,
  _event TEXT,
  _description TEXT DEFAULT NULL,
  _metadata JSONB DEFAULT '{}'::jsonb
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id UUID;
BEGIN
  IF auth.role() <> 'service_role'
     AND (auth.uid() IS NULL
          OR (auth.uid() <> _user_id AND NOT public.is_admin(auth.uid()))) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.user_activity_logs (user_id, category, event, description, metadata)
  VALUES (_user_id, _category, _event, _description, COALESCE(_metadata, '{}'::jsonb))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.log_user_activity(uuid, public.activity_category, text, text, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_user_activity(uuid, public.activity_category, text, text, jsonb)
  TO authenticated, service_role;

-- -------------------------------------------------------------------------
-- 9) Avatars: leitura só do dono (URL assinada segue funcionando)
-- -------------------------------------------------------------------------
DROP POLICY IF EXISTS "Avatar images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own avatar" ON storage.objects;
CREATE POLICY "Users can read their own avatar"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- blog_checks: score sempre 0..100 (histórico próprio; sem impacto em crédito)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'blog_checks_score_range'
      AND conrelid = 'public.blog_checks'::regclass
  ) THEN
    ALTER TABLE public.blog_checks
      ADD CONSTRAINT blog_checks_score_range CHECK (score >= 0 AND score <= 100);
  END IF;
END $$;


-- -------------------------------------------------------------------------
-- 10) Histórico/auditoria: cliente não fabrica registros direto
-- -------------------------------------------------------------------------
-- blog_checks é gravado pelo servidor (service-role) após análise real;
-- user_activity_logs só via RPC guardada log_user_activity/servidor.
-- Mantém leitura do próprio histórico/atividade pelas policies existentes.
REVOKE INSERT, UPDATE ON public.blog_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.blog_checks TO authenticated;
GRANT ALL ON public.blog_checks TO service_role;
DROP POLICY IF EXISTS "Users create own blog checks" ON public.blog_checks;

REVOKE INSERT, UPDATE, DELETE ON public.user_activity_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_activity_logs TO authenticated;
GRANT ALL ON public.user_activity_logs TO service_role;
