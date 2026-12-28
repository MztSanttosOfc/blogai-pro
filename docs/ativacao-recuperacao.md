# Recuperação de cadastro sem artigo (lembrete único)

Conta criada há **3 dias ou mais**, com e-mail e **zero artigos**, pode receber
**no máximo 1 lembrete** para criar o primeiro artigo com os créditos
gratuitos, com link para `https://app.monzart.com.br/generate` e link de
descadastro (opt-out) no rodapé.

## Estado atual: desligado / simulação (nenhum e-mail é enviado)

Não há provedor de e-mail transacional configurado no projeto: não existe
Resend/SendGrid/Mailgun/SMTP no código nem chave correspondente nas variáveis
do Worker `blogai-pro` no Cloudflare. O Cloudflare Email Routing (ex.:
`suporte@monzart.com.br` → caixa atual) só **recebe** e-mail; ele não envia.
O Supabase Auth só envia e-mails de autenticação (confirmação/recuperação de
senha), não lembretes de produto.

Por isso o que está pronto é a fila + o endpoint de cron, seguros por padrão:

| Peça | Onde |
| --- | --- |
| Regra de elegibilidade + texto do e-mail | `src/lib/activation-reminder.ts` |
| Varredura, fila idempotente e descadastro | `src/lib/activation-reminder.server.ts` |
| Endpoint de cron (protegido por segredo) | `POST /api/public/hooks/activation-reminder` |
| Descadastro (link do e-mail) | `GET/POST /api/public/activation-reminder/opt-out?token=...` |
| Tabela da fila | `supabase/migrations/20261228020000_activation_reminders.sql` |
| Teste simulado (sem banco/rede) | `node scripts/test-activation-reminder.mjs` |

Garantias contra spam/duplicidade:

- `UNIQUE(user_id, kind)` na tabela: 1 lembrete por usuário, para sempre,
  mesmo com o cron rodando várias vezes.
- Quem já tem artigo, conta com menos de 3 dias ou já está na fila (qualquer
  status, inclusive descadastrado) nunca entra de novo.
- O banco guarda só o hash SHA-256 do token de descadastro.
- A simulação (dry-run) não grava nada e só mostra e-mails mascarados.

## Flags (variáveis do Worker no Cloudflare)

Todas opcionais; sem elas, nada acontece:

- `ACTIVATION_REMINDER_CRON_SECRET` (segredo): sem ele o endpoint responde
  503 e fica inerte. O cron chama com o header `x-cron-secret: <segredo>`.
- `ACTIVATION_REMINDER_ENABLED`: só `true` libera enfileirar. Padrão: desligado.
- `ACTIVATION_REMINDER_DRY_RUN`: simulação ligada por padrão; só `false`
  (junto com `ENABLED=true`) permite enfileirar. O corpo da requisição pode
  forçar simulação (`{"dryRun": true}`), nunca forçar envio.

## Como ativar de verdade (quando houver provedor)

1. Aplicar a migration no Supabase (SQL Editor ou `supabase db push`):
   `supabase/migrations/20261228020000_activation_reminders.sql`.
2. Criar conta num provedor transacional (ex.: Resend), verificar o domínio
   `monzart.com.br` (SPF/DKIM) e guardar a chave como segredo do Worker.
   Remetente sugerido: endereço do próprio domínio — não usar o Gmail pessoal
   como remetente de envio em massa.
3. Implementar o adaptador de envio chamando `prepareActivationReminderEmail`
   (já gera o token de descadastro e o texto) para cada linha `queued`,
   marcando `status='sent'`, `sent_at` e `provider_message_id` após o aceite
   do provedor; em erro, preencher `last_error` sem reenviar em loop.
4. Definir `ACTIVATION_REMINDER_CRON_SECRET` e agendar o cron (ex.: 1x/dia)
   chamando o endpoint com o header `x-cron-secret`.
5. Rodar primeiro em simulação e conferir `eligible`/`sample`; depois
   `ACTIVATION_REMINDER_ENABLED=true` mantendo o dry-run, conferir a fila, e
   só então `ACTIVATION_REMINDER_DRY_RUN=false`.

## E-mail de suporte

O endereço exibido aos usuários continua o atual e está centralizado em
`APP_INFO.supportEmail` (`src/lib/app-info.ts`) — inclusive a FAQ da landing,
que antes tinha o endereço solto no texto. Quando `suporte@monzart.com.br`
estiver provado recebendo (Email Routing), a troca é mudar esse único valor
(mais o texto do lembrete, que já lê de `APP_INFO`).
