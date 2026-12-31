// Download Pro de template para o app: dono/admin ou comprador com
// pedido pago (mesmo e-mail da conta). URL assinada curta do bucket
// privado "template-pro"; nunca cai para o XML público/grátis e nunca
// entrega arquivo a não autorizado. Titãs é bloqueado sempre.
import {
  decideTemplateDownload,
  normalizeTemplateSlug,
  type TemplateCatalogEntry,
} from "./content-api.shared";
import { getPlanAndRole } from "./api/v1/content-guard.server";

export const TEMPLATE_SIGNED_URL_TTL_SECONDS = 600; // 10 minutos

export class TemplateDownloadError extends Error {
  readonly code:
    | "template_not_found"
    | "template_blocked"
    | "template_not_owned"
    | "template_unavailable";
  readonly status: number;
  constructor(code: TemplateDownloadError["code"], message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function hasPaidOrder(entry: TemplateCatalogEntry, email: string | null): Promise<boolean> {
  if (!email) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // template_orders é mais nova que os tipos gerados do Supabase.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabaseAdmin as any)
    .from("template_orders")
    .select("id")
    .eq("product_id", entry.productId)
    .eq("status", "paid")
    .ilike("buyer_email", email)
    .limit(1);
  return (data ?? []).length > 0;
}

export async function getTemplateProDownloadForUser(
  userId: string,
  claimsEmail: string | null,
  rawSlug: string,
): Promise<{
  slug: string;
  product_name: string;
  download_url: string;
  expires_in_seconds: number;
  via: "owner" | "paid_order";
}> {
  const entry = normalizeTemplateSlug(rawSlug);
  if (!entry) {
    throw new TemplateDownloadError("template_not_found", "Template não encontrado.", 404);
  }
  const { isAdmin, email } = await getPlanAndRole(userId);
  const paid = entry.blocked ? false : await hasPaidOrder(entry, claimsEmail ?? email);
  const decision = decideTemplateDownload({ entry, isOwnerOrAdmin: isAdmin, hasPaidOrder: paid });
  if (!decision.allowed) {
    if (decision.code === "template_blocked") {
      throw new TemplateDownloadError(
        "template_blocked",
        "Este template está indisponível para venda e download.",
        403,
      );
    }
    throw new TemplateDownloadError(
      "template_not_owned",
      "Download Pro liberado apenas para o dono ou para quem comprou este template com o e-mail da conta.",
      403,
    );
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.storage
    .from("template-pro")
    .createSignedUrl(entry.storageFile, TEMPLATE_SIGNED_URL_TTL_SECONDS, { download: true });
  if (error || !data?.signedUrl) {
    console.error("[templates] signed url failed", error?.message);
    throw new TemplateDownloadError(
      "template_unavailable",
      "Arquivo Pro ainda não disponível para download. Tente novamente em instantes.",
      503,
    );
  }
  return {
    slug: entry.slug,
    product_name: entry.productName,
    download_url: data.signedUrl,
    expires_in_seconds: TEMPLATE_SIGNED_URL_TTL_SECONDS,
    via: decision.via,
  };
}
