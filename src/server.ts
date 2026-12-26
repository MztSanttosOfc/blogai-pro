import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// Endereços antigos do blog (época Blogger na raiz/www) redirecionam
// permanentemente para o mesmo endereço no blog atual.
function legacyBlogRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  const isLegacyPage = /^\/p\/[^/]+\.html$/.test(url.pathname);
  const isLegacyPost = /^\/\d{4}\/\d{2}\/[^/]+\.html$/.test(url.pathname);
  if (!isLegacyPage && !isLegacyPost) return null;
  return Response.redirect(
    `https://blog.monzart.com.br${url.pathname}${url.search}`,
    301,
  );
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const legacy = legacyBlogRedirect(request);
    if (legacy) return legacy;
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
