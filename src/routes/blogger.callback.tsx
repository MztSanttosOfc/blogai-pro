import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { connectBlogger } from "@/lib/blogger.functions";
import { bloggerDeepLink, isSignedBloggerState } from "@/lib/blogger-oauth-state";

// Fora do layout autenticado de propósito: no fluxo do app, o retorno do
// Google abre no navegador do sistema, sem sessão web. O fluxo assinado
// (state "bap1.…") é concluído no servidor e volta ao app por deep link
// só com status; o fluxo web legado (sessionStorage) segue igual.
export const Route = createFileRoute("/blogger/callback")({
  component: BloggerCallbackPage,
});

function BloggerCallbackPage() {
  const navigate = useNavigate();
  const connectFn = useServerFn(connectBlogger);
  const ranRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const oauthError = params.get("error");
    const signed = isSignedBloggerState(state);

    const fail = (message: string) => {
      setError(message);
      if (signed) setDeepLink(bloggerDeepLink("error"));
    };

    if (oauthError) {
      fail("Autorização cancelada ou negada pelo Google.");
      return;
    }
    if (!code) {
      fail("Código de autorização ausente.");
      return;
    }

    if (signed) {
      // Fluxo do app: o servidor valida o state assinado (uso único),
      // troca o code e grava a conexão. Nada de token nesta página.
      fetch("/api/v1/blogger/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, state }),
      })
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as {
            success?: boolean;
            data?: { deep_link?: string; return_to?: string };
            error?: { message?: string; details?: { field?: string; message: string }[] };
          } | null;
          if (!res.ok || !body?.success) {
            throw new Error(body?.error?.message ?? "Falha ao conectar a conta do Google.");
          }
          if (body.data?.return_to === "web") {
            toast.success("Conta do Blogger conectada!");
            navigate({ to: "/connections", replace: true });
            return;
          }
          const link = body.data?.deep_link ?? bloggerDeepLink("connected");
          setConnected(true);
          setDeepLink(link);
          window.location.href = link;
        })
        .catch((e) => {
          fail(e instanceof Error ? e.message : "Falha ao conectar a conta.");
        });
      return;
    }

    // Fluxo web legado: state guardado no sessionStorage da aba.
    const savedState = sessionStorage.getItem("blogger_oauth_state");
    sessionStorage.removeItem("blogger_oauth_state");
    if (!state || state !== savedState) {
      setError("Falha na verificação de segurança. Tente conectar novamente.");
      return;
    }
    const redirectUri = `${window.location.origin}/blogger/callback`;
    connectFn({ data: { code, redirectUri } })
      .then((res) => {
        toast.success(`Conta conectada${res.email ? `: ${res.email}` : ""}!`);
        navigate({ to: "/connections", replace: true });
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Falha ao conectar a conta.");
      });
  }, [connectFn, navigate]);

  if (connected && deepLink) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center py-24 text-center">
        <Card className="flex flex-col items-center gap-4 p-8">
          <CheckCircle2 className="h-10 w-10 text-primary" />
          <p className="text-sm text-muted-foreground">
            Conta do Blogger conectada! Volte ao aplicativo para continuar.
          </p>
          <Button variant="hero" onClick={() => (window.location.href = deepLink)}>
            Voltar ao aplicativo
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center py-24 text-center">
      {error ? (
        <Card className="flex flex-col items-center gap-4 p-8">
          <AlertTriangle className="h-10 w-10 text-destructive" />
          <p className="text-sm text-muted-foreground">{error}</p>
          {deepLink ? (
            <Button variant="hero" onClick={() => (window.location.href = deepLink)}>
              Voltar ao aplicativo
            </Button>
          ) : (
            <Button variant="hero" onClick={() => navigate({ to: "/connections", replace: true })}>
              Voltar às conexões
            </Button>
          )}
        </Card>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Conectando sua conta do Blogger...</p>
        </div>
      )}
    </div>
  );
}
