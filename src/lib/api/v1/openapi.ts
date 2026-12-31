// BlogAI Pro — API Oficial v1: gerador de OpenAPI 3.1.
// Fonte única para SDKs (PHP, TS) e para o Plugin Oficial do WordPress.

const envelope = {
  type: "object",
  required: ["success", "meta"],
  properties: {
    success: { type: "boolean" },
    data: {},
    error: {
      type: "object",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        details: {
          type: "array",
          items: {
            type: "object",
            properties: {
              field: { type: "string" },
              message: { type: "string" },
            },
          },
        },
      },
    },
    meta: {
      type: "object",
      required: ["request_id", "api_version"],
      properties: {
        request_id: { type: "string" },
        api_version: { type: "string", enum: ["v1"] },
        pagination: {
          type: "object",
          properties: {
            page: { type: "integer" },
            per_page: { type: "integer" },
            total: { type: "integer" },
            total_pages: { type: "integer" },
            has_next: { type: "boolean" },
            has_prev: { type: "boolean" },
          },
        },
      },
    },
  },
} as const;

function envelopeResponse(description: string) {
  return {
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Envelope" } } },
  };
}

const commonErrors = {
  "401": envelopeResponse("Não autenticado"),
  "403": envelopeResponse("Sem permissão"),
  "404": envelopeResponse("Recurso não encontrado"),
  "422": envelopeResponse("Erro de validação"),
  "429": envelopeResponse("Limite de requisições excedido (rate_limited)"),
  "500": envelopeResponse("Erro interno"),
};

const paginationParams = [
  { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
  {
    name: "per_page",
    in: "query",
    schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
  },
  { name: "sort", in: "query", schema: { type: "string" }, description: "Prefixe '-' para desc" },
  { name: "search", in: "query", schema: { type: "string" } },
];

export function buildOpenApiDocument(origin: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "BlogAI Pro — API Oficial",
      version: "1.5.0",
      description:
        "API REST oficial do BlogAI Pro (v1). Base para o Plugin Oficial do WordPress, Aplicativo Web, Android (Capacitor), futura versão iOS e integrações externas. Autenticação via JWT (Supabase) ou API Key (bap_live_...) com escopos de plugin (dashboard/articles/pages/scheduling/clusters/credits/profile/seo). API Key NÃO acessa checkout, gestão de chaves, logs, perfil inteligente nem administração — essas rotas exigem JWT do app. Pagamentos BRL via SyncPay (Pix) e USD via Stripe Checkout.",
      contact: { name: "BlogAI Pro", url: "https://monzart.com.br" },
    },
    servers: [{ url: `${origin}/api/v1`, description: "API v1" }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT ou API Key (bap_live_...)",
        },
      },
      schemas: { Envelope: envelope },
      parameters: {
        IdempotencyKey: {
          name: "Idempotency-Key",
          in: "header",
          schema: { type: "string", maxLength: 255 },
          description:
            "Chave de idempotência opcional para POST/PATCH/DELETE. Requisições subsequentes retornam a resposta armazenada por 24h.",
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      "/health": {
        get: {
          summary: "Health check público",
          security: [],
          responses: { "200": envelopeResponse("Serviço operacional") },
        },
      },
      "/openapi.json": {
        get: {
          summary: "Especificação OpenAPI (esta)",
          security: [],
          responses: { "200": envelopeResponse("Documento OpenAPI 3.1") },
        },
      },
      "/auth/login": {
        post: {
          summary: "Autentica com e-mail e senha e retorna tokens",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["email", "password"],
                  properties: {
                    email: { type: "string", format: "email" },
                    password: { type: "string", minLength: 6 },
                  },
                },
              },
            },
          },
          responses: {
            "200": envelopeResponse(
              "Sessão criada (access_token, refresh_token, expires_in, user)",
            ),
            "401": envelopeResponse("Credenciais inválidas"),
            "422": envelopeResponse("Erro de validação"),
          },
        },
      },
      "/auth/refresh": {
        post: {
          summary: "Renova o access_token a partir de um refresh_token",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["refresh_token"],
                  properties: { refresh_token: { type: "string" } },
                },
              },
            },
          },
          responses: {
            "200": envelopeResponse("Nova sessão emitida"),
            "401": envelopeResponse("Refresh token inválido ou expirado"),
            "422": envelopeResponse("Erro de validação"),
          },
        },
      },
      "/auth/me": {
        get: {
          summary: "Retorna identidade do usuário autenticado",
          responses: { "200": envelopeResponse("Usuário"), ...commonErrors },
        },
      },
      "/profile": {
        get: {
          summary: "Perfil completo",
          responses: { "200": envelopeResponse("Perfil"), ...commonErrors },
        },
        patch: {
          summary: "Atualiza campos permitidos do perfil",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { full_name: { type: "string", maxLength: 120 } },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Perfil atualizado"), ...commonErrors },
        },
      },
      "/plans": {
        get: {
          summary: "Lista planos ativos (público)",
          security: [],
          responses: { "200": envelopeResponse("Planos") },
        },
      },
      "/api-keys": {
        get: {
          summary: "Lista minhas API Keys",
          responses: { "200": envelopeResponse("Lista de chaves"), ...commonErrors },
        },
        post: {
          summary: "Cria uma nova API Key (token retornado uma única vez)",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    name: { type: "string", maxLength: 80 },
                    scopes: { type: "array", items: { type: "string" } },
                    rate_limit_per_minute: { type: "integer", minimum: 10, maximum: 600 },
                    expires_at: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("Chave criada"), ...commonErrors },
        },
      },
      "/api-keys/{id}": {
        delete: {
          summary: "Revoga uma API Key",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Chave revogada"), ...commonErrors },
        },
      },
      "/logs": {
        get: {
          summary: "Logs de requisições da API do usuário",
          parameters: [
            ...paginationParams,
            { name: "status", in: "query", schema: { type: "integer" } },
            { name: "auth", in: "query", schema: { type: "string", enum: ["jwt", "api_key"] } },
            { name: "method", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": envelopeResponse("Logs paginados"), ...commonErrors },
        },
      },
      "/articles": {
        get: {
          summary: "Lista artigos do usuário",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Artigos"), ...commonErrors },
        },
        post: {
          summary: "Gera artigo com IA (consome créditos do plano)",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    topic: { type: "string", description: "Tema/palavra-chave (ou keyword)" },
                    keyword: { type: "string" },
                    title: { type: "string" },
                    tone: { type: "string", example: "Profissional" },
                    language: { type: "string", example: "Português" },
                    length: { type: "integer", description: "Palavras (ou wordCount), 300-3000" },
                    wordCount: { type: "integer" },
                    includeImages: { type: "boolean" },
                  },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("Artigo gerado"), ...commonErrors },
        },
      },
      "/articles/{id}": {
        patch: {
          summary: "Edita artigo da biblioteca (escopo articles:write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    content: { type: "string" },
                    meta_description: { type: "string" },
                    keyword: { type: "string" },
                    tags: { type: "array", items: { type: "string" } },
                    status: { type: "string", enum: ["draft", "published"] },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Artigo atualizado"), ...commonErrors },
        },
        get: {
          summary: "Detalhe do artigo",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Artigo"), ...commonErrors },
        },
        delete: {
          summary: "Remove artigo",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: { "200": envelopeResponse("Removido"), ...commonErrors },
        },
      },
      "/clusters": {
        get: {
          summary: "Lista clusters",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Clusters"), ...commonErrors },
        },
      },
      "/clusters/{id}": {
        delete: {
          summary: "Remove cluster",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: { "200": envelopeResponse("Removido"), ...commonErrors },
        },
      },
      "/scheduling": {
        get: {
          summary: "Lista agendamentos",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Agendamentos"), ...commonErrors },
        },
        post: {
          summary: "Cria agendamento",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "201": envelopeResponse("Criado"), ...commonErrors },
        },
      },
      "/scheduling/{id}": {
        delete: {
          summary: "Exclui agendamento",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Excluído"), ...commonErrors },
        },
      },
      "/credits": {
        get: {
          summary: "Saldo de créditos",
          responses: { "200": envelopeResponse("Créditos"), ...commonErrors },
        },
      },
      "/credits/transactions": {
        get: {
          summary: "Histórico de transações",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Transações"), ...commonErrors },
        },
      },
      "/subscriptions/current": {
        get: {
          summary: "Assinatura atual",
          responses: { "200": envelopeResponse("Assinatura"), ...commonErrors },
        },
      },
      "/payments/checkout": {
        post: {
          summary:
            "Cria checkout (BRL → SyncPay/Pix, USD → Stripe). Somente JWT do app; API Key recebe 403.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["plan_id", "currency"],
                  properties: {
                    plan_id: { type: "string", enum: ["pro", "premium", "teste"] },
                    currency: { type: "string", enum: ["BRL", "USD"] },
                    recurring: { type: "boolean" },
                    success_url: { type: "string", format: "uri" },
                    cancel_url: { type: "string", format: "uri" },
                    cpf: { type: "string", description: "Obrigatório para BRL." },
                    phone: { type: "string", description: "Obrigatório para BRL." },
                  },
                },
              },
            },
          },
          responses: {
            "200": envelopeResponse("Checkout criado (URL Stripe ou Pix)"),
            ...commonErrors,
          },
        },
      },
      "/blogger/status": {
        get: {
          summary: "Status da integração Blogger",
          responses: { "200": envelopeResponse("Status"), ...commonErrors },
        },
      },
      "/blogger/auth-url": {
        post: {
          summary: "URL de consentimento Google (state assinado). Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { returnTo: { type: "string", enum: ["mobile", "web"] } },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("{ url, expires_at }"), ...commonErrors },
        },
      },
      "/blogger/connect-provider": {
        post: {
          summary:
            "Conecta Blogger com provider_token do Supabase Auth Google (validado no servidor). Somente JWT.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["provider_token"],
                  properties: {
                    provider_token: { type: "string" },
                    provider_refresh_token: { type: ["string", "null"] },
                  },
                },
              },
            },
          },
          responses: {
            "200": envelopeResponse("{ connected, google_email, blogs, selected_blog_id }"),
            ...commonErrors,
          },
        },
      },
      "/blogger/blogs": {
        get: {
          summary: "Blogs da conta Google conectada. Somente JWT.",
          responses: { "200": envelopeResponse("{ blogs, selected_blog_id }"), ...commonErrors },
        },
      },
      "/blogger/select": {
        post: {
          summary: "Seleciona blog destino (valida posse). Somente JWT.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["blogId"],
                  properties: { blogId: { type: "string" } },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Blog selecionado"), ...commonErrors },
        },
      },
      "/blogger/disconnect": {
        post: {
          summary: "Desconecta o Blogger (revoga token). Somente JWT.",
          responses: {
            "200": envelopeResponse("{ disconnected, was_connected }"),
            ...commonErrors,
          },
        },
      },
      "/articles/analyze": {
        post: {
          summary: "Análise automática de tema (sem créditos). Somente JWT.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["topic"],
                  properties: {
                    topic: { type: "string", minLength: 2, maxLength: 120 },
                    language: { type: "string" },
                    country: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("{ analysis }"), ...commonErrors },
        },
      },
      "/articles/{id}/blogger": {
        post: {
          summary: "Publica/atualiza artigo no Blogger. Somente JWT; use Idempotency-Key.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: {
            "200": envelopeResponse("{ url, blogger_post_id, action }"),
            ...commonErrors,
          },
        },
      },
      "/pages/{type}/blogger": {
        post: {
          summary: "Publica/atualiza página no Blogger. Somente JWT; use Idempotency-Key.",
          parameters: [
            { name: "type", in: "path", required: true, schema: { type: "string" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: {
            "200": envelopeResponse("{ url, blogger_post_id, action }"),
            ...commonErrors,
          },
        },
      },
      "/clusters/generate": {
        post: {
          summary: "Gera cluster com IA e salva (save:false = prévia). Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["topic"],
                  properties: {
                    topic: { type: "string", minLength: 3, maxLength: 160 },
                    language: { type: "string" },
                    satelliteCount: { type: "integer", minimum: 3, maximum: 10 },
                    save: { type: "boolean", default: true },
                  },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("{ cluster, saved }"), ...commonErrors },
        },
      },
      "/seo/blog-performance": {
        get: {
          summary:
            "Desempenho SEO completo do blog (países/dispositivos/aparência/diagnóstico). Somente JWT.",
          parameters: [
            {
              name: "period",
              in: "query",
              schema: { type: "integer", enum: [7, 28, 90, 180, 365] },
            },
            { name: "blog_id", in: "query", schema: { type: "string" } },
            { name: "refresh", in: "query", schema: { type: "string", enum: ["1", "true"] } },
          ],
          responses: { "200": envelopeResponse("SeoPerformance + period"), ...commonErrors },
        },
      },
      "/blog-check": {
        get: {
          summary: "Histórico de verificações do blog. Somente JWT.",
          responses: { "200": envelopeResponse("{ items }"), ...commonErrors },
        },
        post: {
          summary: "Verificar Meu Blog (Premium, SSRF guard). Somente JWT.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["url"],
                  properties: { url: { type: "string", maxLength: 300 } },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("Relatório + score"), ...commonErrors },
        },
      },
      "/templates/{slug}/download": {
        get: {
          summary: "Download Pro autorizado (URL assinada 10 min; Titãs bloqueado). Somente JWT.",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": envelopeResponse("{ download_url, expires_in_seconds }"),
            ...commonErrors,
          },
        },
        post: {
          summary: "Idem GET (download Pro autorizado). Somente JWT.",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": envelopeResponse("{ download_url, expires_in_seconds }"),
            ...commonErrors,
          },
        },
      },
      "/seo/status": {
        get: {
          summary: "Status do Google Search Console",
          responses: { "200": envelopeResponse("Status"), ...commonErrors },
        },
      },
      "/feedback": {
        get: {
          summary: "Lista feedbacks do usuário",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Feedbacks"), ...commonErrors },
        },
        post: {
          summary: "Envia um novo feedback",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["rating"],
                  properties: {
                    rating: { type: "integer", minimum: 1, maximum: 5 },
                    comment: { type: "string", maxLength: 2000 },
                    suggestion: { type: "string", maxLength: 2000 },
                    issue: { type: "string", maxLength: 2000 },
                  },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("Feedback criado"), ...commonErrors },
        },
      },
      "/smart-profile": {
        get: {
          summary: "Retorna o Perfil Inteligente Global",
          responses: { "200": envelopeResponse("Perfil Inteligente"), ...commonErrors },
        },
        put: {
          summary: "Atualiza o Perfil Inteligente Global",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    niche: { type: "string", maxLength: 160 },
                    audience: { type: "string", maxLength: 500 },
                    tone: { type: "string", maxLength: 120 },
                    keywords: { type: "array", items: { type: "string" } },
                    default_language: { type: "string", enum: ["pt-BR", "en-US"] },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Perfil atualizado"), ...commonErrors },
        },
      },
      "/dashboard": {
        get: {
          summary: "Resumo agregado da conta (escopo dashboard:read)",
          responses: { "200": envelopeResponse("Dashboard"), ...commonErrors },
        },
      },
      "/articles/{id}/duplicate": {
        post: {
          summary: "Duplica artigo como rascunho (escopo articles:write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "201": envelopeResponse("Cópia criada"), ...commonErrors },
        },
      },
      "/articles/{id}/wordpress": {
        post: {
          summary:
            "Callback do plugin: registra post/URL/status do WordPress e marca published quando status=publish (idempotente, escopo articles:write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["wordpress_post_id", "wordpress_post_url", "status"],
                  properties: {
                    wordpress_post_id: { type: "integer" },
                    wordpress_post_url: { type: "string", format: "uri" },
                    site_url: { type: "string", format: "uri" },
                    status: {
                      type: "string",
                      enum: ["publish", "draft", "pending", "private", "future", "trash"],
                    },
                    published_at: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Vínculo registrado"), ...commonErrors },
        },
      },
      "/pages": {
        get: {
          summary: "Lista páginas institucionais (escopo pages:read)",
          responses: { "200": envelopeResponse("Páginas"), ...commonErrors },
        },
        post: {
          summary: "Gera página(s) com IA: type, types ou kit (escopo pages:write)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    type: {
                      type: "string",
                      enum: ["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"],
                    },
                    types: { type: "array", items: { type: "string" } },
                    kit: { type: "boolean" },
                    blog_name: { type: "string" },
                    owner_name: { type: "string" },
                    contact_email: { type: "string" },
                    domain: { type: "string" },
                    site_url: { type: "string" },
                    niche: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "201": envelopeResponse("Página gerada"), ...commonErrors },
        },
      },
      "/pages/{type}": {
        patch: {
          summary: "Edita página (escopo pages:write)",
          parameters: [{ name: "type", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Página atualizada"), ...commonErrors },
        },
        delete: {
          summary: "Exclui página (escopo pages:write)",
          parameters: [{ name: "type", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Excluída"), ...commonErrors },
        },
      },
      "/pages/{type}/wordpress": {
        post: {
          summary: "Callback do plugin: registra página publicada no WordPress (idempotente)",
          parameters: [{ name: "type", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["wordpress_page_id", "wordpress_page_url", "status"],
                  properties: {
                    wordpress_page_id: { type: "integer" },
                    wordpress_page_url: { type: "string", format: "uri" },
                    site_url: { type: "string", format: "uri" },
                    status: {
                      type: "string",
                      enum: ["publish", "draft", "pending", "private", "future", "trash"],
                    },
                    published_at: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Vínculo registrado"), ...commonErrors },
        },
      },
      "/seo/performance": {
        get: {
          summary:
            "Search Console por site_url, sem depender do Blogger (escopo seo:read). Sem dados retorna available:false com motivo.",
          parameters: [
            {
              name: "site_url",
              in: "query",
              required: true,
              schema: { type: "string", format: "uri" },
            },
            {
              name: "days",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 365, default: 28 },
            },
          ],
          responses: {
            "200": envelopeResponse("Desempenho ou estado honesto sem dados"),
            ...commonErrors,
          },
        },
      },
      "/rewards/missions/{id}/open": {
        post: {
          summary: "Abre missão e quiz SEM gabarito (attempt_id p/ tempo real). Somente JWT.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: { "200": envelopeResponse("Missão + perguntas públicas"), ...commonErrors },
        },
      },
      "/rewards/missions/{id}/reader": {
        post: {
          summary: "HTML sanitizado do artigo da missão. Somente JWT.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": envelopeResponse("{ mission_id, title, html, url }"),
            ...commonErrors,
          },
        },
      },
      "/rewards/missions/{id}/submit": {
        post: {
          summary: "Corrige no servidor e entrega créditos uma vez (limites diários). Somente JWT.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["read_seconds", "scroll_percent", "answers"],
                  properties: {
                    attempt_id: { type: "string", format: "uuid" },
                    attempt_key: { type: "string", maxLength: 255 },
                    read_seconds: { type: "integer", minimum: 0 },
                    scroll_percent: { type: "integer", minimum: 0, maximum: 100 },
                    answers: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["id", "answer"],
                        properties: {
                          id: { type: "integer" },
                          answer: { type: "string" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("Resultado do quiz/crédito"), ...commonErrors },
        },
      },
      "/payments/{id}/status": {
        get: {
          summary: "Status preciso do pagamento (uuid ou token Pix Automático). Somente JWT.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Status + assinatura"), ...commonErrors },
        },
      },
      "/subscriptions/pix-automatico": {
        post: {
          summary: "Adesão Pix Automático (QR de autorização; ativa no webhook). Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["plan_id", "cpf", "phone"],
                  properties: {
                    plan_id: { type: "string", enum: ["pro", "premium"] },
                    cpf: { type: "string", pattern: "^\\d{11}$" },
                    phone: { type: "string", pattern: "^\\d{10,11}$" },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("QR de autorização"), ...commonErrors },
        },
      },
      "/subscriptions/cancel-renewal": {
        post: {
          summary: "Cancela renovação futura, mantém acesso pago. Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: {
            "200": envelopeResponse("{ status, access_until, provider }"),
            ...commonErrors,
          },
        },
      },
      "/profile/avatar": {
        post: {
          summary:
            "Foto de perfil: JSON {dataUrl} ou multipart file (JPEG/PNG/WebP ≤2MB). Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "200": envelopeResponse("{ avatar_url, width, height }"), ...commonErrors },
        },
      },
      "/account": {
        delete: {
          summary: "Exclui a conta (EXCLUIR + senha ou login recente). Somente JWT.",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["confirmation"],
                  properties: {
                    confirmation: { type: "string", enum: ["EXCLUIR"] },
                    password: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": envelopeResponse("{ deleted: true }"), ...commonErrors },
        },
      },
      "/admin/feedback": {
        get: {
          summary: "Feedbacks com e-mail do autor (somente admin, JWT).",
          parameters: paginationParams,
          responses: { "200": envelopeResponse("Feedbacks"), ...commonErrors },
        },
      },
      "/admin/feedback/{id}": {
        delete: {
          summary: "Exclui feedback (somente admin, auditado).",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { $ref: "#/components/parameters/IdempotencyKey" },
          ],
          responses: { "200": envelopeResponse("{ deleted: true }"), ...commonErrors },
        },
      },
      "/app-errors": { post: { summary: "Relatório sanitizado de erro do app. Somente JWT.", responses: { "201": envelopeResponse("Registrado"), ...commonErrors } } },
      "/notifications": { get: { summary: "Centro de notificações. Somente JWT.", responses: { "200": envelopeResponse("Notificações"), ...commonErrors } }, patch: { summary: "Marcar notificações como lidas.", responses: { "200": envelopeResponse("OK"), ...commonErrors } } },
      "/notifications/devices": { post: { summary: "Registrar aparelho para notificações (hash; push aguarda credencial).", responses: { "200": envelopeResponse("Registrado"), ...commonErrors } }, delete: { summary: "Remover aparelho.", responses: { "200": envelopeResponse("OK"), ...commonErrors } } },
      "/support/tickets": { get: { summary: "Meus chamados de suporte.", responses: { "200": envelopeResponse("Chamados"), ...commonErrors } }, post: { summary: "Abrir chamado com protocolo.", responses: { "201": envelopeResponse("Chamado"), ...commonErrors } } },
      "/onboarding": { get: { summary: "Progresso real de primeiros passos.", responses: { "200": envelopeResponse("Progresso"), ...commonErrors } }, patch: { summary: "Pular/concluir onboarding.", responses: { "200": envelopeResponse("Progresso"), ...commonErrors } } },
      "/admin/app-errors": { get: { summary: "Erros do app (admin).", responses: { "200": envelopeResponse("Erros"), ...commonErrors } }, patch: { summary: "Resolver/ignorar erro (admin).", responses: { "200": envelopeResponse("OK"), ...commonErrors } } },
      "/admin/support/tickets": { get: { summary: "Chamados de suporte (admin).", responses: { "200": envelopeResponse("Chamados"), ...commonErrors } }, patch: { summary: "Responder chamado (admin).", responses: { "200": envelopeResponse("Chamado"), ...commonErrors } } },
      "/legal/{slug}": {
        get: {
          summary: "Documento legal vigente (privacidade|termos|cookies|licencas). Público.",
          security: [],
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "lang", in: "query", schema: { type: "string", enum: ["pt-BR", "en-US"] } },
          ],
          responses: {
            "200": envelopeResponse("Documento legal"),
            "404": envelopeResponse("Não encontrado"),
          },
        },
      },
    },
  } as const;
}
