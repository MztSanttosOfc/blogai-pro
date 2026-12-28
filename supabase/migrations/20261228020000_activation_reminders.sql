-- Fila do lembrete único de ativação (cadastro sem nenhum artigo).
--
-- Segurança/idempotência:
--   * UNIQUE(user_id, kind): no máximo 1 lembrete por usuário, para sempre,
--     mesmo se o cron rodar várias vezes ou em paralelo.
--   * RLS ligada e nenhuma policy para anon/authenticated: só o servidor
--     (service_role) lê/escreve. Usuário nunca vê a fila.
--   * opt_out_token_hash guarda só o SHA-256 do token do link de
--     descadastro, nunca o token em si.
--   * ON DELETE CASCADE: excluir a conta apaga o registro do lembrete.
--
-- Aplicação: rodar no SQL Editor do Supabase (ou `supabase db push`) antes
-- de ligar ACTIVATION_REMINDER_ENABLED. Sem esta tabela, o endpoint de
-- cron só simula (dry-run) e não enfileira nem envia nada.
CREATE TABLE IF NOT EXISTS public.activation_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'first_article'
    CHECK (kind IN ('first_article')),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sending', 'sent', 'opted_out', 'skipped')),
  eligible_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  opted_out_at timestamptz,
  opt_out_token_hash text,
  provider_message_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_activation_reminders_status
  ON public.activation_reminders (status, created_at);
CREATE INDEX IF NOT EXISTS idx_activation_reminders_opt_out_token_hash
  ON public.activation_reminders (opt_out_token_hash)
  WHERE opt_out_token_hash IS NOT NULL;

GRANT ALL ON public.activation_reminders TO service_role;
REVOKE ALL ON public.activation_reminders FROM anon, authenticated;
ALTER TABLE public.activation_reminders ENABLE ROW LEVEL SECURITY;
-- Sem policies de propósito: acesso apenas via service_role no servidor.
