import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildAuthUrl, type BloggerBlog } from "./blogger.server";
import {
  connectBloggerWithCode,
  connectBloggerWithProviderTokens,
  disconnectBloggerForUser,
  getBloggerConnectionStatus,
  listBloggerBlogsForUser,
  publishArticleToBloggerForUser,
  selectBloggerBlogForUser,
} from "./blogger-connection.server";

/** Build the Google OAuth consent URL to grant Blogger access (web). */
export const getBloggerAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        redirectUri: z.string().url().max(500),
        state: z.string().min(8).max(128),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    return { url: buildAuthUrl(data.redirectUri, data.state) };
  });

/** Exchange the OAuth code, store tokens, and load the user's blogs. */
export const connectBlogger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        code: z.string().min(10).max(2000),
        redirectUri: z.string().url().max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    connectBloggerWithCode(context.userId, data.code, data.redirectUri),
  );

/** Conecta com provider_token do Supabase Auth Google (web). */
export const connectBloggerProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        providerToken: z.string().trim().min(20).max(4096),
        providerRefreshToken: z.string().trim().min(10).max(4096).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    connectBloggerWithProviderTokens(context.userId, {
      accessToken: data.providerToken,
      refreshToken: data.providerRefreshToken ?? null,
    }),
  );

/** Returns the current Blogger connection status (no tokens exposed). */
export const getBloggerStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const status = await getBloggerConnectionStatus(context.userId);
    return {
      configured: status.configured,
      connected: status.connected,
      email: status.google_email,
      selectedBlogId: status.selected_blog_id,
      selectedBlogName: status.selected_blog_name,
      tokenExpiresAt: status.token_expires_at,
      reconnectRequired: status.reconnect_required,
    };
  });

/** List the connected user's blogs. */
export const listBloggerBlogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ blogs: BloggerBlog[] }> => {
    const { blogs } = await listBloggerBlogsForUser(context.userId);
    return { blogs };
  });

/** Choose the destination blog for publishing (validates ownership). */
export const selectBloggerBlog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        blogId: z.string().min(1).max(60),
        blogName: z.string().min(1).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await selectBloggerBlogForUser(context.userId, data.blogId);
    return { ok: true };
  });

/** Remove the Blogger connection (revokes Google token, best-effort). */
export const disconnectBlogger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await disconnectBloggerForUser(context.userId);
    return { ok: true };
  });

/** Publish (or update) a saved article on the user's selected Blogger blog. */
export const publishArticleToBlogger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ articleId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const result = await publishArticleToBloggerForUser(context.userId, data.articleId);
    return { url: result.url, postId: result.blogger_post_id, blogName: result.blog_name };
  });
