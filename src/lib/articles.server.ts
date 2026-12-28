// Fonte única para operações CRUD de artigos.
// Usada tanto por createServerFn quanto pela API REST /api/v1/articles.
//
// P0 (isolamento): TODA função exige userId e filtra por user_id. Na API
// com API Key o client é service-role (ignora RLS), então este filtro é a
// única barreira entre usuários — nunca remova nem torne opcional.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SB = SupabaseClient<Database>;
type ArticleRow = Database["public"]["Tables"]["articles"]["Row"];
type ArticleUpdate = Database["public"]["Tables"]["articles"]["Update"];

export interface ArticleListItem {
  id: string;
  title: string;
  keyword: string;
  status: string;
  language: string | null;
  word_count: number | null;
  wordpress_post_id: number | null;
  wordpress_post_url: string | null;
  wordpress_status: string | null;
  created_at: string;
  updated_at: string;
}

export async function listArticlesFor(
  supabase: SB,
  userId: string,
  opts: { limit?: number; offset?: number; search?: string; status?: string } = {},
): Promise<{ items: ArticleListItem[]; total: number }> {
  const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
  const offset = Math.max(0, opts.offset ?? 0);
  let q = supabase
    .from("articles")
    .select(
      "id, title, keyword, status, language, word_count, wordpress_post_id, wordpress_post_url, wordpress_status, created_at, updated_at",
      { count: "exact" },
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (opts.status === "draft" || opts.status === "published") {
    q = q.eq("status", opts.status);
  }
  const search = (opts.search ?? "").replace(/[%_,()\\]/g, " ").trim();
  if (search) {
    q = q.or(`title.ilike.%${search}%,keyword.ilike.%${search}%`);
  }

  const { data, error, count } = await q.range(offset, offset + limit - 1);
  if (error) throw new Error("Não foi possível carregar os artigos.");
  return { items: (data ?? []) as ArticleListItem[], total: count ?? 0 };
}

export async function getArticleFor(supabase: SB, userId: string, id: string) {
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar o artigo.");
  return data;
}

/** Retorna false quando o artigo não existe ou não é do usuário. */
export async function deleteArticleFor(
  supabase: SB,
  userId: string,
  id: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("articles")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) throw new Error("Não foi possível excluir o artigo.");
  return (data ?? []).length > 0;
}

export interface ArticlePatch {
  title?: string;
  content?: string;
  meta_description?: string;
  keyword?: string;
  tags?: string[];
  status?: "draft" | "published";
}

export async function updateArticleFor(
  supabase: SB,
  userId: string,
  id: string,
  patch: ArticlePatch,
): Promise<ArticleRow | null> {
  const update: ArticleUpdate = { ...patch, updated_at: new Date().toISOString() };
  if (patch.content !== undefined) {
    update.word_count = patch.content.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  }
  const { data, error } = await supabase
    .from("articles")
    .update(update)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error("Não foi possível atualizar o artigo.");
  return data;
}

/** Duplica como rascunho novo, sem vínculos de publicação (Blogger/WP). */
export async function duplicateArticleFor(
  supabase: SB,
  userId: string,
  id: string,
): Promise<ArticleRow | null> {
  const original = await getArticleFor(supabase, userId, id);
  if (!original) return null;
  const { data, error } = await supabase
    .from("articles")
    .insert({
      user_id: userId,
      title: `${original.title} (cópia)`.slice(0, 300),
      keyword: original.keyword,
      content: original.content,
      meta_description: original.meta_description,
      headings: original.headings,
      faq: original.faq,
      tags: original.tags,
      images: original.images,
      language: original.language,
      tone: original.tone,
      word_count: original.word_count,
      status: "draft",
      blogger_post_id: null,
      blogger_post_url: null,
      wordpress_post_id: null,
      wordpress_post_url: null,
      wordpress_site_url: null,
      wordpress_status: null,
      wordpress_published_at: null,
      wordpress_synced_at: null,
    })
    .select("*")
    .single();
  if (error) throw new Error("Não foi possível duplicar o artigo.");
  return data;
}

export interface WordPressCallbackInput {
  wordpressPostId: number;
  wordpressPostUrl: string;
  siteUrl?: string | null;
  status: "publish" | "draft" | "pending" | "private" | "future" | "trash";
  publishedAt?: string | null;
}

/**
 * Callback do plugin após publicar/atualizar no WordPress. Idempotente:
 * repetir a mesma chamada regrava os mesmos valores. Status "publish"
 * marca o artigo como published na biblioteca; os demais só registram o
 * vínculo, sem rebaixar um artigo já publicado.
 */
export async function recordWordPressPublicationFor(
  supabase: SB,
  userId: string,
  id: string,
  input: WordPressCallbackInput,
): Promise<ArticleRow | null> {
  const existing = await getArticleFor(supabase, userId, id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const update: ArticleUpdate = {
    wordpress_post_id: input.wordpressPostId,
    wordpress_post_url: input.wordpressPostUrl,
    wordpress_site_url: input.siteUrl ?? existing.wordpress_site_url ?? null,
    wordpress_status: input.status,
    wordpress_synced_at: now,
    updated_at: now,
  };
  if (input.status === "publish") {
    update.status = "published";
    update.wordpress_published_at =
      input.publishedAt ?? existing.wordpress_published_at ?? now;
  }
  const { data, error } = await supabase
    .from("articles")
    .update(update)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error("Não foi possível registrar a publicação no WordPress.");
  return data;
}
