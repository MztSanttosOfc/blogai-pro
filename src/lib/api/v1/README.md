# API Oficial BlogAI Pro — v1 (Fase 1: fundação)

Camada REST paralela ao `createServerFn`. Contratos estáveis sob `/api/v1/*`.
Ver `docs/api/ARCHITECTURE.md` para o design completo.

## Módulos

- `envelope.ts` — `jsonOk` / `jsonError` / `corsPreflight` / `toErrorResponse`.
- `errors.ts` — `ApiError` + tabela `DEFAULT_STATUS_BY_CODE`.
- `pagination.ts` — `parseListParams` / `buildPagination`.
- `_middleware.ts` — `withAuth` / `withPublic` / `createServerPublishableClient`.

## Endpoints ativos (Fase 1)

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| GET | `/api/v1/auth/me` | Bearer | Identidade do usuário autenticado |
| GET | `/api/v1/profile` | Bearer | Perfil completo do usuário |
| PATCH | `/api/v1/profile` | Bearer | Atualiza campos permitidos (`full_name`) |
| GET | `/api/v1/plans` | Público | Lista de planos ativos |
| OPTIONS | `*` | — | Pré-flight CORS |

## Contrato

Todas as respostas seguem o envelope descrito em `docs/api/ARCHITECTURE.md §6`:

```json
{ "success": true, "data": ..., "meta": { "request_id": "...", "api_version": "v1" } }
```

Erros carregam `error.code` (slug estável) + mensagem em português.
Cabeçalhos padrão: `X-Request-Id`, `X-API-Version: v1`, CORS liberado.

## Endpoints de conteúdo (app 1.2.0)

Contrato completo em `~/workspace/blogai-pro/mobile-app/docs/backend-1.2.0-conteudo.md`.
Todos `jwtOnly` (API Key do plugin recebe 403), envelope padrão e
`Idempotency-Key` recomendado nas escritas externas:

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/api/v1/blogger/connect-provider` | Conecta com provider_token do Supabase Auth Google (validado no servidor) |
| POST | `/api/v1/blogger/auth-url` | Consentimento Google direto legado, state assinado uso único |
| POST | `/api/v1/blogger/callback` | Conclui OAuth assinado (público, state é a autorização) |
| GET | `/api/v1/blogger/blogs` | Blogs da conta conectada |
| POST | `/api/v1/blogger/select` | Seleciona blog (valida posse) |
| POST | `/api/v1/blogger/disconnect` | Revoga e apaga a conexão |
| POST | `/api/v1/articles/:id/blogger` | Publica/atualiza artigo |
| POST | `/api/v1/pages/:type/blogger` | Publica/atualiza página |
| POST | `/api/v1/articles/analyze` | Análise de tema (sem créditos) |
| POST | `/api/v1/clusters/generate` | Gera e salva cluster |
| POST | `/api/v1/clusters` | Salva cluster |
| GET | `/api/v1/seo/blog-performance?period=` | SEO completo + diagnóstico |
| POST/GET | `/api/v1/blog-check` | Verificar Meu Blog (Premium) + histórico |
| GET/POST | `/api/v1/templates/:slug/download` | Pro autorizado, URL 10 min, Titãs bloqueado |

Testes sem rede/segredos: `node --test scripts/test-content-backend.mjs`.

## Endpoints de conta/dinheiro/recompensas/admin/legal (app 1.2.0)

Contrato completo em `~/workspace/blogai-pro/mobile-app/docs/backend-1.2.0-conta.md`.
Todos `jwtOnly` (API Key recebe 403), exceto legal (público). Envelope
padrão; envie `Idempotency-Key` nas escritas.

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/api/v1/rewards/missions/:id/open` | Missão + quiz sem gabarito + `attempt_id` |
| POST | `/api/v1/rewards/missions/:id/reader` | HTML sanitizado do artigo |
| POST | `/api/v1/rewards/missions/:id/submit` | Corrige no servidor, crédito 1× |
| GET | `/api/v1/payments/:id/status` | Status preciso (uuid ou token Pix Automático) |
| POST | `/api/v1/subscriptions/pix-automatico` | Adesão renovação automática (QR) |
| POST | `/api/v1/subscriptions/cancel-renewal` | Cancela renovação, mantém acesso pago |
| POST | `/api/v1/profile/avatar` | Avatar JSON `{dataUrl}` ou multipart `file` |
| DELETE | `/api/v1/account` | Exclusão definitiva (`EXCLUIR` + senha/login recente) |
| GET | `/api/v1/admin/feedback` | Feedbacks com autor (só admin) |
| DELETE | `/api/v1/admin/feedback/:id` | Exclui feedback (só admin, auditado) |
| GET | `/api/v1/legal/:slug` | Documento legal vigente (público) |

Testes sem rede/segredos: `node --test scripts/test-account-backend.mjs`.
