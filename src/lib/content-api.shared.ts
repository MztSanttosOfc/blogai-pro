// Helpers puros do backend de conteúdo 1.2.0 (sem imports): validação e
// autorização testáveis sem rede/segredos. Usados pelas rotas /api/v1/*.

export const SEO_PERIODS = [7, 28, 90, 180, 365] as const;

/** Aceita period=28 | 28d | days=28; devolve dias dentro de 1..365 ou null. */
export function parseSeoPeriod(
  period: string | null | undefined,
  days: string | null | undefined,
): number | null {
  const raw = (period ?? days ?? "").trim().toLowerCase().replace(/d$/, "");
  if (!raw) return 28;
  if (!/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  if (n < 1 || n > 365) return null;
  return n;
}

// ---------------------------------------------------------------- templates
export type TemplateSlug = "jm" | "titas" | "kawaii" | "cidadehoje" | "lojaviva" | "saborcasa";

export interface TemplateCatalogEntry {
  slug: TemplateSlug;
  productId: string;
  productName: string;
  storageFile: string;
  /** Titãs: bloqueado para venda/download (risco DC/Warner). */
  blocked: boolean;
}

// Espelha PRODUCTS de template-checkout.functions.ts (mesmos product_id e
// arquivos do bucket privado "template-pro"). Se um produto mudar lá,
// mude aqui também — o teste de catálogo trava divergência de slugs.
export const TEMPLATE_CATALOG: Record<TemplateSlug, TemplateCatalogEntry> = {
  jm: {
    slug: "jm",
    productId: "template-monzart-v1-pro",
    productName: "JM Templates Pro",
    storageFile: "monzart-template-v1-pro.xml",
    blocked: false,
  },
  titas: {
    slug: "titas",
    productId: "jovens-titas-template-pro",
    productName: "Jovens Titãs Template Pro",
    storageFile: "jovens-titas-pro.xml",
    blocked: true,
  },
  kawaii: {
    slug: "kawaii",
    productId: "kawaii-goodies-template-pro",
    productName: "Kawaii/Goodies Template Pro",
    storageFile: "kawaii-pro.xml",
    blocked: false,
  },
  cidadehoje: {
    slug: "cidadehoje",
    productId: "cidadehoje-template-pro",
    productName: "CidadeHoje Template Pro",
    storageFile: "cidadehoje-pro.xml",
    blocked: false,
  },
  lojaviva: {
    slug: "lojaviva",
    productId: "lojaviva-template-pro",
    productName: "LojaViva Template Pro",
    storageFile: "lojaviva-pro.xml",
    blocked: false,
  },
  saborcasa: {
    slug: "saborcasa",
    productId: "saborcasa-template-pro",
    productName: "SaborCasa Template Pro",
    storageFile: "saborcasa-pro.xml",
    blocked: false,
  },
};

const TEMPLATE_ALIASES: Record<string, TemplateSlug> = {
  jm: "jm",
  "jm-templates-pro": "jm",
  "jm-template": "jm",
  monzart: "jm",
  titas: "titas",
  "jovens-titas": "titas",
  kawaii: "kawaii",
  "kawaii-goodies": "kawaii",
  cidadehoje: "cidadehoje",
  "cidade-hoje": "cidadehoje",
  lojaviva: "lojaviva",
  "loja-viva": "lojaviva",
  saborcasa: "saborcasa",
  "sabor-casa": "saborcasa",
};

export function normalizeTemplateSlug(raw: string): TemplateCatalogEntry | null {
  const slug = TEMPLATE_ALIASES[raw.trim().toLowerCase()];
  return slug ? TEMPLATE_CATALOG[slug] : null;
}

export type TemplateDownloadDecision =
  | { allowed: true; via: "owner" | "paid_order" }
  | { allowed: false; code: "template_blocked" | "template_not_owned" };

/** Autorização de download Pro: dono/admin ou pedido pago do mesmo e-mail. */
export function decideTemplateDownload(input: {
  entry: TemplateCatalogEntry;
  isOwnerOrAdmin: boolean;
  hasPaidOrder: boolean;
}): TemplateDownloadDecision {
  if (input.entry.blocked) return { allowed: false, code: "template_blocked" };
  if (input.isOwnerOrAdmin) return { allowed: true, via: "owner" };
  if (input.hasPaidOrder) return { allowed: true, via: "paid_order" };
  return { allowed: false, code: "template_not_owned" };
}

// ------------------------------------------------------------------ blogger
export interface OwnedBlog {
  id: string;
  name: string;
  url: string;
}

/** O blog selecionado precisa pertencer à conta Google conectada. */
export function findOwnedBlog(blogs: OwnedBlog[], blogId: string): OwnedBlog | null {
  return blogs.find((b) => b.id === blogId) ?? null;
}

// ------------------------------------------------------------------- planos
export type PlanId = "free" | "pro" | "premium" | string;

/** Limite de clusters salvos por plano (admin/owner sem limite prático). */
export function clusterSaveLimit(plan: PlanId, isAdmin: boolean): number {
  if (isAdmin || plan === "premium") return 200;
  if (plan === "pro") return 50;
  return 10;
}

/** Chamadas de IA sem crédito (analyze/cluster) por janela de 10 min. */
export function aiFreeCallLimit(plan: PlanId, isAdmin: boolean): number {
  if (isAdmin || plan === "premium") return 60;
  if (plan === "pro") return 30;
  return 10;
}
