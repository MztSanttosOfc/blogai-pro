import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron da recuperação de cadastro sem artigo.
 *
 * Protegido pelo segredo ACTIVATION_REMINDER_CRON_SECRET (header
 * x-cron-secret): sem o segredo configurado no Worker, o endpoint fica
 * inerte (503). Mesmo chamado, ele nunca envia e-mail hoje — sem provedor
 * transacional configurado, no máximo simula (dry-run, padrão) ou
 * enfileira com as flags ligadas. Ver docs/ativacao-recuperacao.md.
 *
 * Corpo opcional: { "dryRun": true } força simulação. O corpo nunca
 * consegue forçar envio: quem manda são as variáveis do servidor.
 */
export const Route = createFileRoute("/api/public/hooks/activation-reminder")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { cronSecretMatches, runActivationReminderScan, sendActivationReminderTest } =
          await import("@/lib/activation-reminder.server");
        const expected = process.env.ACTIVATION_REMINDER_CRON_SECRET || null;
        if (!expected) {
          return Response.json(
            { ok: false, error: "Lembrete de ativação não configurado." },
            { status: 503 },
          );
        }
        if (!cronSecretMatches(request.headers.get("x-cron-secret"), expected)) {
          return Response.json({ ok: false, error: "Não autorizado." }, { status: 401 });
        }
        let forceDryRun = false;
        let testEmail: string | null = null;
        try {
          const body = (await request.json()) as { dryRun?: unknown; testEmail?: unknown } | null;
          forceDryRun = body?.dryRun === true;
          testEmail = typeof body?.testEmail === "string" ? body.testEmail : null;
        } catch {
          // Corpo vazio ou inválido: segue com as flags do servidor.
        }
        try {
          const result = testEmail
            ? await sendActivationReminderTest(testEmail)
            : await runActivationReminderScan({ forceDryRun });
          return Response.json({ ok: true, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : "unknown error";
          console.error("[cron:activation-reminder]", message);
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
