// Fonte única da geração de páginas institucionais (app + API/plugin).
// Toda leitura/escrita filtra por user_id; o client pode ser service-role.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

import { PAGE_TITLES, type SitePageType } from "./pages.shared";
import {
  GEMINI_CHAT_COMPLETIONS_URL,
  geminiTextModel,
  getGeminiApiKey,
} from "./gemini.server";


export interface SiteSettings {
  blog_name: string;
  owner_name: string;
  contact_email: string;
  domain: string;
  niche: string;
}

const EMPTY_SETTINGS: SiteSettings = {
  blog_name: "",
  owner_name: "",
  contact_email: "",
  domain: "",
  niche: "",
};

/** Build the personalization context block injected into every prompt. */
function settingsBlock(s: SiteSettings): string {
  const lines: string[] = [];
  lines.push(
    `- Nome do blog/site: ${s.blog_name || "(não informado — use um nome genérico como 'nosso site')"}`,
  );
  lines.push(`- Proprietário/Responsável: ${s.owner_name || "(não informado)"}`);
  lines.push(
    `- E-mail de contato: ${s.contact_email || "(não informado — peça que o leitor entre em contato pelo formulário)"}`,
  );
  lines.push(`- Domínio: ${s.domain || "(não informado)"}`);
  lines.push(`- Nicho/Assunto: ${s.niche || "(não informado — conteúdo geral)"}`);
  return lines.join("\n");
}

function promptForType(
  type: SitePageType,
  s: SiteSettings,
  smartCtx: string,
  customLinks: { label: string; url: string }[],
): string {
  const linksBlock = customLinks.length
    ? `\n[Links personalizados do autor — inclua-os naturalmente quando fizer sentido ` +
      `(rodapé, seção "saiba mais", CTA). Formate em Markdown [texto](URL):\n` +
      customLinks.map((l) => `  - ${l.label}: ${l.url}`).join("\n") +
      `\nNunca invente URLs; use apenas as listadas.]\n`
    : "";
  const base =
    `Você é um redator jurídico e de conteúdo especializado em blogs que buscam aprovação no Google AdSense. ` +
    `Escreva em português do Brasil, com tom profissional, claro e confiável. ` +
    `Use Markdown: títulos com ## e ###, parágrafos e listas quando fizer sentido. ` +
    `NÃO inclua o título principal da página (ele já existe). NÃO use blocos de código. ` +
    `Use a data atual quando precisar citar "última atualização". ` +
    `Dados do site para personalização:\n${settingsBlock(s)}\n` +
    smartCtx +
    linksBlock +
    `\n`;

  switch (type) {
    case "sobre":
      return (
        base +
        `Crie uma página "Sobre Nós" envolvente e profissional (350-550 palavras) que apresente o site, ` +
        `sua missão, os valores, o tipo de conteúdo publicado e quem está por trás do projeto. ` +
        `Transmita autoridade e confiança (E-E-A-T), essencial para aprovação no AdSense.`
      );
    case "contato":
      return (
        base +
        `Crie uma página "Contato" profissional que explique como os leitores e anunciantes podem entrar em contato. ` +
        `Inclua o e-mail de contato (se informado), oriente sobre tempo de resposta e mencione parcerias/publicidade. ` +
        `Adicione uma seção curta convidando ao contato. Não invente telefone ou endereço físico.`
      );
    case "privacidade":
      return (
        base +
        `Crie uma "Política de Privacidade" completa e compatível com a LGPD (Lei 13.709/2018) e com as políticas do Google. ` +
        `Cubra: dados coletados, cookies, Google AdSense e cookies DART, anúncios de terceiros, ` +
        `Google Analytics, direitos do titular dos dados, segurança, links externos, consentimento e como entrar em contato. ` +
        `Estruture com seções (##) bem organizadas. Conteúdo pronto para aprovação no AdSense.`
      );
    case "termos":
      return (
        base +
        `Crie "Termos de Uso" abrangentes e profissionais cobrindo: aceitação dos termos, uso do conteúdo, ` +
        `propriedade intelectual e direitos autorais, conduta do usuário, isenção de responsabilidade, ` +
        `links de terceiros, alterações nos termos e legislação aplicável (Brasil). Estruture com seções (##).`
      );
    case "disclaimer":
      return (
        base +
        `Crie um "Aviso Legal (Disclaimer)" profissional informando que o conteúdo é apenas informativo e educativo, ` +
        `isentando o site de responsabilidade por decisões tomadas com base nele, abordando links de afiliados/publicidade, ` +
        `precisão das informações e fontes externas. Estruture com seções (##).`
      );
    case "cookies":
      return (
        base +
        `Crie uma "Política de Cookies" compatível com a LGPD e com as políticas do Google. ` +
        `Explique o que são cookies, os tipos usados (essenciais, desempenho, publicidade), o uso por Google AdSense e parceiros, ` +
        `como gerenciar/desativar cookies no navegador e o consentimento. Estruture com seções (##).`
      );
  }
}

/** Call the Gemini API and return the generated Markdown content. */
export async function generateSitePageContent(
  type: SitePageType,
  s: SiteSettings,
  smartCtx: string,
  customLinks: { label: string; url: string }[],
  attempt = 0,
): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error("Serviço de IA indisponível no momento.");

  let response: Response;
  try {
    response = await fetch(GEMINI_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: geminiTextModel(),
        messages: [
          {
            role: "system",
            content:
              "Você gera páginas institucionais e legais para blogs, em Markdown, prontas para o Google AdSense.",
          },
          { role: "user", content: promptForType(type, s, smartCtx, customLinks) },
        ],
        max_tokens: 4000,
        temperature: 0.6,
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (err) {
    console.error("[pages-ai:network-error]", err);
    throw new Error("Falha de conexão com o serviço de IA. Tente novamente.");
  }

  if (response.status === 429) {
    throw new Error("Limite de requisições atingido. Tente novamente em alguns instantes.");
  }
  if (response.status === 402) {
    throw new Error("Limite ou créditos da API do Gemini esgotados. Verifique a conta do Google AI Studio.");
  }
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("[pages-ai:gemini-error]", { status: response.status, errText });
    if ((response.status >= 500 || response.status === 429) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      return generateSitePageContent(type, s, smartCtx, customLinks, attempt + 1);
    }
    throw new Error("Falha ao gerar a página. Tente novamente.");
  }

  const completion = await response.json();
  const rawContent = completion?.choices?.[0]?.message?.content;
  let raw: string = Array.isArray(rawContent)
    ? rawContent.map((c: { text?: string }) => c?.text ?? "").join("")
    : (rawContent ?? "");
  raw = raw.trim();
  const fenced = raw.match(/^```[a-zA-Z]*\s*([\s\S]*?)```$/);
  if (fenced) raw = fenced[1].trim();
  if (!raw) {
    if (attempt < 2) return generateSitePageContent(type, s, smartCtx, customLinks, attempt + 1);
    throw new Error("A IA não retornou conteúdo. Tente novamente.");
  }
  return raw;
}

export async function loadSiteSettingsFor(userId: string): Promise<SiteSettings> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabaseAdmin as any)
    .from("site_settings")
    .select("blog_name, owner_name, contact_email, domain, niche")
    .eq("user_id", userId)
    .maybeSingle();
  return { ...EMPTY_SETTINGS, ...(data ?? {}) };
}

/**
 * v1.1 — Carrega o Perfil Inteligente (fonte única) e usa seus valores para
 * complementar dados ausentes em `site_settings`. site_settings continua sendo
 * respeitado (compatibilidade v1.0) — apenas os campos vazios recebem fallback
 * do Perfil Inteligente. Também retorna o bloco de contexto pronto para prompt
 * e os links personalizados que a IA deve utilizar.
 */
export async function loadPageGenerationContext(
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >,
  userId: string,
): Promise<{
  settings: SiteSettings;
  smartCtx: string;
  customLinks: { label: string; url: string }[];
}> {
  const settings = await loadSiteSettingsFor(userId);
  try {
    const { loadSmartProfile, buildSmartProfilePromptContext } =
      await import("./smart-profile.server");
    const smart = await loadSmartProfile(supabase, userId);
    const merged: SiteSettings = {
      blog_name: settings.blog_name || smart.blogger.niche || "",
      owner_name:
        settings.owner_name || smart.personal.author_name || smart.personal.full_name || "",
      contact_email: settings.contact_email || smart.contacts.email || "",
      domain: settings.domain || smart.blogger.main_url || smart.contacts.website || "",
      niche: settings.niche || smart.blogger.niche || "",
    };
    const smartCtx = buildSmartProfilePromptContext(smart, "page");
    const customLinks = (smart.default_links ?? [])
      .filter((l) => l?.label && l?.url)
      .slice(0, 20)
      .map((l) => ({ label: l.label, url: l.url }));
    return { settings: merged, smartCtx, customLinks };
  } catch (e) {
    console.warn("[pages-ai:smart-profile-skip]", e);
    return { settings, smartCtx: "", customLinks: [] };
  }
}

/** Upsert one generated page and return the saved row. */
export async function upsertSitePageFor(userId: string, type: SitePageType, content: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabaseAdmin as any)
    .from("site_pages")
    .upsert(
      { user_id: userId, type, title: PAGE_TITLES[type], content, status: "draft" },
      { onConflict: "user_id,type" },
    )
    .select()
    .single();
  if (error) {
    console.error("[pages:upsert-error]", error);
    throw new Error("Não foi possível salvar a página gerada.");
  }
  return data;
}


export interface SitePageOverrides {
  blog_name?: string;
  owner_name?: string;
  contact_email?: string;
  domain?: string;
  niche?: string;
}

/** Lista as páginas do usuário (mais recentes primeiro). */
export async function listSitePagesFor(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase
    .from("site_pages")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar as páginas.");
  return data ?? [];
}

/**
 * Gera (ou regenera) uma página e salva como rascunho do usuário.
 * `overrides` permite ao plugin WordPress informar nome/domínio/e-mail do
 * site atual sem depender das configurações salvas do Blogger.
 */
export async function generateSitePageFor(
  supabase: SupabaseClient<Database>,
  userId: string,
  type: SitePageType,
  overrides: SitePageOverrides = {},
) {
  const { settings, smartCtx, customLinks } = await loadPageGenerationContext(supabase, userId);
  const merged: SiteSettings = {
    blog_name: overrides.blog_name?.trim() || settings.blog_name,
    owner_name: overrides.owner_name?.trim() || settings.owner_name,
    contact_email: overrides.contact_email?.trim() || settings.contact_email,
    domain: overrides.domain?.trim() || settings.domain,
    niche: overrides.niche?.trim() || settings.niche,
  };
  const content = await generateSitePageContent(type, merged, smartCtx, customLinks);
  return upsertSitePageFor(userId, type, content);
}
