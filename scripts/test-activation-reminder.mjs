/**
 * Teste simulado da recuperação de cadastro sem artigo.
 * Não acessa banco nem rede e não envia e-mail nenhum.
 * Uso: node scripts/test-activation-reminder.mjs
 */
import assert from "node:assert/strict";
import {
  buildActivationReminderEmail,
  isEligibleForActivationReminder,
  maskEmail,
  readActivationReminderConfig,
} from "../src/lib/activation-reminder.ts";

const now = new Date("2026-12-28T12:00:00Z");
const base = {
  id: "user-1",
  email: "pessoa@exemplo.com",
  fullName: "Pessoa Exemplo",
  createdAt: "2026-12-20T12:00:00Z", // 8 dias atrás
  articleCount: 0,
  alreadyQueued: false,
};

// Elegível: conta antiga, 0 artigos, sem lembrete anterior.
assert.equal(isEligibleForActivationReminder(base, now), true);
// Conta nova demais (< 3 dias) não recebe.
assert.equal(
  isEligibleForActivationReminder({ ...base, createdAt: "2026-12-27T12:00:00Z" }, now),
  false,
);
// Exatamente 3 dias já é elegível.
assert.equal(
  isEligibleForActivationReminder({ ...base, createdAt: "2026-12-25T12:00:00Z" }, now),
  true,
);
// Quem já gerou artigo não recebe.
assert.equal(isEligibleForActivationReminder({ ...base, articleCount: 1 }, now), false);
// No máximo 1 lembrete: quem já está na fila (qualquer status) não recebe outro.
assert.equal(isEligibleForActivationReminder({ ...base, alreadyQueued: true }, now), false);
// Sem e-mail válido não recebe.
assert.equal(isEligibleForActivationReminder({ ...base, email: null }, now), false);
assert.equal(isEligibleForActivationReminder({ ...base, email: "sem-arroba" }, now), false);

// Flags seguras por padrão: desligado + simulação.
assert.deepEqual(readActivationReminderConfig({}), {
  enabled: false,
  dryRun: true,
  cronSecret: null,
  providerConfigured: false,
  fromEmail: "BlogAI Pro <avisos@monzart.com.br>",
  dailyLimit: 90,
  testEmail: null,
});
assert.equal(readActivationReminderConfig({ ACTIVATION_REMINDER_ENABLED: "sim" }).enabled, false);
assert.equal(readActivationReminderConfig({ ACTIVATION_REMINDER_DRY_RUN: "0" }).dryRun, true);
assert.deepEqual(
  readActivationReminderConfig({
    ACTIVATION_REMINDER_ENABLED: "true",
    ACTIVATION_REMINDER_DRY_RUN: "false",
    ACTIVATION_REMINDER_CRON_SECRET: "segredo-de-teste",
  }),
  {
    enabled: true,
    dryRun: false,
    cronSecret: "segredo-de-teste",
    providerConfigured: false,
    fromEmail: "BlogAI Pro <avisos@monzart.com.br>",
    dailyLimit: 90,
    testEmail: null,
  },
);

// E-mail: link do app, descadastro obrigatório e suporte atual.
const email = buildActivationReminderEmail({
  fullName: "Pessoa Exemplo",
  optOutUrl: "https://app.monzart.com.br/api/public/activation-reminder/opt-out?token=abc",
  supportEmail: "junnior.monzart.santtos1997@gmail.com",
});
assert.match(email.subject, /primeiro artigo grátis/);
assert.match(email.text, /https:\/\/app\.monzart\.com\.br\/generate/);
assert.match(email.text, /opt-out\?token=abc/);
assert.match(email.html, /opt-out\?token=abc/);
assert.match(email.text, /junnior\.monzart\.santtos1997@gmail\.com/);

// Relatório de simulação não expõe o endereço inteiro.
assert.equal(maskEmail("pessoa@exemplo.com"), "p***@exemplo.com");

console.log("OK: recuperação de cadastro sem artigo — todos os testes simulados passaram.");

assert.equal(readActivationReminderConfig({ ACTIVATION_REMINDER_DAILY_LIMIT: "500" }).dailyLimit, 99);
