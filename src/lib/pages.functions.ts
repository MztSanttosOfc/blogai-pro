import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateSitePageFor, listSitePagesFor, loadSiteSettingsFor } from "./pages.server";
import { ADSENSE_KIT, PAGE_TITLES, type SitePageType } from "./pages.shared";

export { ADSENSE_KIT, PAGE_TITLES, PAGE_TYPES } from "./pages.shared";
export type { SitePageType } from "./pages.shared";

/** Read the current site settings. */
export const getSiteSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return { settings: await loadSiteSettingsFor(context.userId) };
  });

/** Save the site settings used to personalize generated pages. */
export const saveSiteSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        blog_name: z.string().trim().max(160).default(""),
        owner_name: z.string().trim().max(160).default(""),
        contact_email: z.string().trim().max(160).default(""),
        domain: z.string().trim().max(200).default(""),
        niche: z.string().trim().max(200).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabaseAdmin as any)
      .from("site_settings")
      .upsert({ user_id: context.userId, ...data }, { onConflict: "user_id" });
    if (error) {
      console.error("[pages:settings-save-error]", error);
      throw new Error("Não foi possível salvar as configurações.");
    }
    return { ok: true };
  });

/** List all of the user's generated pages. */
export const listSitePages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return { pages: await listSitePagesFor(context.supabase, context.userId) };
  });

/** Generate (or regenerate) a single page via AI. */
export const generateSitePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        type: z.enum(["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await generateSitePageFor(
      context.supabase,
      context.userId,
      data.type as SitePageType,
    );
    return { page };
  });

/** Generate the full AdSense kit (Sobre, Contato, Privacidade, Termos). */
export const generateAdsenseKit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const pages = [];
    for (const type of ADSENSE_KIT) {
      pages.push(await generateSitePageFor(context.supabase, context.userId, type));
    }
    return { pages };
  });

/** Save manual edits to a page (from the visual editor). */
export const saveSitePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        type: z.enum(["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"]),
        title: z.string().trim().min(1).max(200),
        content: z.string().max(60000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: page, error } = await (supabaseAdmin as any)
      .from("site_pages")
      .upsert(
        { user_id: context.userId, type: data.type, title: data.title, content: data.content },
        { onConflict: "user_id,type" },
      )
      .select()
      .single();
    if (error) {
      console.error("[pages:save-error]", error);
      throw new Error("Não foi possível salvar a página.");
    }
    return { page };
  });

/** Delete a page. */
export const deleteSitePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        type: z.enum(["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabaseAdmin as any)
      .from("site_pages")
      .delete()
      .eq("user_id", context.userId)
      .eq("type", data.type);
    if (error) throw new Error("Não foi possível excluir a página.");
    return { ok: true };
  });

/** Publish (or update) a page directly to the user's selected Blogger blog. */
export const publishSitePageToBlogger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        type: z.enum(["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getValidBloggerToken, createBloggerPage, updateBloggerPage, markdownToHtml } =
      await import("./blogger.server");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: page } = await (supabaseAdmin as any)
      .from("site_pages")
      .select("*")
      .eq("user_id", userId)
      .eq("type", data.type)
      .maybeSingle();
    if (!page) throw new Error("Página não encontrada. Gere a página primeiro.");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: conn } = await (supabaseAdmin as any)
      .from("blogger_connections")
      .select("selected_blog_id, selected_blog_name")
      .eq("user_id", userId)
      .maybeSingle();
    if (!conn?.selected_blog_id) {
      throw new Error("Selecione um blog de destino na aba Blogger antes de publicar.");
    }

    const token = await getValidBloggerToken(userId);
    const html = markdownToHtml(page.content || "");
    const title = page.title || PAGE_TITLES[data.type as SitePageType];

    const published = page.blogger_post_id
      ? await updateBloggerPage(token, conn.selected_blog_id, page.blogger_post_id, title, html)
      : await createBloggerPage(token, conn.selected_blog_id, title, html);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabaseAdmin as any)
      .from("site_pages")
      .update({
        status: "published",
        blogger_post_id: published.id,
        blogger_post_url: published.url,
      })
      .eq("user_id", userId)
      .eq("type", data.type);

    return { url: published.url, blogName: conn.selected_blog_name };
  });
