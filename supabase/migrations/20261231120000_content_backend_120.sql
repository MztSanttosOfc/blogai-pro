-- Backend de conteúdo 1.2.0 (app): estado OAuth do Blogger de uso único
-- + índices para rate limit por endpoint, histórico e pedido pago.
-- Não afrouxa RLS: a nova tabela é service-role only (tokens/state nunca
-- são acessíveis por anon/authenticated).
--
-- ROLLBACK (manual, se necessário):
--   DROP TABLE IF EXISTS public.blogger_oauth_states;
--   DROP INDEX IF EXISTS public.idx_api_request_logs_user_path_created;
--   DROP INDEX IF EXISTS public.idx_blog_checks_user_created;
--   DROP INDEX IF EXISTS public.idx_template_orders_product_email_status;
-- O rollback da tabela desliga o fluxo OAuth assinado do app (auth-url
-- passa a falhar com erro claro); o fluxo web legado não depende dela.

CREATE TABLE IF NOT EXISTS public.blogger_oauth_states (
  nonce text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  return_to text NOT NULL DEFAULT 'mobile' CHECK (return_to IN ('mobile', 'web')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.blogger_oauth_states TO service_role;
REVOKE ALL ON public.blogger_oauth_states FROM anon;
REVOKE ALL ON public.blogger_oauth_states FROM authenticated;
ALTER TABLE public.blogger_oauth_states ENABLE ROW LEVEL SECURITY;
-- Sem policies para anon/authenticated: só o servidor (service-role)
-- emite e consome estados OAuth.

CREATE INDEX IF NOT EXISTS idx_blogger_oauth_states_user
  ON public.blogger_oauth_states (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blogger_oauth_states_expires
  ON public.blogger_oauth_states (expires_at);

-- Rate limit por endpoint conta em api_request_logs (user_id, path, janela).
CREATE INDEX IF NOT EXISTS idx_api_request_logs_user_path_created
  ON public.api_request_logs (user_id, path, created_at DESC);

-- Histórico "Verificar Meu Blog" do usuário.
CREATE INDEX IF NOT EXISTS idx_blog_checks_user_created
  ON public.blog_checks (user_id, created_at DESC);

-- Download Pro autorizado por pedido pago (produto + e-mail do comprador).
CREATE INDEX IF NOT EXISTS idx_template_orders_product_email_status
  ON public.template_orders (product_id, lower(buyer_email), status);

COMMENT ON TABLE public.blogger_oauth_states IS
  'Nonces de uso único do OAuth Blogger (app 1.2.0). Service-role only.';
