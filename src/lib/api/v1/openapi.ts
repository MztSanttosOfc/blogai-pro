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
      version: "1.3.0",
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
        get: {
          summary: "Detalhe cluster",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Cluster"), ...commonErrors },
        },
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
          summary: "Cancela agendamento",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": envelopeResponse("Cancelado"), ...commonErrors },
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
                    status: { type: "string", enum: ["publish", "draft", "pending", "private", "future", "trash"] },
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
            { name: "site_url", in: "query", required: true, schema: { type: "string", format: "uri" } },
            { name: "days", in: "query", schema: { type: "integer", minimum: 1, maximum: 365, default: 28 } },
          ],
          responses: { "200": envelopeResponse("Desempenho ou estado honesto sem dados"), ...commonErrors },
        },
      },
    },
  } as const;
}
