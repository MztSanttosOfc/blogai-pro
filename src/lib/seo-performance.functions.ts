import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SeoPerformanceInput, getBlogSeoPerformance } from "./seo-performance.server";

export type {
  SeoSeriesPoint,
  SeoTableRow,
  SeoTotals,
  SeoBlogOption,
  SeoDiagnosticStep,
  SeoReason,
  SeoPerformance,
} from "./seo-performance.server";

/**
 * Native Google Search Console dashboard data for the user's blogs.
 * Núcleo em seo-performance.server.ts (compartilhado com a API v1).
 */
export const getSeoPerformance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SeoPerformanceInput.parse(input))
  .handler(async ({ data, context }) => getBlogSeoPerformance(context.userId, data));
