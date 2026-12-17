import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequestUrl } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Independent checkout for the Template MonZart v1 Pro.
 *
 * Uses the same SyncPay Pix integration as the BlogAI Pro plans
 * (src/lib/syncpay.server.ts), but orders live in public.template_orders and
 * NEVER touch subscriptions, plans or credits. Buyers coming from the blog
 * do not need a BlogAI Pro account.
 *
 * Price is configurable via TEMPLATE_PRO_PRICE_CENTS (default
 * R$ 25,00, defined by Junnior; USD equivalent via TEMPLATE_PRO_PRICE_USD_CENTS).
 * Delivery after payment: short-lived signed URL (1h) for the Pro XML in
 * the private Supabase Storage bucket "template-pro" (the file itself is
 * never in this public repo). Falls back to TEMPLATE_PRO_DOWNLOAD_URL.
 */

export const TEMPLATE_PRODUCT_ID = "template-monzart-v1-pro";
export const TEMPLATE_PRODUCT_NAME = "Template MonZart v1 Pro";

function priceCents(): number {
  const raw = Number(process.env.TEMPLATE_PRO_PRICE_CENTS);
  return Number.isInteger(raw) && raw > 0 ? raw : 2500;
}

function priceUsdCents(): number {
  const raw = Number(process.env.TEMPLATE_PRO_PRICE_USD_CENTS);
  return Number.isInteger(raw) && raw > 0 ? raw : 490; // ~US$ 4.90 equivalent, configurable
}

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

export const getTemplateCheckoutInfo = createServerFn({ method: "GET" }).handler(async () => {
  return {
    productName: TEMPLATE_PRODUCT_NAME,
    amountCents: priceCents(),
    amountUsdCents: priceUsdCents(),
    paymentReady: syncpayConfigured(),
  };
});

const CreateInput = z.object({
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
    const amountCents = priceCents();
    const origin = new URL(getRequestUrl()).origin;

    const charge = await createCashIn({
      amount: amountCents / 100,
      description: `${TEMPLATE_PRODUCT_NAME} — MonZart Santtos`,
      webhookUrl: `${origin}/api/public/webhooks/syncpay`,
      client: { name: data.name, cpf: data.cpf, email: data.email, phone: data.phone },
    });

    const orders = await ordersTable();
    const { data: order, error } = await orders
      .insert({
        product_id: TEMPLATE_PRODUCT_ID,
        buyer_name: data.name,
        buyer_email: data.email,
        buyer_cpf: data.cpf,
        buyer_phone: data.phone,
        amount_cents: amountCents,
        method: "pix",
        status: "pending",
        external_id: charge.identifier,
        pix_copy_paste: charge.pixCode,
        metadata: { provider: "syncpay", source: "template-checkout" },
      })
      .select("id")
      .single();

    if (error || !order) throw new Error("Falha ao registrar o pedido.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("financial_logs").insert({
      event: "template_order.created",
      level: "info",
      payload: { order_id: order.id, identifier: charge.identifier, amount_cents: amountCents },
    });

    return {
      orderId: order.id as string,
      pixCode: charge.pixCode,
      amountCents,
      productName: TEMPLATE_PRODUCT_NAME,
    };
  });

const CheckInput = z.object({ orderId: z.string().uuid() });

/**
 * Builds the paid-order result with a fresh 1-hour signed download URL for
 * the Pro XML in the private "template-pro" Storage bucket. A new URL is
 * generated on every status check, so an expired link is fixed by simply
 * reloading the checkout page. Falls back to TEMPLATE_PRO_DOWNLOAD_URL.
 */
async function signedProDownloadUrl(): Promise<string | null> {
  const fallback = process.env.TEMPLATE_PRO_DOWNLOAD_URL?.trim() || null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.storage
      .from("template-pro")
      .createSignedUrl("monzart-template-v1-pro.xml", 3600, { download: true });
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

async function paidResult() {
  return { status: "paid" as const, downloadUrl: await signedProDownloadUrl() };
}

/**
 * Owner free pass: authenticated owner/admin downloads the Pro XML without
 * paying. Role is validated on the server against user_roles (service-role
 * read); regular users keep paying R$ 25 via the checkout above.
 */
export const getOwnerTemplateProDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roleRows, error } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível validar seu acesso.");
    const isOwner = (roleRows ?? []).some((r) => r.role === "owner" || r.role === "admin");
    if (!isOwner) throw new Error("Download livre apenas para o dono.");
    const downloadUrl = await signedProDownloadUrl();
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
      .select("id, status, external_id")
      .eq("id", data.orderId)
      .maybeSingle();

    if (!order) throw new Error("Pedido não encontrado.");

    if (order.status === "paid") return paidResult();
    if (!order.external_id) return { status: "pending" as const, downloadUrl: null };

    const { getTransaction } = await import("./syncpay.server");
    const tx = await getTransaction(order.external_id);

    if (tx.status === "completed") {
      await orders
        .update({ status: "paid", paid_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return paidResult();
    }
    if (tx.status === "failed" || tx.status === "refunded") {
      await orders
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return { status: "failed" as const, downloadUrl: null };
    }
    return { status: "pending" as const, downloadUrl: null };
  });
