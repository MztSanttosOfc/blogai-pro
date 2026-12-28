// GET /api/v1/articles — lista artigos do usuário autenticado.
// POST /api/v1/articles — gera artigo com IA (plugin WordPress / API Key).
import { createFileRoute } from "@tanstack/react-router";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { parseListParams, buildPagination } from "@/lib/api/v1/pagination";
import { listArticlesFor } from "@/lib/articles.server";
import { GenerateInput, generateArticleForUser } from "@/lib/articles-generate.server";

function mapGenerateError(err: unknown): ApiError {
  const msg = err instanceof Error ? err.message : "Falha ao gerar o artigo.";
  if (/créditos suficientes|precisa de 3 créditos/i.test(msg))
    return new ApiError("insufficient_credits", msg, 402);
  if (/Imagens com IA|Limite mensal de artigos com imagens/i.test(msg))
    return new ApiError("plan_required", msg, 403);
  if (/Limite de requisições/i.test(msg)) return new ApiError("ai_rate_limited", msg, 429);
  if (/indisponível|esgotados|conexão com o serviço de IA/i.test(msg))
    return new ApiError("ai_unavailable", msg, 503);
  if (/não retornou|muito longo e foi cortado/i.test(msg))
    return new ApiError("ai_content_empty", msg, 502);
  if (/Perfil não encontrado/i.test(msg)) return new ApiError("not_found", msg, 404);
  return new ApiError("ai_unavailable", msg, 502);
}

export const Route = createFileRoute("/api/v1/articles/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(async ({ ctx, url, requestId }) => {
        const params = parseListParams(url);
        try {
          const { items, total } = await listArticlesFor(ctx.supabase, ctx.userId, {
            status: url.searchParams.get("status") ?? undefined,
            limit: params.per_page,
            offset: (params.page - 1) * params.per_page,
            search: params.search,
          });
          return jsonOk(items, {
            requestId,
            pagination: buildPagination(params, total),
          });
        } catch (err) {
          throw new ApiError("internal_error", (err as Error).message, 500);
        }
      }, { scope: "articles:read" }),
      POST: withAuth(async ({ ctx, request, requestId }) => {
        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
        }
        // Aceita formato do plugin (topic/length) e do app (keyword/wordCount).
        const normalized = {
          ...body,
          keyword: body.keyword ?? body.topic,
          wordCount: body.wordCount ?? body.length ?? body.word_count,
          language:
            typeof body.language === "string" && body.language.length <= 5
              ? body.language.toLowerCase().startsWith("pt")
                ? "Português"
                : body.language
              : body.language,
        };
        const parsed = GenerateInput.safeParse(normalized);
        if (!parsed.success) {
          throw new ApiError(
            "validation_error",
            "Informe o tema do artigo (topic ou keyword, 2 a 120 caracteres).",
            422,
            parsed.error.issues.map((i) => ({
              field: i.path.join(".") || undefined,
              message: i.message,
            })),
          );
        }
        try {
          const { article } = await generateArticleForUser(ctx.supabase, ctx.userId, parsed.data);
          return jsonOk({ article }, { requestId, status: 201 });
        } catch (err) {
          throw mapGenerateError(err);
        }
      }, { scope: "articles:write" }),
    },
  },
});
