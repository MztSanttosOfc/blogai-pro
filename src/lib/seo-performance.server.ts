/**
 * Server-only helpers for Google Search Console (Search Analytics API).
 * Powers the "Painel de Desempenho SEO" — a native Search Console dashboard
 * embedded inside BlogAI Pro. All access tokens stay on the server.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

const WEBMASTERS_API = "https://www.googleapis.com/webmasters/v3";

export interface GscRow {
  keys?: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscSite {
  siteUrl: string;
  permissionLevel: string;
}

/** Distinguishable Google Search Console failure codes surfaced to the UI. */
export type GscErrorCode =
  | "scope-missing"
  | "api-disabled"
  | "no-permission"
  | "unverified"
  | "error";

export class GscError extends Error {
  code: GscErrorCode;
  constructor(code: GscErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "GscError";
  }
}

/**
 * Turn a Google 403/4xx response body into an actionable error.
 * A 403 can mean several very different things — never collapse them all into
 * "reconnect your account", which is the classic misleading symptom.
 */
export function classifyGscError(status: number, body: string): GscError {
  const lower = body.toLowerCase();
  if (
    lower.includes("has not been used in project") ||
    lower.includes("service_disabled") ||
    lower.includes("it is disabled") ||
    lower.includes("accessnotconfigured")
  ) {
    return new GscError(
      "api-disabled",
      "A API do Google Search Console ainda não está ativada no projeto do Google Cloud desta integração.",
    );
  }
  if (
    lower.includes("insufficient authentication scopes") ||
    lower.includes("insufficientpermissions") ||
    lower.includes("insufficient permission")
  ) {
    return new GscError(
      "scope-missing",
      "Reconecte sua conta do Google em Conexões para conceder acesso de leitura ao Search Console.",
    );
  }
  if (status === 403) {
    return new GscError(
      "unverified",
      "A conta do Google conectada ainda não é proprietária verificada desta propriedade no Search Console.",
    );
  }
  return new GscError("error", `Falha ao acessar o Search Console (${status}).`);
}

/** List Search Console properties the connected account can access. */
export async function fetchSearchConsoleSites(accessToken: string): Promise<GscSite[]> {
  const res = await fetch(`${WEBMASTERS_API}/sites`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[gsc] list sites failed", res.status, body);
    throw classifyGscError(res.status, body);
  }
  const data = (await res.json()) as { siteEntry?: GscSite[] };
  const sites = data.siteEntry ?? [];
  // Raw diagnostics: log EXACTLY what the official API returned for every
  // property, so classification can never silently diverge from Google.
  console.info(
    "[gsc] Sites.list raw response:",
    JSON.stringify(sites.map((s) => ({ siteUrl: s.siteUrl, permissionLevel: s.permissionLevel }))),
  );
  return sites;
}

/**
 * Google Search Console permission levels, from strongest to weakest:
 *   siteOwner          — full owner (verified). Can read all data.
 *   siteFullUser       — full user (verified). Can read all data.
 *   siteRestrictedUser — restricted user (verified). Can read most data.
 *   siteUnverifiedUser — sees the property but is NOT verified. Google 403s
 *                        every searchAnalytics call — the true cause of the
 *                        classic "Dados indisponíveis" symptom.
 * Anything other than `siteUnverifiedUser` (and non-empty) can read data.
 */
export type PermissionClass =
  | "siteOwner"
  | "siteFullUser"
  | "siteRestrictedUser"
  | "siteUnverifiedUser"
  | "unknown";

export function classifyPermission(level: string | undefined | null): PermissionClass {
  switch (level) {
    case "siteOwner":
    case "siteFullUser":
    case "siteRestrictedUser":
    case "siteUnverifiedUser":
      return level;
    default:
      return "unknown";
  }
}

/** Rank used to pick the strongest property when several match a blog. */
function permissionRank(level: string | undefined | null): number {
  switch (classifyPermission(level)) {
    case "siteOwner":
      return 3;
    case "siteFullUser":
      return 2;
    case "siteRestrictedUser":
      return 1;
    default:
      return 0; // unverified / unknown → not readable
  }
}

/**
 * A property is queryable only when the account is a verified owner/user.
 * `siteUnverifiedUser` and unknown/empty levels cannot read data.
 */
export function isVerifiedPermission(level: string | undefined | null): boolean {
  return permissionRank(level) > 0;
}

/** Human-readable, plain-language description of a permission level. */
export function describePermission(level: string | undefined | null): string {
  switch (classifyPermission(level)) {
    case "siteOwner":
      return "Proprietário verificado (acesso total).";
    case "siteFullUser":
      return "Usuário com acesso total (verificado).";
    case "siteRestrictedUser":
      return "Usuário com acesso restrito (verificado).";
    case "siteUnverifiedUser":
      return "Conta ainda não verificada nesta propriedade.";
    default:
      return "Nível de permissão desconhecido.";
  }
}

/** How a blog URL was matched to a Search Console property (for diagnostics). */
export type MatchKind = "exact-url" | "exact-domain" | "root-domain" | "subdomain" | "none";

export interface SiteMatch {
  siteUrl: string;
  permissionLevel: string;
  verified: boolean;
  matchedBy: MatchKind;
}

/**
 * Common multi-label public suffixes. Registrable-domain extraction must treat
 * these as a single TLD, otherwise `blog.monzart.com.br` would collapse to the
 * public suffix `com.br` and cross-match every other `.com.br` site. This is a
 * pragmatic subset of the public suffix list covering the ccTLDs our users hit;
 * it degrades gracefully (falls back to the last two labels) for anything else.
 */
const MULTI_LABEL_SUFFIXES = new Set([
  "com.br",
  "net.br",
  "org.br",
  "gov.br",
  "edu.br",
  "blog.br",
  "co.uk",
  "org.uk",
  "gov.uk",
  "ac.uk",
  "me.uk",
  "com.au",
  "net.au",
  "org.au",
  "gov.au",
  "edu.au",
  "co.jp",
  "or.jp",
  "ne.jp",
  "go.jp",
  "co.nz",
  "org.nz",
  "govt.nz",
  "com.mx",
  "com.ar",
  "com.co",
  "com.pt",
  "com.es",
  "com.pe",
  "co.za",
  "co.in",
  "co.id",
  "com.tr",
  "com.sg",
  "com.hk",
]);

/** Registrable domain (eTLD+1) — public-suffix aware, so `.com.br` etc. work. */
export function registrableDomain(host: string): string {
  const labels = host.split(".").filter(Boolean);
  if (labels.length <= 2) return labels.join(".");
  const lastTwo = labels.slice(-2).join(".");
  if (MULTI_LABEL_SUFFIXES.has(lastTwo)) {
    return labels.slice(-3).join(".");
  }
  return lastTwo;
}

/**
 * Pick the Search Console property that best matches a blog URL.
 *
 * Universal matching — works for any account regardless of how the blog is
 * hosted. It normalizes both sides (drops protocol via URL parsing, strips a
 * leading `www.`, is case-insensitive) and considers every property type:
 *   • URL-prefix properties  → `https://example.com/`
 *   • Domain properties      → `sc-domain:example.com`
 * and every relationship: exact host, exact domain, root domain, and
 * subdomain. Root/subdomain relationships use the public-suffix-aware
 * registrable domain, so `.com.br`, `.co.uk`, etc. never cross-match unrelated
 * tenants. Shared multi-tenant roots (blogspot.com, wordpress.com, …) only ever
 * match on the exact host so two tenants never cross-match.
 *
 * When several properties match, it prefers the strongest permission first,
 * then the most specific URL relationship — so the panel defaults to a
 * property it can actually read.
 */
export function matchSiteDetailed(sites: GscSite[], blogUrl: string): SiteMatch | null {
  if (!blogUrl) return null;
  let host = "";
  try {
    host = new URL(blogUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
  const rootDomain = registrableDomain(host);
  // Multi-tenant suffixes: only an exact host match is valid, never the shared
  // registrable domain (e.g. two different *.blogspot.com blogs must not
  // cross-match). Test against the registrable domain of the host.
  const sharedSuffix =
    /^(blogspot\.[a-z.]+|wordpress\.com|wixsite\.com|weebly\.com|github\.io|netlify\.app|vercel\.app|pages\.dev)$/i.test(
      rootDomain,
    ) || /\.blogspot\.[a-z.]+$/i.test(host);

  const candidates: { site: GscSite; score: number; kind: MatchKind }[] = [];
  for (const s of sites) {
    let score = 0;
    let kind: MatchKind = "none";
    if (s.siteUrl.startsWith("sc-domain:")) {
      const scHost = s.siteUrl
        .slice("sc-domain:".length)
        .replace(/^www\./, "")
        .toLowerCase();
      if (scHost === host) {
        score = 95;
        kind = "exact-domain";
      } else if (!sharedSuffix && scHost === rootDomain) {
        score = 75;
        kind = "root-domain";
      } else if (!sharedSuffix && host.endsWith("." + scHost) && scHost.includes(".")) {
        score = 55;
        kind = "subdomain";
      }
    } else {
      try {
        const sh = new URL(s.siteUrl).hostname.replace(/^www\./, "").toLowerCase();
        if (sh === host) {
          score = 100;
          kind = "exact-url";
        } else if (!sharedSuffix && sh === rootDomain) {
          score = 60;
          kind = "root-domain";
        } else if (!sharedSuffix && registrableDomain(sh) === rootDomain) {
          score = 40;
          kind = "subdomain";
        }
      } catch {
        // ignore malformed entries
      }
    }
    if (score > 0) candidates.push({ site: s, score, kind });
  }
  if (candidates.length === 0) {
    console.info(`[gsc] match ${blogUrl} → nenhuma propriedade correspondente.`);
    return null;
  }

  // Prefer readable permission first, then the strongest URL match.
  candidates.sort((a, b) => {
    const pr = permissionRank(b.site.permissionLevel) - permissionRank(a.site.permissionLevel);
    if (pr !== 0) return pr;
    return b.score - a.score;
  });
  const best = candidates[0];
  const match: SiteMatch = {
    siteUrl: best.site.siteUrl,
    permissionLevel: best.site.permissionLevel,
    verified: isVerifiedPermission(best.site.permissionLevel),
    matchedBy: best.kind,
  };
  // Transparent classification log: exactly what the API returned vs. how the
  // system interpreted it, and the final reason. The interpreted value is a
  // pure passthrough of the API's permissionLevel — never a value we invent.
  console.info(
    `[gsc] match ${blogUrl} → ${match.siteUrl} | permissionLevel(API)=${match.permissionLevel} | ` +
      `interpreted=${classifyPermission(match.permissionLevel)} | verified=${match.verified} | ` +
      `matchedBy=${match.matchedBy} | reason=${
        match.verified
          ? "API informou nível de proprietário/usuário verificado → leitura liberada"
          : "API informou " + match.permissionLevel + " → leitura bloqueada pelo Google"
      }`,
  );
  return match;
}

/** Back-compat thin wrapper: best matching property URL regardless of verification. */
export function matchSite(sites: GscSite[], blogUrl: string): string | null {
  return matchSiteDetailed(sites, blogUrl)?.siteUrl ?? null;
}

export interface AnalyticsQuery {
  startDate: string;
  endDate: string;
  dimensions?: string[];
  rowLimit?: number;
  startRow?: number;
  type?: "web" | "image" | "video" | "news" | "discover" | "googleNews";
  dataState?: "final" | "all";
}

/** Run a Search Analytics query for a property. */
export async function querySearchAnalytics(
  accessToken: string,
  siteUrl: string,
  q: AnalyticsQuery,
): Promise<GscRow[]> {
  const body: Record<string, unknown> = {
    startDate: q.startDate,
    endDate: q.endDate,
    dimensions: q.dimensions ?? [],
    rowLimit: q.rowLimit ?? 25,
    dataState: q.dataState ?? "final",
  };
  if (q.startRow) body.startRow = q.startRow;
  if (q.type) body.type = q.type;

  const res = await fetch(
    `${WEBMASTERS_API}/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error("[gsc] search analytics failed", res.status, errBody);
    throw classifyGscError(res.status, errBody);
  }
  const data = (await res.json()) as { rows?: GscRow[] };
  return data.rows ?? [];
}

/* ----------------------------- Smart cache ----------------------------- */
/*
 * Cached responses live in public.seo_cache and are read/written exclusively
 * through the service-role client (bypasses RLS). The browser never touches
 * this table nor the underlying Google tokens.
 */

interface CachedEntry {
  payload: unknown;
  fetchedAt: string;
}

export async function readSeoCache(userId: string, key: string): Promise<CachedEntry | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  const { data, error } = await admin
    .from("seo_cache")
    .select("payload, expires_at, updated_at")
    .eq("user_id", userId)
    .eq("cache_key", key)
    .maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at as string).getTime() < Date.now()) return null;
  return {
    payload: data.payload,
    fetchedAt: (data.updated_at as string) ?? new Date().toISOString(),
  };
}

export async function writeSeoCache(
  userId: string,
  key: string,
  siteUrl: string | null,
  payload: unknown,
  ttlSeconds: number,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  await admin.from("seo_cache").upsert(
    {
      user_id: userId,
      cache_key: key,
      site_url: siteUrl,
      payload,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,cache_key" },
  );
}

/* --------------------- Persistent property mapping --------------------- */
/*
 * The association Usuário → Blog → Propriedade lives in public.seo_property_map.
 * It is remembered across sessions so the panel can:
 *   • load instantly without re-discovering on every request,
 *   • detect when a property changes, loses verification, or is removed,
 *   • give an exact before/after diagnosis instead of a generic error.
 * Written/read exclusively through the service-role client (RLS-blocked).
 */

export interface StoredMapping {
  blogId: string;
  blogUrl: string;
  siteUrl: string | null;
  permissionLevel: string | null;
  verified: boolean;
  matchedBy: string | null;
  updatedAt: string;
}

export interface MappingInput {
  blogId: string;
  blogUrl: string;
  siteUrl: string | null;
  permissionLevel: string | null;
  verified: boolean;
  matchedBy: MatchKind;
}

/** A single detected change between the stored mapping and a fresh discovery. */
export interface MappingChange {
  blogUrl: string;
  kind: "new" | "property-changed" | "verification-changed" | "property-removed";
  detail: string;
}

/** Load every stored blog↔property mapping for a user. */
export async function readPropertyMap(userId: string): Promise<StoredMapping[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  const { data, error } = await admin
    .from("seo_property_map")
    .select("blog_id, blog_url, site_url, permission_level, verified, matched_by, updated_at")
    .eq("user_id", userId);
  if (error || !data) return [];
  return data.map((r) => ({
    blogId: r.blog_id as string,
    blogUrl: r.blog_url as string,
    siteUrl: (r.site_url as string) ?? null,
    permissionLevel: (r.permission_level as string) ?? null,
    verified: Boolean(r.verified),
    matchedBy: (r.matched_by as string) ?? null,
    updatedAt: (r.updated_at as string) ?? new Date().toISOString(),
  }));
}

/**
 * Persist the freshly discovered mappings and return the changes vs. what was
 * previously stored. This is the "atualização automática" + "detecção de
 * alteração/remoção" of the association requested by the product.
 */
export async function syncPropertyMap(
  userId: string,
  fresh: MappingInput[],
): Promise<MappingChange[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;

  const previous = await readPropertyMap(userId);
  const prevByBlog = new Map(previous.map((m) => [m.blogId, m]));
  const freshIds = new Set(fresh.map((m) => m.blogId));
  const changes: MappingChange[] = [];
  const now = new Date().toISOString();

  for (const m of fresh) {
    const before = prevByBlog.get(m.blogId);
    if (!before) {
      changes.push({
        blogUrl: m.blogUrl,
        kind: "new",
        detail: m.siteUrl
          ? `Nova associação: ${m.blogUrl} → ${m.siteUrl}.`
          : `Blog ${m.blogUrl} registrado (ainda sem propriedade correspondente).`,
      });
    } else if ((before.siteUrl ?? null) !== (m.siteUrl ?? null)) {
      changes.push({
        blogUrl: m.blogUrl,
        kind: m.siteUrl ? "property-changed" : "property-removed",
        detail: m.siteUrl
          ? `Propriedade atualizada: ${before.siteUrl ?? "nenhuma"} → ${m.siteUrl}.`
          : `A propriedade ${before.siteUrl} não está mais disponível para este blog.`,
      });
    } else if (before.verified !== m.verified) {
      changes.push({
        blogUrl: m.blogUrl,
        kind: "verification-changed",
        detail: m.verified
          ? `Propriedade ${m.siteUrl} agora está verificada.`
          : `Propriedade ${m.siteUrl} perdeu a verificação.`,
      });
    }
  }

  // Blogs that disappeared from the account entirely.
  for (const before of previous) {
    if (!freshIds.has(before.blogId)) {
      changes.push({
        blogUrl: before.blogUrl,
        kind: "property-removed",
        detail: `O blog ${before.blogUrl} não está mais presente nesta conta Google.`,
      });
    }
  }

  // Upsert the fresh snapshot (source of truth = live discovery).
  if (fresh.length > 0) {
    await admin
      .from("seo_property_map")
      .upsert(
        fresh.map((m) => ({
          user_id: userId,
          blog_id: m.blogId,
          blog_url: m.blogUrl,
          site_url: m.siteUrl,
          permission_level: m.permissionLevel,
          verified: m.verified,
          matched_by: m.matchedBy,
          last_seen_at: now,
          updated_at: now,
        })),
        { onConflict: "user_id,blog_id" },
      )
      .then(
        () => undefined,
        () => undefined,
      );
  }

  // Remove mappings for blogs no longer in the account.
  const stale = previous.filter((m) => !freshIds.has(m.blogId)).map((m) => m.blogId);
  if (stale.length > 0) {
    await admin
      .from("seo_property_map")
      .delete()
      .eq("user_id", userId)
      .in("blog_id", stale)
      .then(
        () => undefined,
        () => undefined,
      );
  }

  return changes;
}

/** Drop every cached SEO response for a user (used on auto re-sync). */
export async function clearSeoCacheForUser(userId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  await admin
    .from("seo_cache")
    .delete()
    .eq("user_id", userId)
    .then(
      () => undefined,
      () => undefined,
    );
}

/* ------------------- Desempenho por site_url (plugin WP) -------------------
 * Desacoplado do Blogger: o plugin informa a URL do site WordPress e nós
 * casamos com uma propriedade do Search Console acessível pela conta Google
 * já conectada (mesmo OAuth, escopo webmasters.readonly). Sem conexão, sem
 * propriedade ou sem dados, o retorno diz isso explicitamente — nunca
 * inventa números. */

export interface SeoSitePerformance {
  available: boolean;
  reason?:
    | "not-connected"
    | "scope-missing"
    | "property-not-found"
    | "unverified"
    | "no-data"
    | "error";
  message?: string;
  site_url: string;
  property?: string;
  range?: { startDate: string; endDate: string; days: number };
  totals?: { clicks: number; impressions: number; ctr: number; position: number };
  series?: { date: string; clicks: number; impressions: number; ctr: number; position: number }[];
  pages?: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
  queries?: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
  fetched_at?: string;
}

export async function getSeoPerformanceForSite(
  userId: string,
  siteUrl: string,
  days = 28,
): Promise<SeoSitePerformance> {
  const span = Math.min(365, Math.max(1, Math.floor(days) || 28));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: conn } = await supabaseAdmin
    .from("blogger_connections")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!conn) {
    return {
      available: false,
      reason: "not-connected",
      message:
        "Conecte sua conta do Google no BlogAI Pro (Conexões) para liberar os dados do Search Console deste site.",
      site_url: siteUrl,
    };
  }

  try {
    const { getBloggerTokenDiagnostics } = await import("./blogger.server");
    const tokenInfo = await getBloggerTokenDiagnostics(userId);
    if (!tokenInfo.hasSearchConsoleScope) {
      return {
        available: false,
        reason: "scope-missing",
        message:
          "Sua conexão com o Google não inclui leitura do Search Console. Reconecte a conta uma vez em Conexões.",
        site_url: siteUrl,
      };
    }

    const sites = await fetchSearchConsoleSites(tokenInfo.token);
    const match = matchSiteDetailed(sites, siteUrl);
    if (!match) {
      return {
        available: false,
        reason: "property-not-found",
        message:
          "Nenhuma propriedade do Search Console acessível por esta conta corresponde a este site. Adicione e verifique o site no Search Console com a mesma conta do Google.",
        site_url: siteUrl,
      };
    }
    if (!isVerifiedPermission(match.permissionLevel)) {
      return {
        available: false,
        reason: "unverified",
        message:
          "A conta do Google conectada ainda não é proprietária verificada desta propriedade no Search Console.",
        site_url: siteUrl,
        property: match.siteUrl,
      };
    }

    const end = new Date();
    end.setDate(end.getDate() - 2); // GSC tem ~2 dias de atraso
    const endDate = end.toISOString().slice(0, 10);
    const start = new Date(endDate);
    start.setDate(start.getDate() - (span - 1));
    const startDate = start.toISOString().slice(0, 10);
    const range = { startDate, endDate, days: span };

    const [totalsRows, seriesRows, pageRows, queryRows] = await Promise.all([
      querySearchAnalytics(tokenInfo.token, match.siteUrl, { startDate, endDate, rowLimit: 1 }),
      querySearchAnalytics(tokenInfo.token, match.siteUrl, {
        startDate,
        endDate,
        dimensions: ["date"],
        rowLimit: 400,
      }),
      querySearchAnalytics(tokenInfo.token, match.siteUrl, {
        startDate,
        endDate,
        dimensions: ["page"],
        rowLimit: 25,
      }),
      querySearchAnalytics(tokenInfo.token, match.siteUrl, {
        startDate,
        endDate,
        dimensions: ["query"],
        rowLimit: 25,
      }),
    ]);

    const t = totalsRows[0];
    const totals = t
      ? { clicks: t.clicks, impressions: t.impressions, ctr: t.ctr, position: t.position }
      : { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const hasData = totals.impressions > 0 || seriesRows.length > 0;

    return {
      available: true,
      ...(hasData
        ? {}
        : {
            reason: "no-data" as const,
            message:
              "Propriedade encontrada, mas o Search Console ainda não tem dados para este período.",
          }),
      site_url: siteUrl,
      property: match.siteUrl,
      range,
      totals,
      series: seriesRows.map((r) => ({
        date: r.keys?.[0] ?? "",
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.ctr,
        position: r.position,
      })),
      pages: pageRows.map((r) => ({
        key: r.keys?.[0] ?? "",
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.ctr,
        position: r.position,
      })),
      queries: queryRows.map((r) => ({
        key: r.keys?.[0] ?? "",
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.ctr,
        position: r.position,
      })),
      fetched_at: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof GscError) {
      return {
        available: false,
        reason: err.code === "scope-missing" ? "scope-missing" : err.code === "unverified" ? "unverified" : "error",
        message: err.message,
        site_url: siteUrl,
      };
    }
    return {
      available: false,
      reason: "error",
      message: err instanceof Error ? err.message : "Falha ao consultar o Search Console.",
      site_url: siteUrl,
    };
  }
}
