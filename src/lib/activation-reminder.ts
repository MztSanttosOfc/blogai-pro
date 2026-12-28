/**
 * Recuperação de cadastro sem artigo — lógica pura (sem banco, sem rede).
 *
 * Regra: conta criada há pelo menos 3 dias, com e-mail, zero artigos e
 * nenhum lembrete anterior (de qualquer status) recebe no máximo UM
 * lembrete para criar o primeiro artigo com os créditos gratuitos.
 *
 * Este módulo não envia nada. O envio depende de um provedor de e-mail
 * transacional ainda não configurado (ver docs/ativacao-recuperacao.md);
 * até lá o fluxo roda desligado / em simulação (dry-run).
 */

export const ACTIVATION_REMINDER_KIND = "first_article";
export const ACTIVATION_REMINDER_DELAY_DAYS = 3;
export const APP_URL = "https://app.monzart.com.br";

export interface ActivationCandidate {
  id: string;
  email: string | null;
  fullName: string | null;
  createdAt: string;
  articleCount: number;
  /** true se já existe linha na fila para este usuário (qualquer status). */
  alreadyQueued: boolean;
}

export function isEligibleForActivationReminder(
  candidate: ActivationCandidate,
  now: Date,
): boolean {
  if (!candidate.email || !candidate.email.includes("@")) return false;
  if (candidate.articleCount > 0) return false;
  if (candidate.alreadyQueued) return false;
  const created = new Date(candidate.createdAt).getTime();
  if (Number.isNaN(created)) return false;
  const delayMs = ACTIVATION_REMINDER_DELAY_DAYS * 24 * 60 * 60 * 1000;
  return now.getTime() - created >= delayMs;
}

export interface ActivationReminderConfig {
  enabled: boolean;
  dryRun: boolean;
  cronSecret: string | null;
  providerConfigured: boolean;
  fromEmail: string;
  dailyLimit: number;
  testEmail: string | null;
}

/**
 * Lê as flags do ambiente. Seguro por padrão: qualquer valor diferente de
 * "true"/"false" explícitos mantém o comportamento desligado/simulado.
 * Enviar de verdade exige ENABLED=true E DRY_RUN=false E um provedor
 * configurado (ainda inexistente — ver activation-reminder.server.ts).
 */
export function readActivationReminderConfig(
  env: Record<string, string | undefined>,
): ActivationReminderConfig {
  const parsedLimit = Number.parseInt(env.ACTIVATION_REMINDER_DAILY_LIMIT ?? "90", 10);
  return {
    enabled: env.ACTIVATION_REMINDER_ENABLED === "true",
    dryRun: env.ACTIVATION_REMINDER_DRY_RUN !== "false",
    cronSecret: env.ACTIVATION_REMINDER_CRON_SECRET || null,
    providerConfigured: Boolean(env.RESEND_API_KEY),
    fromEmail: env.RESEND_FROM_EMAIL || "BlogAI Pro <avisos@monzart.com.br>",
    dailyLimit: Number.isFinite(parsedLimit) ? Math.min(99, Math.max(1, parsedLimit)) : 90,
    testEmail: env.ACTIVATION_REMINDER_TEST_EMAIL?.trim().toLowerCase() || null,
  };
}

/** Mascara o e-mail para relatórios de simulação (não expõe o endereço). */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const head = local.slice(0, 1);
  return `${head}***@${domain}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface ActivationReminderEmail {
  subject: string;
  text: string;
  html: string;
}

/**
 * Monta o único lembrete. `optOutUrl` é obrigatório: todo envio precisa do
 * link de descadastro (LGPD). `supportEmail` vem de APP_INFO.supportEmail
 * (src/lib/app-info.ts) — é lá que o endereço de suporte é trocado.
 */
export function buildActivationReminderEmail(params: {
  fullName: string | null;
  optOutUrl: string;
  supportEmail: string;
  appUrl?: string;
}): ActivationReminderEmail {
  const appUrl = params.appUrl ?? APP_URL;
  const generateUrl = `${appUrl}/generate`;
  const firstName = params.fullName?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Oi, ${firstName}!` : "Oi!";
  const subject = "Seu primeiro artigo grátis está esperando no BlogAI Pro";

  const text = [
    greeting,
    "",
    "Você criou sua conta no BlogAI Pro e ainda tem os créditos gratuitos para gerar o primeiro artigo. Leva poucos minutos: escolha um tema, gere, revise e publique no seu blog.",
    "",
    `Criar meu primeiro artigo grátis: ${generateUrl}`,
    "",
    "Se precisar de ajuda, responda este e-mail ou fale com o suporte: " + params.supportEmail,
    "",
    "Você recebeu este lembrete único porque criou uma conta e ainda não gerou nenhum artigo. " +
      `Para não receber lembretes como este, descadastre-se aqui: ${params.optOutUrl}`,
  ].join("\n");

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    "<p>Você criou sua conta no BlogAI Pro e ainda tem os créditos gratuitos para gerar o primeiro artigo. Leva poucos minutos: escolha um tema, gere, revise e publique no seu blog.</p>",
    `<p><a href="${escapeHtml(generateUrl)}">Criar meu primeiro artigo grátis</a></p>`,
    `<p>Se precisar de ajuda, responda este e-mail ou fale com o suporte: ${escapeHtml(params.supportEmail)}</p>`,
    `<p style="font-size:12px;color:#666">Você recebeu este lembrete único porque criou uma conta e ainda não gerou nenhum artigo. <a href="${escapeHtml(params.optOutUrl)}">Não quero receber lembretes como este</a>.</p>`,
  ].join("\n");

  return { subject, text, html };
}
