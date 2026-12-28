// GET  /api/v1/pages — lista páginas institucionais do usuário.
// POST /api/v1/pages — gera página(s) com IA: { type } ou { types: [...] }
//      ou { kit: true } (Sobre, Contato, Privacidade, Termos).
//      Aceita dados do site (blog_name, domain/site_url, contact_email,
//      owner_name, niche) para o plugin WordPress personalizar o texto.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { corsPreflight, jsonOk } from "@/lib/api/v1/envelope";
import { ApiError } from "@/lib/api/v1/errors";
import { withAuth } from "@/lib/api/v1/_middleware";
import { generateSitePageFor, listSitePagesFor } from "@/lib/pages.server";
import { ADSENSE_KIT, type SitePageType } from "@/lib/pages.shared";

const PageType = z.enum(["sobre", "contato", "privacidade", "termos", "disclaimer", "cookies"]);

const GenerateSchema = z.object({
  type: PageType.optional(),
  types: z.array(PageType).min(1).max(6).optional(),
  kit: z.boolean().optional(),
  blog_name: z.string().trim().max(160).optional(),
  owner_name: z.string().trim().max(160).optional(),
  contact_email: z.string().trim().max(160).optional(),
  domain: z.string().trim().max(300).optional(),
  site_url: z.string().trim().max(300).optional(),
  niche: z.string().trim().max(200).optional(),
});

export const Route = createFileRoute("/api/v1/pages/")({
  server: {
    handlers: {
      OPTIONS: () => corsPreflight(),
      GET: withAuth(
        async ({ ctx, requestId }) => {
          const pages = await listSitePagesFor(ctx.supabase, ctx.userId);
          return jsonOk(pages, { requestId });
        },
        { scope: "pages:read" },
      ),
      POST: withAuth(
        async ({ ctx, request, requestId }) => {
          let raw: unknown;
          try {
            raw = await request.json();
          } catch {
            throw new ApiError("invalid_body", "Corpo JSON inválido.", 400);
          }
          const parsed = GenerateSchema.safeParse(raw);
          if (!parsed.success) {
            throw new ApiError(
              "validation_error",
              "Informe type (sobre, contato, privacidade, termos, disclaimer ou cookies), types ou kit: true.",
              422,
              parsed.error.issues.map((i) => ({
                field: i.path.join(".") || undefined,
                message: i.message,
              })),
            );
          }
          const types: SitePageType[] = parsed.data.kit
            ? [...ADSENSE_KIT]
            : parsed.data.types
              ? [...new Set(parsed.data.types)]
              : parsed.data.type
                ? [parsed.data.type]
                : [];
          if (types.length === 0) {
            throw new ApiError(
              "validation_error",
              "Informe type, types ou kit: true para gerar páginas.",
              422,
            );
          }
          const overrides = {
            blog_name: parsed.data.blog_name,
            owner_name: parsed.data.owner_name,
            contact_email: parsed.data.contact_email,
            domain: parsed.data.domain ?? parsed.data.site_url,
            niche: parsed.data.niche,
          };
          try {
            const pages = [];
            for (const type of types) {
              pages.push(await generateSitePageFor(ctx.supabase, ctx.userId, type, overrides));
            }
            return jsonOk(types.length === 1 ? pages[0] : pages, { requestId, status: 201 });
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Falha ao gerar a página.";
            if (/Limite de requisições/i.test(msg)) throw new ApiError("ai_rate_limited", msg, 429);
            if (/indisponível|esgotados|conexão/i.test(msg))
              throw new ApiError("ai_unavailable", msg, 503);
            throw new ApiError("ai_unavailable", msg, 502);
          }
        },
        { scope: "pages:write" },
      ),
    },
  },
});
