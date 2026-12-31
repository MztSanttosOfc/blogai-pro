/**
 * Server-only helpers for Google Search Console (Search Analytics API).
 * Powers the "Painel de Desempenho SEO" — a native Search Console dashboard
 * embedded inside BlogAI Pro. All access tokens stay on the server.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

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
        reason:
          err.code === "scope-missing"
            ? "scope-missing"
            : err.code === "unverified"
              ? "unverified"
              : "error",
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

// ---------------------------------------------------------------------------
// Desempenho completo do blog (extraído de seo-performance.functions.ts)
// ---------------------------------------------------------------------------

export interface SeoSeriesPoint {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SeoTableRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  /** Difference in clicks vs the previous comparable period (when computed). */
  deltaClicks?: number;
}

export interface SeoTotals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SeoBlogOption {
  id: string;
  name: string;
  url: string;
  siteUrl: string | null;
  /** Whether the connected account is a verified owner of the matched property. */
  verified: boolean;
}

/** One automatic diagnostic check, surfaced transparently to the user. */
export interface SeoDiagnosticStep {
  id: string;
  label: string;
  status: "ok" | "warn" | "fail" | "skip";
  detail: string;
}

export type SeoReason =
  | "not-connected"
  | "scope-missing"
  | "api-disabled"
  | "no-permission"
  | "unverified"
  | "no-site"
  | "error";

export interface SeoPerformance {
  available: boolean;
  reason?: SeoReason;
  message?: string;
  /** Property name the diagnosis refers to (e.g. the unverified property). */
  problemSite?: string;
  blogs?: SeoBlogOption[];
  activeBlogId?: string;
  siteUrl?: string;
  range?: { startDate: string; endDate: string; days: number };
  totals?: SeoTotals;
  previous?: SeoTotals | null;
  series?: SeoSeriesPoint[];
  pages?: SeoTableRow[];
  queries?: SeoTableRow[];
  countries?: SeoTableRow[];
  devices?: SeoTableRow[];
  appearance?: SeoTableRow[];
  gainers?: SeoTableRow[];
  losers?: SeoTableRow[];
  fetchedAt?: string;
  cached?: boolean;
  /** Full automatic diagnostic report (always populated). */
  diagnostics?: SeoDiagnosticStep[];
}

export const SeoPerformanceInput = z.object({
  days: z.number().int().min(1).max(365).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  blogId: z.string().max(60).optional(),
  refresh: z.boolean().optional(),
});

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function diffDays(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000) + 1;
}

function rowToTotals(
  rows: { clicks: number; impressions: number; ctr: number; position: number }[],
): SeoTotals {
  const r = rows[0];
  return r
    ? { clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }
    : { clicks: 0, impressions: 0, ctr: 0, position: 0 };
}

/**
 * Native Google Search Console dashboard data for the user's blogs.
 *
 * OAuth: the Blogger connection already grants `webmasters.readonly`, so the
 * stored refresh token doubles as Search Console authorization — no second
 * consent flow is required. Tokens never leave the server.
 *
 * Self-diagnosis: every call runs a full automatic diagnostic (scopes, token,
 * refresh, property match, verified ownership, data availability, cache) and
 * returns it in `diagnostics`. Any problem produces a precise, plain-language
 * reason instead of a generic "Dados indisponíveis" / "Reconecte sua conta".
 *
 * Caching: results are cached per user + property + date range for 3h in
 * public.seo_cache to avoid hammering the API. Pass `refresh: true` to bypass.
 */
export type SeoPerformanceData = z.infer<typeof SeoPerformanceInput>;

/**
 * Núcleo do Desempenho SEO completo (web + API v1 do app): países,
 * dispositivos, aparência, tendências e diagnóstico. A autorização é a
 * conexão Google do próprio usuário (escopo webmasters.readonly);
 * tokens nunca saem do servidor.
 */
export async function getBlogSeoPerformance(
  userId: string,
  data: SeoPerformanceData,
): Promise<SeoPerformance> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const diag: SeoDiagnosticStep[] = [];
  const step = (id: string, label: string, status: SeoDiagnosticStep["status"], detail: string) => {
    diag.push({ id, label, status, detail });
  };

  const { data: conn } = await supabaseAdmin
    .from("blogger_connections")
    .select("selected_blog_id, google_email")
    .eq("user_id", userId)
    .maybeSingle();
  if (!conn) {
    step("connection", "Conta Google conectada", "fail", "Nenhuma conexão do Blogger encontrada.");
    return {
      available: false,
      reason: "not-connected",
      message:
        "Conecte sua conta do Google (Blogger) para liberar os dados do Google Search Console.",
      diagnostics: diag,
    };
  }
  step(
    "connection",
    "Conta Google conectada",
    "ok",
    `Conectado como ${conn.google_email ?? "conta Google"}.`,
  );

  // Resolve the date range (custom range wins over `days`).
  const end = new Date();
  end.setDate(end.getDate() - 2); // GSC data has ~2 day delay
  let endDate = data.endDate ?? isoDate(end);
  let startDate: string;
  if (data.startDate) {
    startDate = data.startDate;
  } else {
    const days = data.days ?? 28;
    const start = new Date(endDate);
    start.setDate(start.getDate() - (days - 1));
    startDate = isoDate(start);
  }
  if (new Date(startDate) > new Date(endDate)) {
    [startDate, endDate] = [endDate, startDate];
  }
  const spanDays = diffDays(startDate, endDate);

  try {
    const { getBloggerTokenDiagnostics, fetchUserBlogs } = await import("./blogger.server");

    // Auto-correction: a forced refresh clears the user's cached responses so
    // the next discovery + matching is fully rebuilt from live Google data.
    if (data.refresh) {
      await clearSeoCacheForUser(userId).catch(() => {});
    }

    // Step: token validity + silent refresh + scope check.
    const tokenInfo = await getBloggerTokenDiagnostics(userId);
    const token = tokenInfo.token;
    step(
      "token",
      "Sessão do Google válida",
      "ok",
      tokenInfo.refreshed
        ? "O acesso expirou e foi renovado automaticamente pelo refresh token — nenhuma ação necessária."
        : "Token de acesso ativo e válido.",
    );
    step(
      "refresh",
      "Renovação automática (refresh token)",
      tokenInfo.hasRefreshToken ? "ok" : "warn",
      tokenInfo.hasRefreshToken
        ? "Refresh token presente: a sessão se renova sozinha sem novo login."
        : "Sem refresh token: um novo login pode ser necessário quando o acesso expirar.",
    );
    step(
      "scopes",
      "Permissões de leitura do Search Console",
      tokenInfo.hasSearchConsoleScope ? "ok" : "fail",
      tokenInfo.hasSearchConsoleScope
        ? "O escopo webmasters.readonly está presente."
        : "O escopo de leitura do Search Console não foi concedido nesta conexão.",
    );
    if (!tokenInfo.hasSearchConsoleScope) {
      return {
        available: false,
        reason: "scope-missing",
        message:
          "Sua conexão com o Google foi criada antes do acesso ao Search Console. Reconecte sua conta uma única vez em Conexões para liberar os dados — é rápido e não afeta suas publicações.",
        diagnostics: diag,
      };
    }

    const [blogsRaw, sites] = await Promise.all([
      fetchUserBlogs(token),
      fetchSearchConsoleSites(token),
    ]);
    step(
      "blogs",
      "Blogs da conta localizados",
      blogsRaw.length ? "ok" : "fail",
      blogsRaw.length
        ? `${blogsRaw.length} blog(s) encontrado(s) na conta do Blogger.`
        : "Nenhum blog encontrado nesta conta do Blogger.",
    );

    const matches = blogsRaw.map((b) => ({ blog: b, match: matchSiteDetailed(sites, b.url) }));
    const blogs: SeoBlogOption[] = matches.map((m) => ({
      id: m.blog.id,
      name: m.blog.name,
      url: m.blog.url,
      siteUrl: m.match?.siteUrl ?? null,
      verified: m.match?.verified ?? false,
    }));

    const verifiedCount = blogs.filter((b) => b.verified).length;
    step(
      "properties",
      "Propriedades no Search Console",
      sites.length ? "ok" : "warn",
      `${sites.length} propriedade(s) visível(is); ${verifiedCount} com propriedade verificada e pronta para leitura.`,
    );

    // Persist the association Usuário → Blog → Propriedade and detect any
    // change vs. the last discovery (property changed / removed / verified).
    // Failures here never block the dashboard.
    const changes = await syncPropertyMap(
      userId,
      matches.map((m) => ({
        blogId: m.blog.id,
        blogUrl: m.blog.url,
        siteUrl: m.match?.siteUrl ?? null,
        permissionLevel: m.match?.permissionLevel ?? null,
        verified: m.match?.verified ?? false,
        matchedBy: m.match?.matchedBy ?? "none",
      })),
    ).catch(() => []);
    step(
      "mapping",
      "Associação salva (blog ↔ propriedade)",
      "ok",
      changes.length
        ? `${changes.length} atualização(ões) detectada(s): ${changes
            .map((c) => c.detail)
            .join(" ")}`
        : "Associação estável — nenhuma mudança de propriedade desde a última sincronização.",
    );

    if (blogs.length === 0) {
      return {
        available: false,
        reason: "no-site",
        message: "Nenhum blog foi encontrado nesta conta do Blogger.",
        diagnostics: diag,
      };
    }

    // Pick the active blog. Auto-correction: prefer a blog whose property is
    // VERIFIED so the dashboard shows real data by default. Only fall back to
    // an unverified/no-site blog when nothing better exists.
    const requested = data.blogId ? blogs.find((b) => b.id === data.blogId) : undefined;
    const activeBlog =
      requested ??
      blogs.find((b) => b.id === conn.selected_blog_id && b.verified) ??
      blogs.find((b) => b.verified) ??
      blogs.find((b) => b.id === conn.selected_blog_id && b.siteUrl) ??
      blogs.find((b) => b.siteUrl) ??
      blogs[0];

    const activeMatch = matches.find((m) => m.blog.id === activeBlog.id)?.match ?? null;
    const siteUrl = activeMatch?.siteUrl ?? null;

    if (!siteUrl) {
      step(
        "match",
        "Propriedade correspondente ao blog",
        "fail",
        `Nenhuma propriedade do Search Console corresponde a ${activeBlog.url}.`,
      );
      return {
        available: false,
        reason: "no-site",
        blogs,
        activeBlogId: activeBlog.id,
        problemSite: activeBlog.url,
        message:
          "Este blog ainda não possui uma propriedade correspondente no Google Search Console. Adicione o site como propriedade no Search Console usando a mesma conta Google conectada.",
        diagnostics: diag,
      };
    }

    const matchKindLabel: Record<string, string> = {
      "exact-url": "correspondência exata de URL",
      "exact-domain": "correspondência exata de domínio",
      "root-domain": "correspondência pelo domínio principal",
      subdomain: "correspondência por subdomínio",
      none: "sem correspondência",
    };
    step(
      "match",
      "Propriedade correspondente ao blog",
      "ok",
      `${activeBlog.url} → ${siteUrl} (${matchKindLabel[activeMatch?.matchedBy ?? "none"]}).`,
    );

    // Verified-ownership check — this is the true cause of the classic 403.
    if (!activeMatch?.verified) {
      step(
        "ownership",
        "Propriedade verificada",
        "fail",
        `${describePermission(activeMatch?.permissionLevel)} Propriedade: ${siteUrl}.`,
      );
      return {
        available: false,
        reason: "unverified",
        blogs,
        activeBlogId: activeBlog.id,
        siteUrl,
        problemSite: siteUrl,
        message:
          "Encontramos a propriedade deste blog no Search Console, mas a conta Google conectada ainda não é uma proprietária verificada dela. Por isso o Google bloqueia a leitura dos dados. Verifique a propriedade no Search Console (ou peça ao proprietário para adicionar sua conta) — não é preciso reconectar nada aqui.",
        diagnostics: diag,
      };
    }
    step(
      "ownership",
      "Propriedade verificada",
      "ok",
      `${describePermission(activeMatch.permissionLevel)} Acesso liberado a ${siteUrl}.`,
    );

    // Smart cache lookup.
    const cacheKey = `perf:${siteUrl}:${startDate}:${endDate}`;
    if (!data.refresh) {
      const cached = await readSeoCache(userId, cacheKey);
      if (cached) {
        step("cache", "Cache do BlogAI Pro", "ok", "Dados servidos do cache (válido por 3h).");
        const payload = cached.payload as SeoPerformance;
        return {
          ...payload,
          blogs,
          activeBlogId: activeBlog.id,
          cached: true,
          fetchedAt: cached.fetchedAt,
          diagnostics: [
            ...diag,
            {
              id: "data",
              label: "Dados carregados",
              status: "ok",
              detail: "Métricas, gráficos e tabelas preenchidos a partir do cache.",
            },
          ],
        };
      }
    }
    step(
      "cache",
      "Cache do BlogAI Pro",
      "ok",
      data.refresh
        ? "Atualização forçada — cache ignorado."
        : "Sem cache válido — buscando na API.",
    );

    // Previous comparable period (same length, immediately before).
    const prevEnd = new Date(startDate);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - (spanDays - 1));
    const prev = { startDate: isoDate(prevStart), endDate: isoDate(prevEnd) };
    const range = { startDate, endDate };

    const [
      totalsRows,
      prevTotalsRows,
      dateRows,
      pageRows,
      prevPageRows,
      queryRows,
      countryRows,
      deviceRows,
      appearanceRows,
    ] = await Promise.all([
      querySearchAnalytics(token, siteUrl, { ...range }),
      querySearchAnalytics(token, siteUrl, { ...prev }),
      querySearchAnalytics(token, siteUrl, { ...range, dimensions: ["date"], rowLimit: 500 }),
      querySearchAnalytics(token, siteUrl, { ...range, dimensions: ["page"], rowLimit: 100 }),
      querySearchAnalytics(token, siteUrl, { ...prev, dimensions: ["page"], rowLimit: 100 }),
      querySearchAnalytics(token, siteUrl, { ...range, dimensions: ["query"], rowLimit: 50 }),
      querySearchAnalytics(token, siteUrl, { ...range, dimensions: ["country"], rowLimit: 50 }),
      querySearchAnalytics(token, siteUrl, { ...range, dimensions: ["device"], rowLimit: 10 }),
      querySearchAnalytics(token, siteUrl, {
        ...range,
        dimensions: ["searchAppearance"],
        rowLimit: 20,
      }).catch(() => []),
    ]);

    const toRow = (r: {
      keys?: string[];
      clicks: number;
      impressions: number;
      ctr: number;
      position: number;
    }): SeoTableRow => ({
      key: r.keys?.[0] ?? "",
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    });

    // Growth/decline by page (current vs previous clicks).
    const prevByPage = new Map(prevPageRows.map((r) => [r.keys?.[0] ?? "", r.clicks]));
    const pagesWithDelta: SeoTableRow[] = pageRows.map((r) => {
      const key = r.keys?.[0] ?? "";
      return { ...toRow(r), deltaClicks: r.clicks - (prevByPage.get(key) ?? 0) };
    });
    // Include pages that lost all traffic (present before, absent now).
    const currentPageKeys = new Set(pagesWithDelta.map((p) => p.key));
    for (const [key, clicks] of prevByPage) {
      if (!currentPageKeys.has(key) && clicks > 0) {
        pagesWithDelta.push({
          key,
          clicks: 0,
          impressions: 0,
          ctr: 0,
          position: 0,
          deltaClicks: -clicks,
        });
      }
    }
    const gainers = [...pagesWithDelta]
      .filter((p) => (p.deltaClicks ?? 0) > 0)
      .sort((a, b) => (b.deltaClicks ?? 0) - (a.deltaClicks ?? 0))
      .slice(0, 10);
    const losers = [...pagesWithDelta]
      .filter((p) => (p.deltaClicks ?? 0) < 0)
      .sort((a, b) => (a.deltaClicks ?? 0) - (b.deltaClicks ?? 0))
      .slice(0, 10);

    const totals = rowToTotals(totalsRows);
    const series = dateRows.map((r) => ({
      date: r.keys?.[0] ?? "",
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    }));

    const hasData = totals.clicks > 0 || totals.impressions > 0 || series.length > 0;
    step(
      "api-data",
      "Dados retornados pela API",
      hasData ? "ok" : "warn",
      hasData
        ? `${series.length} dia(s) de dados recebidos.`
        : "A API respondeu com sucesso, mas ainda não há cliques/impressões neste período. Isso é normal em sites novos ou pode indicar atraso de sincronização do Google (até ~48h).",
    );
    step(
      "render",
      "Gráficos, cards e tabelas",
      "ok",
      "Métricas, série temporal e tabelas processadas e prontas para exibição.",
    );

    const payload: SeoPerformance = {
      available: true,
      siteUrl,
      range: { ...range, days: spanDays },
      totals,
      previous: prevTotalsRows.length ? rowToTotals(prevTotalsRows) : null,
      series,
      pages: pageRows.map(toRow).slice(0, 50),
      queries: queryRows.map(toRow),
      countries: countryRows.map(toRow),
      devices: deviceRows.map(toRow),
      appearance: appearanceRows.map(toRow),
      gainers,
      losers,
      fetchedAt: new Date().toISOString(),
      cached: false,
    };

    // Cache for 3 hours (GSC refreshes at most daily).
    await writeSeoCache(userId, cacheKey, siteUrl, payload, 3 * 60 * 60).catch(() => {});

    return { ...payload, blogs, activeBlogId: activeBlog.id, diagnostics: diag };
  } catch (err) {
    if (err instanceof GscError) {
      step("api", "Chamada à API do Search Console", "fail", err.message);
      return { available: false, reason: err.code, message: err.message, diagnostics: diag };
    }
    const message = err instanceof Error ? err.message : "";
    console.error("[seo-performance]", message);
    step(
      "api",
      "Chamada à API do Search Console",
      "fail",
      message || "Erro inesperado ao consultar o Search Console.",
    );
    return {
      available: false,
      reason: "error",
      message:
        message ||
        "Não foi possível carregar os dados do Search Console no momento. Tente atualizar em instantes.",
      diagnostics: diag,
    };
  }
}
