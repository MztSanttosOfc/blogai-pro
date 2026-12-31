// Validação pura do token do Google obtido via Supabase Auth.
// O Supabase já guarda o client secret do cliente “BlogAI Pro Login”;
// o app só entrega provider_token/provider_refresh_token ao backend,
// que valida audiência, escopos e validade antes de guardar no servidor.

export const BLOGGER_REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/blogger",
  "https://www.googleapis.com/auth/webmasters.readonly",
] as const;

export interface GoogleTokenInfo {
  azp?: string;
  aud?: string;
  scope?: string;
  expires_in?: string | number;
  email?: string;
  email_verified?: string | boolean;
  access_type?: string;
}

export interface ValidatedProviderToken {
  scopes: string[];
  expiresInSeconds: number;
  email: string | null;
  clientId: string | null;
}

export function parseScopes(scope: string | undefined): string[] {
  return scope ? scope.split(/\s+/).filter(Boolean) : [];
}

export function validateProviderTokenInfo(
  info: GoogleTokenInfo,
  expectedClientId: string | null | undefined,
): ValidatedProviderToken {
  const scopes = parseScopes(info.scope);
  const missing = BLOGGER_REQUIRED_SCOPES.filter((scope) => !scopes.includes(scope));
  if (missing.length > 0) {
    throw new Error(
      "O Google não liberou todas as permissões do Blogger e do Search Console. Reconecte e aceite as permissões.",
    );
  }

  const clientId = info.azp || info.aud || null;
  if (expectedClientId && clientId !== expectedClientId) {
    throw new Error("Token do Google emitido para outro aplicativo. Reconecte pelo BlogAI Pro.");
  }

  const expiresInSeconds = Number(info.expires_in);
  if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new Error(bloggerReconnectMessage());
  }

  return {
    scopes,
    expiresInSeconds: Math.min(Math.floor(expiresInSeconds), 3600),
    email: typeof info.email === "string" && info.email ? info.email : null,
    clientId,
  };
}

export function bloggerReconnectMessage(): string {
  return "Sessão do Google expirada. Toque em Reconectar conta Google para renovar o acesso ao Blogger.";
}
