import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequestUrl } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Independent checkout for the Blogger templates sold by Junnior:
 *   /comprar-template            -> JM Templates Pro (default)
 *   /comprar-template?template=titas -> Jovens Titãs Template Pro
 *
 * Uses the same SyncPay Pix integration as the BlogAI Pro plans
 * (src/lib/syncpay.server.ts), but orders live in public.template_orders and
 * NEVER touch subscriptions, plans or credits. Buyers coming from the blog
 * do not need a BlogAI Pro account. Each order stores its own product_id,
 * and delivery is resolved from that product_id, so a Titãs buyer can never
 * receive the JM file (and vice versa).
 *
 * Prices default to R$ 25,00 each (defined by Junnior) and are configurable
 * per product via env. Delivery after payment: short-lived signed URL (1h)
 * for that product's Pro XML in the private Supabase Storage bucket
 * "template-pro". Falls back to the product's *_DOWNLOAD_URL env; the Titãs
 * fallback defaults to its own public XML so a paid Titãs order always
 * delivers the Titãs file, never the JM one.
 */

export type TemplateSlug = "jm" | "titas" | "kawaii" | "cidadehoje" | "lojaviva" | "saborcasa";

interface TemplateProduct {
  slug: TemplateSlug;
  productId: string;
  productName: string;
  priceEnv: string;
  priceUsdEnv: string;
  storageFile: string;
  downloadUrlEnv: string;
  fallbackDownloadUrl: string | null;
}

const PRODUCTS: Record<TemplateSlug, TemplateProduct> = {
  jm: {
    slug: "jm",
    // Legacy product_id kept so existing JM orders keep delivering the JM file.
    productId: "template-monzart-v1-pro",
    productName: "JM Templates Pro",
    priceEnv: "TEMPLATE_PRO_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_PRO_PRICE_USD_CENTS",
    storageFile: "monzart-template-v1-pro.xml",
    downloadUrlEnv: "TEMPLATE_PRO_DOWNLOAD_URL",
    fallbackDownloadUrl: null,
  },
  titas: {
    slug: "titas",
    productId: "jovens-titas-template-pro",
    productName: "Jovens Titãs Template Pro",
    priceEnv: "TEMPLATE_TITAS_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_TITAS_PRICE_USD_CENTS",
    storageFile: "jovens-titas-pro.xml",
    downloadUrlEnv: "TEMPLATE_TITAS_DOWNLOAD_URL",
    fallbackDownloadUrl: "/downloads/jovens-titas.xml",
  },
  kawaii: {
    slug: "kawaii",
    productId: "kawaii-goodies-template-pro",
    productName: "Kawaii/Goodies Template Pro",
    priceEnv: "TEMPLATE_KAWAII_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_KAWAII_PRICE_USD_CENTS",
    storageFile: "kawaii-pro.xml",
    downloadUrlEnv: "TEMPLATE_KAWAII_DOWNLOAD_URL",
    fallbackDownloadUrl: "/downloads/kawaii.xml",
  },
  cidadehoje: {
    slug: "cidadehoje",
    productId: "cidadehoje-template-pro",
    productName: "CidadeHoje Template Pro",
    priceEnv: "TEMPLATE_CIDADEHOJE_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_CIDADEHOJE_PRICE_USD_CENTS",
    storageFile: "cidadehoje-pro.xml",
    downloadUrlEnv: "TEMPLATE_CIDADEHOJE_DOWNLOAD_URL",
    fallbackDownloadUrl: "/downloads/cidadehoje.xml",
  },
  lojaviva: {
    slug: "lojaviva",
    productId: "lojaviva-template-pro",
    productName: "LojaViva Template Pro",
    priceEnv: "TEMPLATE_LOJAVIVA_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_LOJAVIVA_PRICE_USD_CENTS",
    storageFile: "lojaviva-pro.xml",
    downloadUrlEnv: "TEMPLATE_LOJAVIVA_DOWNLOAD_URL",
    fallbackDownloadUrl: "/downloads/lojaviva.xml",
  },
  saborcasa: {
    slug: "saborcasa",
    productId: "saborcasa-template-pro",
    productName: "SaborCasa Template Pro",
    priceEnv: "TEMPLATE_SABORCASA_PRICE_CENTS",
    priceUsdEnv: "TEMPLATE_SABORCASA_PRICE_USD_CENTS",
    storageFile: "saborcasa-pro.xml",
    downloadUrlEnv: "TEMPLATE_SABORCASA_DOWNLOAD_URL",
    fallbackDownloadUrl: "/downloads/saborcasa.xml",
  },
};

export const TEMPLATE_PRODUCT_ID = PRODUCTS.jm.productId;
export const TEMPLATE_PRODUCT_NAME = PRODUCTS.jm.productName;

function productForSlug(slug: TemplateSlug | undefined): TemplateProduct {
  return PRODUCTS[slug ?? "jm"];
}

function productForProductId(productId: string | null | undefined): TemplateProduct {
  return (
    Object.values(PRODUCTS).find((p) => p.productId === productId) ?? PRODUCTS.jm
  );
}

function priceCents(product: TemplateProduct): number {
  const raw = Number(process.env[product.priceEnv]);
  return Number.isInteger(raw) && raw > 0 ? raw : 2500;
}

function priceUsdCents(product: TemplateProduct): number {
  const raw = Number(process.env[product.priceUsdEnv]);
  return Number.isInteger(raw) && raw > 0 ? raw : 490; // ~US$ 4.90 equivalent, configurable
}

const TemplateSlugInput = z.object({
  template: z.enum(["jm", "titas", "kawaii", "cidadehoje", "lojaviva", "saborcasa"]).optional(),
});

function syncpayConfigured(): boolean {
  return Boolean(process.env.SYNCPAY_CLIENT_ID && process.env.SYNCPAY_CLIENT_SECRET);
}

// template_orders is newer than the generated Supabase types; access it
// through a narrow untyped view until types are regenerated.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ordersTable(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (supabaseAdmin as any).from("template_orders");
}

export const getTemplateCheckoutInfo = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => TemplateSlugInput.parse(input ?? {}))
  .handler(async ({ data }) => {
    const product = productForSlug(data.template);
    return {
      template: product.slug,
      productName: product.productName,
      amountCents: priceCents(product),
      amountUsdCents: priceUsdCents(product),
      paymentReady: syncpayConfigured(),
    };
  });

const CreateInput = z.object({
  template: z.enum(["jm", "titas", "kawaii", "cidadehoje", "lojaviva", "saborcasa"]).optional(),
  name: z.string().trim().min(3, "Informe seu nome completo."),
  email: z.string().trim().email("Informe um e-mail válido."),
  cpf: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "CPF deve conter 11 dígitos."),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10,11}$/, "Telefone deve conter DDD + número."),
});

/** Creates a SyncPay Pix charge for the template and persists a pending order. */
export const createTemplatePixPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => CreateInput.parse(input))
  .handler(async ({ data }) => {
    if (!syncpayConfigured()) {
      throw new Error(
        "Pagamento ainda não liberado: credenciais da SyncPay não configuradas no servidor.",
      );
    }
    const { createCashIn } = await import("./syncpay.server");
    const product = productForSlug(data.template);
    const amountCents = priceCents(product);
    const origin = new URL(getRequestUrl()).origin;

    const charge = await createCashIn({
      amount: amountCents / 100,
      description: `${product.productName} — MonZart Santtos`,
      webhookUrl: `${origin}/api/public/webhooks/syncpay`,
      client: { name: data.name, cpf: data.cpf, email: data.email, phone: data.phone },
    });

    const orders = await ordersTable();
    const { data: order, error } = await orders
      .insert({
        product_id: product.productId,
        buyer_name: data.name,
        buyer_email: data.email,
        buyer_cpf: data.cpf,
        buyer_phone: data.phone,
        amount_cents: amountCents,
        method: "pix",
        status: "pending",
        external_id: charge.identifier,
        pix_copy_paste: charge.pixCode,
        metadata: { provider: "syncpay", source: "template-checkout", template: product.slug },
      })
      .select("id")
      .single();

    if (error || !order) throw new Error("Falha ao registrar o pedido.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("financial_logs").insert({
      event: "template_order.created",
      level: "info",
      payload: { order_id: order.id, identifier: charge.identifier, amount_cents: amountCents, product_id: product.productId },
    });

    return {
      orderId: order.id as string,
      pixCode: charge.pixCode,
      amountCents,
      productName: product.productName,
    };
  });

const CheckInput = z.object({ orderId: z.string().uuid() });

/**
 * Builds the paid-order result with a fresh 1-hour signed download URL for
 * the Pro XML in the private "template-pro" Storage bucket. A new URL is
 * generated on every status check, so an expired link is fixed by simply
 * reloading the checkout page. Falls back to TEMPLATE_PRO_DOWNLOAD_URL.
 */
async function signedProDownloadUrl(product: TemplateProduct): Promise<string | null> {
  const fallback =
    process.env[product.downloadUrlEnv]?.trim() || product.fallbackDownloadUrl;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.storage
      .from("template-pro")
      .createSignedUrl(product.storageFile, 3600, { download: true });
    if (!error && data?.signedUrl) return data.signedUrl;
    if (error) console.error("[template-checkout] signed url failed", error.message);
  } catch (err) {
    console.error(
      "[template-checkout] signed url error",
      err instanceof Error ? err.message : "unknown",
    );
  }
  return fallback;
}

async function paidResult(product: TemplateProduct) {
  return {
    status: "paid" as const,
    productName: product.productName,
    downloadUrl: await signedProDownloadUrl(product),
  };
}

/**
 * Owner free pass: authenticated owner/admin downloads the Pro XML without
 * paying. Role is validated on the server against user_roles (service-role
 * read); regular users keep paying R$ 25 via the checkout above.
 */
export const getOwnerTemplateProDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TemplateSlugInput.parse(input ?? {}))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roleRows, error } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível validar seu acesso.");
    const isOwner = (roleRows ?? []).some((r) => r.role === "owner" || r.role === "admin");
    if (!isOwner) throw new Error("Download livre apenas para o dono.");
    const downloadUrl = await signedProDownloadUrl(productForSlug(data.template));
    if (!downloadUrl) throw new Error("Arquivo Pro ainda não disponível para download.");
    return { downloadUrl };
  });

/**
 * Confirms a template order by independently querying SyncPay (same pattern
 * as checkPaymentStatus). On payment, marks ONLY the template order as paid
 * and returns the delivery link when configured.
 */
export const checkTemplateOrderStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => CheckInput.parse(input))
  .handler(async ({ data }) => {
    const orders = await ordersTable();
    const { data: order } = await orders
      .select("id, status, external_id, product_id")
      .eq("id", data.orderId)
      .maybeSingle();

    if (!order) throw new Error("Pedido não encontrado.");

    const product = productForProductId(order.product_id);
    if (order.status === "paid") return paidResult(product);
    if (!order.external_id)
      return { status: "pending" as const, productName: product.productName, downloadUrl: null };

    const { getTransaction } = await import("./syncpay.server");
    const tx = await getTransaction(order.external_id);

    if (tx.status === "completed") {
      await orders
        .update({ status: "paid", paid_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return paidResult(product);
    }
    if (tx.status === "failed" || tx.status === "refunded") {
      await orders
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return { status: "failed" as const, productName: product.productName, downloadUrl: null };
    }
    return { status: "pending" as const, productName: product.productName, downloadUrl: null };
  });
