import { createFileRoute } from "@tanstack/react-router";

/**
 * Descadastro do lembrete de ativação (link no rodapé do e-mail).
 * Aceita GET (clique no link) e POST (List-Unsubscribe one-click).
 * A resposta é sempre a mesma página genérica, sem revelar e-mail/conta.
 */
function confirmationPage(): Response {
  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Descadastro — BlogAI Pro</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.5">
<h1 style="font-size:1.25rem">Pronto, você foi descadastrado.</h1>
<p>Não enviaremos mais lembretes de ativação para este endereço. Sua conta no BlogAI Pro continua ativa normalmente.</p>
<p><a href="https://app.monzart.com.br">Voltar ao BlogAI Pro</a></p>
</body>
</html>`;
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

async function handleOptOut(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  try {
    const { optOutActivationReminder } = await import("@/lib/activation-reminder.server");
    await optOutActivationReminder(token);
  } catch (err) {
    console.error("[activation-reminder:opt-out]", err instanceof Error ? err.message : err);
  }
  return confirmationPage();
}

export const Route = createFileRoute("/api/public/activation-reminder/opt-out")({
  server: {
    handlers: {
      GET: async ({ request }) => handleOptOut(request),
      POST: async ({ request }) => handleOptOut(request),
    },
  },
});
