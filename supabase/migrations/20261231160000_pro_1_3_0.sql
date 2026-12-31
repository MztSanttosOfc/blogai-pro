-- BlogAI Pro 1.3.0: confiança, notificações, suporte e onboarding.
CREATE TABLE IF NOT EXISTS public.app_error_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 fingerprint text NOT NULL, code text, screen text, message text NOT NULL, stack text,
 app_version text, platform text, locale text, context jsonb NOT NULL DEFAULT '{}'::jsonb,
 occurrence_count integer NOT NULL DEFAULT 1, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','ignored')),
 resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, resolved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_app_errors_user_fingerprint ON public.app_error_reports(user_id,fingerprint,last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_errors_status_seen ON public.app_error_reports(status,last_seen_at DESC);
CREATE TABLE IF NOT EXISTS public.user_notifications(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 type text NOT NULL, title text NOT NULL, body text NOT NULL, deep_link text, dedupe_key text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON public.user_notifications(user_id,dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.user_notifications(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.notification_devices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 token_hash text NOT NULL, platform text NOT NULL DEFAULT 'android', enabled boolean NOT NULL DEFAULT true,
 last_seen_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,token_hash));
CREATE TABLE IF NOT EXISTS public.support_tickets(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 subject text NOT NULL, message text NOT NULL, category text NOT NULL DEFAULT 'geral',
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','answered','closed')),
 admin_reply text, replied_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_support_user_created ON public.support_tickets(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.user_onboarding(
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 dismissed_at timestamptz, completed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.app_error_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_onboarding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_error_reports,public.user_notifications,public.notification_devices,public.support_tickets,public.user_onboarding FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.app_error_reports,public.user_notifications,public.notification_devices,public.support_tickets,public.user_onboarding TO service_role;
COMMENT ON TABLE public.app_error_reports IS 'Diagnóstico sanitizado do app; sem token/senha/conteúdo de artigo. Server-only.';
COMMENT ON TABLE public.notification_devices IS 'Somente hash do token; push remoto aguarda credencial FCM/Expo.';
-- Rollback: DROP TABLE user_onboarding,support_tickets,notification_devices,user_notifications,app_error_reports;
