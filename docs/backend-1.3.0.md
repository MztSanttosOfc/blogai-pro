# Backend BlogAI Pro 1.3.0

## Renovação durável do Blogger
O código já renova com `GOOGLE_CLIENT_SECRET` quando ele existe no Worker. Passo único seguro, sem chat: Cloudflare > Workers & Pages > blogai-pro > Settings > Variables and Secrets > Add > Secret, nome `GOOGLE_CLIENT_SECRET`, colar o segredo do cliente Google “BlogAI Pro Login” (o mesmo do Supabase), salvar e fazer novo deploy se a Cloudflare pedir. Não excluir segredos antigos. Sem isso, o app pede reconexão após expiração.

## Novos endpoints
- `POST /api/v1/app-errors`; admin `GET/PATCH /api/v1/admin/app-errors`
- `GET/PATCH /api/v1/notifications`; `POST/DELETE /api/v1/notifications/devices`
- `GET/POST /api/v1/support/tickets`; admin `GET/PATCH /api/v1/admin/support/tickets`
- `GET/PATCH /api/v1/onboarding`

Push remoto não é enviado sem credencial FCM/Expo; o centro interno e notificações locais funcionam. Tokens de aparelho são guardados só como hash nesta etapa, portanto a entrega remota futura exigirá registrar token real em cofre/serviço de push.

## Migration e rollback
Aplicar `20261231160000_pro_1_3_0.sql` antes ou junto do deploy. Rollback de código pela versão anterior do Worker; tabelas podem ficar. Remoção destrutiva só com backup e ordem explícita.
