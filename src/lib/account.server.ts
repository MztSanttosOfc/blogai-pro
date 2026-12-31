// BlogAI Pro — exclusão de conta (LGPD/GDPR + requisito das lojas).
// Remove os dados do usuário autenticado e anonimiza o que a lei manda
// reter (pagamentos/logs financeiros, sem PII). Nunca chamar sem a guarda
// de confirmação forte (account-backend.server.ts / deleteMyAccount).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Admin = Omit<SupabaseClient<Database>, "from"> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
};

/**
 * Tabelas do usuário removidas por completo (coluna do dono).
 * Ordem importa pouco (FKs em cascata), mas filhos vêm antes dos pais
 * para a contagem/auditoria refletirem o que foi apagado aqui.
 */
const USER_OWNED_TABLES: { table: string; column: string }[] = [
  { table: "scheduled_post_logs", column: "user_id" },
  { table: "scheduled_posts", column: "user_id" },
  { table: "articles", column: "user_id" },
  { table: "site_pages", column: "user_id" },
  { table: "content_clusters", column: "user_id" },
  { table: "blogger_connections", column: "user_id" },
  { table: "user_smart_profile", column: "user_id" },
  { table: "site_settings", column: "user_id" },
  { table: "seo_property_map", column: "user_id" },
  { table: "seo_cache", column: "user_id" },
  { table: "user_activity_logs", column: "user_id" },
  { table: "invite_redemptions", column: "invitee_id" },
  { table: "invite_redemptions", column: "inviter_id" },
  { table: "invite_codes", column: "user_id" },
  { table: "api_keys", column: "user_id" },
  { table: "api_idempotency_keys", column: "user_id" },
  { table: "api_request_logs", column: "user_id" },
  { table: "credit_transactions", column: "user_id" },
  { table: "reward_attempts", column: "user_id" },
  { table: "reward_completions", column: "user_id" },
  { table: "course_progress", column: "user_id" },
  { table: "blog_checks", column: "user_id" },
  { table: "user_feedback", column: "user_id" },
  { table: "activation_reminders", column: "user_id" },
  { table: "subscriptions", column: "user_id" },
  { table: "user_roles", column: "user_id" },
  { table: "profiles", column: "id" },
];

export interface AccountDeletionResult {
  /** Tabelas processadas sem erro. */
  deleted: string[];
  /** Tabelas que falharam (ex.: ainda não existem neste ambiente). */
  skipped: string[];
  /** Linhas removidas por tabela (só contagens, sem PII). */
  counts: Record<string, number>;
  anonymized: string[];
}

async function anonymize(admin: Admin, userId: string): Promise<string[]> {
  const done: string[] = [];

  // Pagamentos: retenção fiscal/financeira sem vínculo com a pessoa.
  // user_id vira NULL (migration 20261231), código Pix e metadata somem;
  // ficam valor/plano/status/datas/external_id p/ conciliação.
  const payments = await admin
    .from("payments")
    .update({
      user_id: null,
      pix_copy_paste: null,
      pix_qr_code: null,
      metadata: { anonymized: true },
    })
    .eq("user_id", userId);
  if (!payments.error) done.push("payments");

  // Logs financeiros: payload pode conter tokens de assinatura/pagamento.
  const financial = await admin
    .from("financial_logs")
    .update({ user_id: null, payload: { anonymized: true } })
    .eq("user_id", userId);
  if (!financial.error) done.push("financial_logs");

  // Auditoria admin: e-mails/detalhes do usuário removidos; a ação fica.
  const asTarget = await admin
    .from("admin_audit_logs")
    .update({ target_user_id: null, target_email: null, details: null })
    .eq("target_user_id", userId);
  const asAdmin = await admin
    .from("admin_audit_logs")
    .update({ admin_id: null, admin_email: null, details: null })
    .eq("admin_id", userId);
  if (!asTarget.error && !asAdmin.error) done.push("admin_audit_logs");

  return done;
}

async function removeAvatars(admin: Admin, userId: string): Promise<boolean> {
  try {
    // Lista paginada: a pasta do dono pode ter vários avatares antigos.
    for (let page = 0; page < 20; page++) {
      const { data: files, error } = await admin.storage
        .from("avatars")
        .list(userId, { limit: 100, offset: 0 });
      if (error) return false;
      if (!files?.length) return true;
      const { error: removeError } = await admin.storage
        .from("avatars")
        .remove(files.map((f: { name: string }) => `${userId}/${f.name}`));
      if (removeError) return false;
      if (files.length < 100) return true;
    }
    return true;
  } catch {
    return false;
  }
}

export async function purgeUserData(admin: Admin, userId: string): Promise<AccountDeletionResult> {
  const deleted: string[] = [];
  const skipped: string[] = [];
  const counts: Record<string, number> = {};

  const anonymized = await anonymize(admin, userId);

  for (const { table, column } of USER_OWNED_TABLES) {
    const { error, count } = await admin.from(table).delete({ count: "exact" }).eq(column, userId);
    if (error) {
      if (!skipped.includes(table)) skipped.push(table);
    } else {
      if (!deleted.includes(table)) deleted.push(table);
      counts[table] = (counts[table] ?? 0) + (count ?? 0);
    }
  }

  if (!(await removeAvatars(admin, userId))) skipped.push("avatars");

  // Por último o usuário do Auth: revoga sessões/refresh tokens e dispara
  // as cascatas restantes. Se falhar, os dados já foram removidos — o erro
  // sobe para o chamador registrar e o usuário tentar de novo (idempotente).
  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError) throw new Error(authError.message);

  return { deleted, skipped, counts, anonymized };
}
