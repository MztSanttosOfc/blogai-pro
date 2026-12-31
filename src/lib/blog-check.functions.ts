import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BlogCheckInput, analyzeBlogForUser } from "./blog-check.server";

export type { BlogCheckItem } from "./blog-check.server";

/** Auditoria SEO do blog (Premium). Núcleo em blog-check.server.ts. */
export const analyzeBlog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => BlogCheckInput.parse(input))
  .handler(async ({ data, context }) => analyzeBlogForUser(context.supabase, context.userId, data));
