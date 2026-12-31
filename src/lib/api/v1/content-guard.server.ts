// Guardas compartilhadas dos endpoints de conteúdo 1.2.0: plano/papel do
// dono e rate limit por endpoint (contado em api_request_logs, além do
// limite geral do middleware). Erros sempre no envelope padrão.
import { ApiError } from "./errors";
import { BloggerFlowError } from "@/lib/blogger-connection.server";

export interface PlanAndRole {
  plan: string;
  email: string | null;
  isAdmin: boolean;
}

export async function getPlanAndRole(userId: string): Promise<PlanAndRole> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { enforceExpiredSubscription } = await import("@/lib/subscriptions.server");
  await enforceExpiredSubscription(supabaseAdmin, userId).catch(() => false);
  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabaseAdmin.from("profiles").select("plan, email").eq("id", userId).maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
  ]);
  return {
    plan: (profile?.plan as string | undefined) ?? "free",
    email: (profile?.email as string | null | undefined) ?? null,
    isAdmin: (roleRows ?? []).some((r) => r.role === "owner" || r.role === "admin"),
  };
}

/**
 * Rate limit por endpoint: conta requisições anteriores do usuário neste
 * path dentro da janela. O log é gravado pelo middleware após o handler,
 * então o limite vale para chamadas subsequentes (janela deslizante).
 */
export async function assertEndpointRateLimit(
  userId: string,
  path: string,
  limit: number,
  windowMinutes: number,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
  let query = supabaseAdmin
    .from("api_request_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  // `path` pode ser padrão LIKE (ex.: /api/v1/articles/%/blogger).
  query = path.includes("%") ? query.like("path", path) : query.eq("path", path);
  const { count, error } = await query;
  if (error) return; // falha de contagem não derruba o endpoint
  if ((count ?? 0) >= limit) {
    throw new ApiError(
      "rate_limited",
      `Limite de ${limit} chamadas em ${windowMinutes} min neste recurso. Tente novamente em instantes.`,
      429,
    );
  }
}

/** Traduz erros dos núcleos de conteúdo para ApiError com code estável. */
export function mapContentError(err: unknown, fallback: string): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof BloggerFlowError) {
    const code =
      err.code === "blogger_not_connected" || err.code === "blogger_no_blog_selected"
        ? "blogger_not_connected"
        : err.code === "blogger_publish_failed"
          ? "blogger_publish_failed"
          : err.code === "not_found"
            ? "not_found"
            : err.code === "blogger_blog_not_owned"
              ? "forbidden"
              : err.code === "blogger_reconnect_required"
                ? "blogger_unauthorized"
                : err.code === "blogger_state_invalid"
                  ? "validation_error"
                  : "upstream_error";
    return new ApiError(code, err.message, err.status);
  }
  const msg = err instanceof Error ? err.message : fallback;
  if (/exclusivo do plano Premium/i.test(msg)) return new ApiError("plan_required", msg, 403);
  if (/não conectada|Selecione um blog/i.test(msg))
    return new ApiError("blogger_not_connected", msg, 409);
  if (/Sessão do Google expirada/i.test(msg)) return new ApiError("blogger_unauthorized", msg, 401);
  if (/Limite de requisições/i.test(msg)) return new ApiError("ai_rate_limited", msg, 429);
  if (/indisponível|esgotados|conexão com o serviço de IA/i.test(msg))
    return new ApiError("ai_unavailable", msg, 503);
  if (/não retornou|não retornou uma análise|cluster válido|satélites válidos/i.test(msg))
    return new ApiError("ai_content_empty", msg, 502);
  return new ApiError("upstream_error", msg || fallback, 502);
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
  }
  return raw as Record<string, unknown>;
}
