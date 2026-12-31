import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  GenerateClusterInput,
  generateClusterForUser,
  saveClusterFor,
  listClustersFor,
  deleteClusterFor,
  type StoredCluster,
} from "./clusters.server";

export type {
  ClusterSatellite,
  ClusterPillar,
  ClusterInternalLink,
  GeneratedCluster,
  StoredCluster,
} from "./clusters.server";

/** Generate (without saving) a content cluster architecture with AI. */
export const generateCluster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GenerateClusterInput.parse(input))
  .handler(async ({ data }) => generateClusterForUser(data));

const SaveInput = z.object({
  topic: z.string().min(1).max(160),
  language: z.string().min(2).max(40),
  pillar: z.object({
    title: z.string(),
    description: z.string(),
    keyword: z.string(),
  }),
  satellites: z.array(
    z.object({
      title: z.string(),
      angle: z.string(),
      keyword: z.string(),
      searchIntent: z.string(),
    }),
  ),
  primaryKeywords: z.array(z.string()),
  secondaryKeywords: z.array(z.string()),
  internalLinks: z.array(z.object({ from: z.string(), to: z.string(), anchor: z.string() })),
});

/** Persist a generated cluster for later reference. */
export const saveCluster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SaveInput.parse(input))
  .handler(({ data, context }) => saveClusterFor(context.supabase, context.userId, data));

/** List the user's saved clusters. */
export const listClusters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    ({ context }): Promise<StoredCluster[]> => listClustersFor(context.supabase, context.userId),
  );

/** Delete a saved cluster. */
export const deleteCluster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await deleteClusterFor(context.supabase, context.userId, data.id);
    return { ok: true };
  });
