import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AnalyzeInput, analyzeTopicForUser } from "./articles-analyze.server";

export type { TopicAnalysis } from "./articles-analyze.server";

/**
 * Smart-mode SEO analysis: given just a topic, the AI proposes a full content
 * strategy (keywords, intent, audience, structure, FAQ, slug, etc.).
 */
export const analyzeTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AnalyzeInput.parse(input))
  .handler(async ({ data }) => analyzeTopicForUser(data));

export const generateArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(async (input: unknown) => {
    const { GenerateInput } = await import("./articles-generate.server");
    return GenerateInput.parse(input);
  })
  .handler(async ({ data, context }) => {
    const { generateArticleForUser } = await import("./articles-generate.server");
    return generateArticleForUser(context.supabase, context.userId, data);
  });
