// BlogAI Pro — server functions de conta (exclusão definitiva).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DeleteSchema = z.object({
  confirmation: z.literal("EXCLUIR"),
  password: z.string().min(1).max(200).optional(),
});

/**
 * Mesma guarda da API v1: palavra EXCLUIR + senha verificada no servidor
 * ou login recente (contas só-Google). Cancela renovação, apaga/anonimiza
 * os dados e revoga as sessões.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => DeleteSchema.parse(raw))
  .handler(async ({ data, context }) => {
    const { getAdminClient, deleteAccountForUser } = await import("./account-backend.server");
    const admin = await getAdminClient();
    try {
      const result = await deleteAccountForUser(
        admin,
        context.userId,
        context.claims as Record<string, unknown>,
        data,
      );
      return { ok: true as const, ...result };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : "Falha ao excluir a conta.");
    }
  });
