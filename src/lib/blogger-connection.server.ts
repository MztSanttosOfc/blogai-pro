// Núcleo da conexão Blogger (web + API v1 do app): OAuth com state
// assinado de uso único, listar/selecionar/desconectar e publicar
// artigo/página. Tokens Google vivem só em public.blogger_connections
// (service-role); nenhuma função daqui devolve token ao cliente.
import {
  buildAuthUrl,
  createBloggerPage,
  createBloggerPost,
  exchangeCodeForTokens,
  fetchGoogleEmail,
  fetchUserBlogs,
  getValidBloggerToken,
  hasDirectGoogleOAuthCredentials,
  isBloggerConfigured,
  validateGoogleProviderToken,
  markdownToHtml,
  revokeGoogleToken,
  updateBloggerPage,
  updateBloggerPost,
  type BloggerBlog,
} from "./blogger.server";
import {
  BLOGGER_STATE_TTL_SECONDS,
  bloggerDeepLink,
  newOAuthNonce,
  signBloggerOAuthState,
  verifyBloggerOAuthState,
  type BloggerReturnTo,
} from "./blogger-oauth-state";
import { findOwnedBlog } from "./content-api.shared";
import { PAGE_TITLES, type SitePageType } from "./pages.shared";
import { createNotification } from "./pro-1-3.server";

export class BloggerFlowError extends Error {
  readonly code:
    | "blogger_not_configured"
    | "blogger_reconnect_required"
    | "blogger_not_connected"
    | "blogger_no_blog_selected"
    | "blogger_blog_not_owned"
    | "blogger_state_invalid"
    | "blogger_publish_failed"
    | "not_found";
  readonly status: number;
  constructor(code: BloggerFlowError["code"], message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// blogger_oauth_states é mais nova que os tipos gerados do Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function oauthStatesTable(): Promise<any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((await admin()) as any).from("blogger_oauth_states");
}

function stateSecret(): string {
  // Segredo dedicado opcional; sem ele, deriva do client secret do Google
  // (já existente no servidor) — nenhum segredo novo é exigido no deploy.
  const secret = process.env.BLOGGER_OAUTH_STATE_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) {
    throw new BloggerFlowError(
      "blogger_reconnect_required",
      "Use o botão Conectar conta Google para autorizar o Blogger.",
      409,
    );
  }
  return secret;
}

/** redirect_uri fixo https já cadastrado no Google (mesmo da web). */
export function bloggerRedirectUri(origin: string): string {
  return `${origin.replace(/\/$/, "")}/blogger/callback`;
}

export async function createBloggerAuthUrl(
  userId: string,
  origin: string,
  returnTo: BloggerReturnTo,
): Promise<{ url: string; expires_at: string }> {
  if (!hasDirectGoogleOAuthCredentials()) {
    // Fluxo atual: Supabase Auth Google entrega provider_token ao app/web,
    // que envia ao backend em /blogger/connect-provider. Este endpoint
    // legado só funciona quando o segredo direto também está no Worker.
    throw new BloggerFlowError(
      "blogger_reconnect_required",
      "Use o botão Conectar conta Google para autorizar o Blogger.",
      409,
    );
  }
  const nonce = newOAuthNonce();
  const exp = Math.floor(Date.now() / 1000) + BLOGGER_STATE_TTL_SECONDS;
  const state = await signBloggerOAuthState(stateSecret(), {
    v: 1,
    uid: userId,
    rt: returnTo,
    exp,
    nonce,
  });
  const table = await oauthStatesTable();
  const { error } = await table.insert({
    nonce,
    user_id: userId,
    return_to: returnTo,
    expires_at: new Date(exp * 1000).toISOString(),
  });
  if (error) {
    console.error("[blogger] oauth state insert failed", error.message);
    throw new BloggerFlowError(
      "blogger_not_configured",
      "Não foi possível iniciar a conexão com o Google. Tente novamente.",
      503,
    );
  }
  return {
    url: buildAuthUrl(bloggerRedirectUri(origin), state),
    expires_at: new Date(exp * 1000).toISOString(),
  };
}

export interface BloggerConnectResult {
  email: string | null;
  blogs: BloggerBlog[];
  selectedBlogId: string | null;
  selectedBlogName: string | null;
}

/** Troca o code, grava tokens (preserva refresh/seleção) e lista blogs. */
export async function connectBloggerWithCode(
  userId: string,
  code: string,
  redirectUri: string,
): Promise<BloggerConnectResult> {
  const tokens = await exchangeCodeForTokens(code, redirectUri);
  const email = await fetchGoogleEmail(tokens.access_token);
  const blogs = await fetchUserBlogs(tokens.access_token);
  const expiry = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
  const supabaseAdmin = await admin();

  const { data: existing } = await supabaseAdmin
    .from("blogger_connections")
    .select("selected_blog_id, refresh_token")
    .eq("user_id", userId)
    .maybeSingle();

  let selectedBlogId = existing?.selected_blog_id ?? null;
  let selectedBlogName: string | null = null;
  if (selectedBlogId) {
    const match = blogs.find((b) => b.id === selectedBlogId);
    selectedBlogId = match ? match.id : null;
    selectedBlogName = match ? match.name : null;
  }
  if (!selectedBlogId && blogs.length === 1) {
    selectedBlogId = blogs[0].id;
    selectedBlogName = blogs[0].name;
  }

  const { error } = await supabaseAdmin.from("blogger_connections").upsert(
    {
      user_id: userId,
      google_email: email,
      access_token: tokens.access_token,
      // Google só devolve refresh_token no primeiro consentimento.
      refresh_token: tokens.refresh_token ?? existing?.refresh_token ?? null,
      token_expires_at: expiry,
      selected_blog_id: selectedBlogId,
      selected_blog_name: selectedBlogName,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error("Não foi possível salvar a conexão com o Blogger.");
  return { email, blogs, selectedBlogId, selectedBlogName };
}

/**
 * Conecta usando provider_token/provider_refresh_token do Supabase Auth.
 * O backend valida o token no Google (audiência + escopos), lista blogs e
 * guarda os tokens somente no servidor. A sessão da ferramenta não muda:
 * quem chama já está autenticado e o userId vem do JWT atual.
 */
export async function connectBloggerWithProviderTokens(
  userId: string,
  input: { accessToken: string; refreshToken?: string | null },
): Promise<BloggerConnectResult & { tokenExpiresAt: string; hasRefreshToken: boolean }> {
  const validated = await validateGoogleProviderToken(input.accessToken);
  const email = validated.email ?? (await fetchGoogleEmail(input.accessToken));
  const blogs = await fetchUserBlogs(input.accessToken);
  const expiry = new Date(Date.now() + validated.expiresInSeconds * 1000).toISOString();
  const supabaseAdmin = await admin();

  const { data: existing } = await supabaseAdmin
    .from("blogger_connections")
    .select("selected_blog_id, refresh_token, google_email")
    .eq("user_id", userId)
    .maybeSingle();

  let selectedBlogId = existing?.selected_blog_id ?? null;
  let selectedBlogName: string | null = null;
  if (selectedBlogId) {
    const match = blogs.find((b) => b.id === selectedBlogId);
    selectedBlogId = match ? match.id : null;
    selectedBlogName = match ? match.name : null;
  }
  if (!selectedBlogId && blogs.length === 1) {
    selectedBlogId = blogs[0].id;
    selectedBlogName = blogs[0].name;
  }

  const refreshToken =
    input.refreshToken ||
    (existing?.google_email && email && existing.google_email === email
      ? existing.refresh_token
      : null);

  const { error } = await supabaseAdmin.from("blogger_connections").upsert(
    {
      user_id: userId,
      google_email: email,
      access_token: input.accessToken,
      refresh_token: refreshToken,
      token_expires_at: expiry,
      selected_blog_id: selectedBlogId,
      selected_blog_name: selectedBlogName,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error("Não foi possível salvar a conexão com o Blogger.");
  return {
    email,
    blogs,
    selectedBlogId,
    selectedBlogName,
    tokenExpiresAt: expiry,
    hasRefreshToken: Boolean(refreshToken),
  };
}

/**
 * Callback OAuth do fluxo assinado (mobile/web API): valida assinatura,
 * expiração e consome o nonce uma única vez antes de trocar o code.
 */
export async function completeBloggerOAuthCallback(input: {
  code: string;
  state: string;
  origin: string;
}): Promise<{ returnTo: BloggerReturnTo; deepLink: string; result: BloggerConnectResult }> {
  const verified = await verifyBloggerOAuthState(stateSecret(), input.state);
  if (!verified.ok) {
    throw new BloggerFlowError(
      "blogger_state_invalid",
      verified.reason === "expired"
        ? "O link de conexão expirou. Volte ao app e tente conectar novamente."
        : "Falha na verificação de segurança. Tente conectar novamente.",
      400,
    );
  }
  const { payload } = verified;
  const table = await oauthStatesTable();
  // Consumo atômico: só a primeira chamada com este nonce prossegue.
  const { data: consumed, error } = await table
    .update({ used_at: new Date().toISOString() })
    .eq("nonce", payload.nonce)
    .eq("user_id", payload.uid)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("nonce");
  if (error || !consumed?.length) {
    throw new BloggerFlowError(
      "blogger_state_invalid",
      "Este link de conexão já foi usado ou expirou. Tente conectar novamente.",
      400,
    );
  }
  const result = await connectBloggerWithCode(
    payload.uid,
    input.code,
    bloggerRedirectUri(input.origin),
  );
  return { returnTo: payload.rt, deepLink: bloggerDeepLink("connected"), result };
}

export async function getBloggerConnectionStatus(userId: string) {
  const supabaseAdmin = await admin();
  const { data } = await supabaseAdmin
    .from("blogger_connections")
    .select(
      "created_at, google_email, selected_blog_id, selected_blog_name, token_expires_at, refresh_token, updated_at",
    )
    .eq("user_id", userId)
    .maybeSingle();
  return {
    configured: isBloggerConfigured(),
    connected: !!data,
    google_email: data?.google_email ?? null,
    selected_blog_id: data?.selected_blog_id ?? null,
    selected_blog_name: data?.selected_blog_name ?? null,
    connected_at: data?.created_at ?? null,
    updated_at: data?.updated_at ?? null,
    token_expires_at: data?.token_expires_at ?? null,
    has_refresh_token: Boolean(data?.refresh_token),
    direct_oauth_configured: hasDirectGoogleOAuthCredentials(),
    // Sessão expirada só pede reconexão quando a renovação silenciosa é
    // impossível: sem refresh_token guardado ou sem o segredo do cliente
    // Google no Worker (GOOGLE_CLIENT_SECRET). Com os dois, o servidor
    // renova sozinho ao publicar e a tela não deve assustar o usuário.
    reconnect_required: Boolean(
      data &&
      data.token_expires_at &&
      new Date(data.token_expires_at).getTime() <= Date.now() + 60_000 &&
      !(data.refresh_token && hasDirectGoogleOAuthCredentials()),
    ),
  };
}

async function requireConnection(userId: string) {
  const supabaseAdmin = await admin();
  const { data } = await supabaseAdmin
    .from("blogger_connections")
    .select("selected_blog_id, selected_blog_name, google_email")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) {
    throw new BloggerFlowError(
      "blogger_not_connected",
      "Conta do Blogger não conectada. Conecte sua conta Google primeiro.",
      409,
    );
  }
  return data;
}

export async function listBloggerBlogsForUser(userId: string) {
  const conn = await requireConnection(userId);
  const token = await getValidBloggerToken(userId);
  const blogs = await fetchUserBlogs(token);
  return {
    blogs,
    selected_blog_id: conn.selected_blog_id ?? null,
    selected_blog_name: conn.selected_blog_name ?? null,
  };
}

/** Seleciona o blog destino validando que ele pertence à conta conectada. */
export async function selectBloggerBlogForUser(userId: string, blogId: string) {
  await requireConnection(userId);
  const token = await getValidBloggerToken(userId);
  const blogs = await fetchUserBlogs(token);
  const blog = findOwnedBlog(blogs, blogId);
  if (!blog) {
    throw new BloggerFlowError(
      "blogger_blog_not_owned",
      "Este blog não pertence à conta Google conectada.",
      403,
    );
  }
  const supabaseAdmin = await admin();
  const { error } = await supabaseAdmin
    .from("blogger_connections")
    .update({ selected_blog_id: blog.id, selected_blog_name: blog.name })
    .eq("user_id", userId);
  if (error) throw new Error("Não foi possível selecionar o blog.");
  return { selected_blog_id: blog.id, selected_blog_name: blog.name, blog_url: blog.url };
}

export async function disconnectBloggerForUser(userId: string) {
  const supabaseAdmin = await admin();
  const { data: conn } = await supabaseAdmin
    .from("blogger_connections")
    .select("access_token, refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (conn?.refresh_token) await revokeGoogleToken(conn.refresh_token);
  else if (conn?.access_token) await revokeGoogleToken(conn.access_token);
  const { error } = await supabaseAdmin.from("blogger_connections").delete().eq("user_id", userId);
  if (error) throw new Error("Não foi possível desconectar a conta.");
  return { disconnected: true, was_connected: !!conn };
}

async function requireSelectedBlog(userId: string) {
  const conn = await requireConnection(userId);
  if (!conn.selected_blog_id) {
    throw new BloggerFlowError(
      "blogger_no_blog_selected",
      "Selecione um blog de destino antes de publicar.",
      409,
    );
  }
  return conn;
}

export interface PublishResult {
  url: string;
  blogger_post_id: string;
  blog_id: string;
  blog_name: string | null;
  action: "created" | "updated";
  status: "published";
}

/** Publica ou atualiza o artigo do dono no blog selecionado. */
export async function publishArticleToBloggerForUser(
  userId: string,
  articleId: string,
): Promise<PublishResult> {
  const supabaseAdmin = await admin();
  const { data: article, error: articleError } = await supabaseAdmin
    .from("articles")
    .select("id, title, content, tags, keyword, blogger_post_id")
    .eq("id", articleId)
    .eq("user_id", userId)
    .maybeSingle();
  if (articleError || !article) {
    throw new BloggerFlowError("not_found", "Artigo não encontrado.", 404);
  }
  const conn = await requireSelectedBlog(userId);
  const token = await getValidBloggerToken(userId);
  const html = markdownToHtml(article.content || "");
  const title = article.title || article.keyword || "Sem título";
  const labels = Array.isArray(article.tags) ? (article.tags as string[]) : [];

  let post: { id: string; url: string };
  let action: PublishResult["action"];
  try {
    if (article.blogger_post_id) {
      post = await updateBloggerPost(
        token,
        conn.selected_blog_id!,
        article.blogger_post_id,
        title,
        html,
        labels,
      );
      action = "updated";
    } else {
      post = await createBloggerPost(token, conn.selected_blog_id!, title, html, labels);
      action = "created";
    }
  } catch (err) {
    throw new BloggerFlowError(
      "blogger_publish_failed",
      err instanceof Error ? err.message : "Falha ao publicar no Blogger.",
      502,
    );
  }

  const { error: updateError } = await supabaseAdmin
    .from("articles")
    .update({ status: "published", blogger_post_id: post.id, blogger_post_url: post.url })
    .eq("id", articleId)
    .eq("user_id", userId);
  if (updateError) {
    throw new BloggerFlowError(
      "blogger_publish_failed",
      "Publicado no Blogger, mas falha ao atualizar o status do artigo.",
      502,
    );
  }
  await createNotification(userId,{type:"article_published",title:"Artigo publicado",body:title,deepLink:`blogaipro://article/${articleId}`,dedupeKey:`publish:${articleId}:${post.id}`});
  return {
    url: post.url,
    blogger_post_id: post.id,
    blog_id: conn.selected_blog_id!,
    blog_name: conn.selected_blog_name ?? null,
    action,
    status: "published",
  };
}

/** Publica ou atualiza a página institucional do dono no blog selecionado. */
export async function publishPageToBloggerForUser(
  userId: string,
  type: SitePageType,
): Promise<PublishResult & { type: SitePageType }> {
  const supabaseAdmin = await admin();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: page } = await (supabaseAdmin as any)
    .from("site_pages")
    .select("*")
    .eq("user_id", userId)
    .eq("type", type)
    .maybeSingle();
  if (!page) {
    throw new BloggerFlowError("not_found", "Página não encontrada. Gere a página primeiro.", 404);
  }
  const conn = await requireSelectedBlog(userId);
  const token = await getValidBloggerToken(userId);
  const html = markdownToHtml(page.content || "");
  const title = page.title || PAGE_TITLES[type];

  let published: { id: string; url: string };
  let action: PublishResult["action"];
  try {
    if (page.blogger_post_id) {
      published = await updateBloggerPage(
        token,
        conn.selected_blog_id!,
        page.blogger_post_id,
        title,
        html,
      );
      action = "updated";
    } else {
      published = await createBloggerPage(token, conn.selected_blog_id!, title, html);
      action = "created";
    }
  } catch (err) {
    throw new BloggerFlowError(
      "blogger_publish_failed",
      err instanceof Error ? err.message : "Falha ao publicar a página no Blogger.",
      502,
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabaseAdmin as any)
    .from("site_pages")
    .update({
      status: "published",
      blogger_post_id: published.id,
      blogger_post_url: published.url,
    })
    .eq("user_id", userId)
    .eq("type", type);
  if (updateError) {
    throw new BloggerFlowError(
      "blogger_publish_failed",
      "Publicado no Blogger, mas falha ao atualizar o status da página.",
      502,
    );
  }
  return {
    type,
    url: published.url,
    blogger_post_id: published.id,
    blog_id: conn.selected_blog_id!,
    blog_name: conn.selected_blog_name ?? null,
    action,
    status: "published",
  };
}
