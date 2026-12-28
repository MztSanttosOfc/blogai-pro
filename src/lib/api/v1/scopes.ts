// BlogAI Pro — API Oficial v1: escopos de API Key.
//
// Regra de segurança (P0): uma API Key NUNCA equivale ao login do usuário.
// Ela só acessa os recursos do plugin/integração declarados aqui. Checkout,
// gestão/revogação de chaves, perfil inteligente, logs e qualquer rota
// administrativa exigem JWT do app (withAuth(handler, { jwtOnly: true })).
//
// Chaves antigas foram criadas com scopes = ["*"]. "*" NÃO significa
// "tudo": é expandido apenas para PLUGIN_SCOPES, para não quebrar o plugin
// já instalado nem abrir checkout/chaves/admin para chaves legadas.

export const PLUGIN_SCOPES = [
  "dashboard:read",
  "articles:read",
  "articles:write",
  "pages:read",
  "pages:write",
  "scheduling:read",
  "scheduling:write",
  "clusters:read",
  "clusters:write",
  "credits:read",
  "profile:read",
  "seo:read",
] as const;

export type ApiScope = (typeof PLUGIN_SCOPES)[number] | "blogger:read";

/** Escopos que podem ser concedidos a uma API Key na criação. */
export const GRANTABLE_SCOPES: readonly string[] = [...PLUGIN_SCOPES, "blogger:read"];

/** Prefixos jamais concedíveis a API Key, mesmo se pedidos na criação. */
const FORBIDDEN_SCOPE_PREFIXES = ["payments", "api-keys", "admin", "subscriptions", "logs"];

export function isGrantableScope(scope: string): boolean {
  if (scope === "*") return false;
  if (FORBIDDEN_SCOPE_PREFIXES.some((p) => scope === p || scope.startsWith(`${p}:`))) return false;
  return GRANTABLE_SCOPES.includes(scope);
}

/** Expande os escopos gravados na chave para o conjunto efetivo. */
export function effectiveScopes(stored: string[] | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const scope of stored ?? []) {
    if (scope === "*") {
      for (const s of PLUGIN_SCOPES) out.add(s);
    } else if (isGrantableScope(scope)) {
      out.add(scope);
    } else if (/^[a-z-]+:\*$/.test(scope)) {
      // "articles:*" expande só para escopos concedíveis daquele recurso.
      const resource = scope.slice(0, -2);
      for (const s of GRANTABLE_SCOPES) if (s.startsWith(`${resource}:`)) out.add(s);
    }
    // Qualquer outro escopo gravado (ex.: payments:write) é ignorado.
  }
  return out;
}

export function hasScope(stored: string[] | null | undefined, required: ApiScope): boolean {
  return effectiveScopes(stored).has(required);
}
