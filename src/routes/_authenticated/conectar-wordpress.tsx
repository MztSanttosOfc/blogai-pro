import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  Newspaper,
  Download,
  KeyRound,
  Copy,
  Check,
  Loader2,
  Trash2,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/conectar-wordpress")({
  head: () => ({
    meta: [
      { title: "Conectar WordPress — BlogAI Pro" },
      {
        name: "description",
        content:
          "Baixe o plugin oficial do BlogAI Pro, gere sua chave de acesso e conecte seu site WordPress passo a passo.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConnectWordPressPage,
});

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface CreatedApiKey extends ApiKeyItem {
  token: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error("Sua sessão expirou. Entre novamente para continuar.");
  }
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error?: { message?: string } }
    | null;
  if (!res.ok || !body || body.success !== true) {
    const message =
      body && body.success === false ? body.error?.message : undefined;
    throw new Error(message ?? "Algo deu errado. Tente novamente em instantes.");
  }
  return body.data;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function StepHeader({
  number,
  title,
  description,
}: {
  number: number;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">
        {number}
      </span>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function ConnectWordPressPage() {
  const queryClient = useQueryClient();
  const [keyName, setKeyName] = useState("WordPress");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKeyItem | null>(null);

  const {
    data: keys,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => apiFetch<ApiKeyItem[]>("/api/v1/api-keys"),
  });

  const createKey = useMutation({
    mutationFn: (name: string) =>
      apiFetch<CreatedApiKey>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: (created) => {
      setNewToken(created.token);
      setCopied(false);
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success("Chave criada. Copie agora: ela só aparece uma vez.");
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Falha ao gerar a chave."),
  });

  const revokeKey = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string; revoked_at: string }>(`/api/v1/api-keys/${id}`, {
        method: "DELETE",
      }),
    onSuccess: (revoked) => {
      queryClient.setQueryData<ApiKeyItem[]>(["api-keys"], (current) =>
        current?.map((key) =>
          key.id === revoked.id
            ? { ...key, revoked_at: revoked.revoked_at }
            : key,
        ),
      );
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      setKeyToRevoke(null);
      toast.success("Chave revogada. O plugin que usava essa chave perde o acesso.");
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Falha ao revogar a chave."),
    onSettled: () => setRevokingId(null),
  });

  const handleCopy = async () => {
    if (!newToken) return;
    try {
      await navigator.clipboard.writeText(newToken);
      setCopied(true);
      toast.success("Chave copiada.");
    } catch {
      toast.error("Não consegui copiar. Selecione a chave e copie manualmente.");
    }
  };

  const handleRevoke = () => {
    if (!keyToRevoke || revokeKey.isPending) return;
    setRevokingId(keyToRevoke.id);
    revokeKey.mutate(keyToRevoke.id);
  };

  const activeKeys = (keys ?? []).filter((k) => !k.revoked_at);
  const revokedKeys = (keys ?? []).filter((k) => k.revoked_at);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold md:text-3xl">
          <Newspaper className="h-6 w-6 text-primary" /> Conectar WordPress
        </h1>
        <p className="text-muted-foreground">
          Instale o plugin oficial no seu site WordPress e conecte com uma chave
          de acesso da sua conta BlogAI Pro. São 4 passos, sem mexer em código.
        </p>
      </div>

      {/* Passo 1 — baixar o plugin */}
      <Card className="space-y-4 p-6">
        <StepHeader
          number={1}
          title="Baixe o plugin oficial"
          description="Arquivo .zip do plugin BlogAI Pro para WordPress (requer WordPress 6.0 ou mais novo)."
        />
        <Button asChild className="w-full sm:w-auto">
          <a href="/downloads/blogai-pro.zip" download>
            <Download className="mr-2 h-4 w-4" /> Baixar plugin (.zip)
          </a>
        </Button>
        <p className="text-sm text-muted-foreground">
          Guarde o arquivo sem descompactar: o WordPress instala direto do .zip.
        </p>
      </Card>

      {/* Passo 2 — gerar a chave */}
      <Card className="space-y-4 p-6">
        <StepHeader
          number={2}
          title="Gere sua chave de acesso"
          description="A chave liga o plugin à sua conta. Ela aparece uma única vez, na hora da criação."
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="key-name">Nome da chave</Label>
            <Input
              id="key-name"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              maxLength={80}
              placeholder="Ex.: WordPress do meu blog"
            />
          </div>
          <Button
            onClick={() => createKey.mutate(keyName.trim() || "WordPress")}
            disabled={createKey.isPending}
          >
            {createKey.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="mr-2 h-4 w-4" />
            )}
            Gerar chave
          </Button>
        </div>

        {newToken && (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              Copie agora: por segurança, a chave completa não é mostrada de novo.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <code className="flex-1 break-all rounded-md bg-background px-3 py-2 text-sm">
                {newToken}
              </code>
              <Button variant="secondary" onClick={handleCopy}>
                {copied ? (
                  <Check className="mr-2 h-4 w-4" />
                ) : (
                  <Copy className="mr-2 h-4 w-4" />
                )}
                {copied ? "Copiada" : "Copiar"}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Não compartilhe essa chave com ninguém: quem tiver a chave acessa
              sua conta pelo plugin. Se vazar, revogue aqui embaixo e gere outra.
            </p>
          </div>
        )}
      </Card>

      {/* Passo 3 — instalar no WordPress */}
      <Card className="space-y-4 p-6">
        <StepHeader
          number={3}
          title="Instale o plugin no seu WordPress"
          description="No painel do seu site WordPress (o endereço terminado em /wp-admin):"
        />
        <ol className="list-decimal space-y-2 pl-6 text-sm">
          <li>
            No menu da esquerda, clique em <strong>Plugins</strong> e depois em{" "}
            <strong>Adicionar novo</strong>.
          </li>
          <li>
            Clique no botão <strong>Enviar plugin</strong> (no topo da página).
          </li>
          <li>
            Escolha o arquivo <strong>blogai-pro.zip</strong> que você baixou no
            passo 1 e clique em <strong>Instalar agora</strong>.
          </li>
          <li>
            Quando a instalação terminar, clique em <strong>Ativar plugin</strong>.
          </li>
        </ol>
      </Card>

      {/* Passo 4 — colar a chave */}
      <Card className="space-y-4 p-6">
        <StepHeader
          number={4}
          title="Cole a chave no plugin"
          description="Depois de ativar, aparece um menu novo no seu WordPress:"
        />
        <ol className="list-decimal space-y-2 pl-6 text-sm">
          <li>
            No menu da esquerda do WordPress, clique em <strong>BlogAI Pro</strong>.
          </li>
          <li>
            Cole a chave que você gerou no passo 2 no campo de chave/API Token.
          </li>
          <li>
            Clique em <strong>Conectar</strong> (ou salvar). Pronto: o plugin passa
            a usar a sua conta e os seus créditos do BlogAI Pro.
          </li>
        </ol>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          Um site por chave é o recomendado: assim, se um dia quiser desconectar
          um site, basta revogar a chave dele aqui, sem afetar os outros.
        </p>
      </Card>

      {/* Chaves existentes */}
      <Card className="space-y-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Suas chaves de acesso</h2>
          <p className="text-sm text-muted-foreground">
            Revogar corta o acesso do plugin na hora. A chave completa nunca é
            mostrada de novo — só o começo dela, para você identificar.
          </p>
        </div>

        {isLoading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando suas chaves…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível carregar suas chaves:{" "}
            {error instanceof Error ? error.message : "erro desconhecido"}
          </p>
        )}
        {!isLoading && !error && activeKeys.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Você ainda não tem nenhuma chave ativa. Gere a primeira no passo 2.
          </p>
        )}

        <div className="space-y-3">
          {activeKeys.map((key) => (
            <div
              key={key.id}
              className="flex flex-col gap-3 rounded-lg border border-border/60 bg-card/50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {key.name}
                  <Badge className="bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/20">
                    Ativa
                  </Badge>
                </p>
                <p className="text-sm text-muted-foreground">
                  <code>{key.prefix}…</code> · criada em {formatDate(key.created_at)}
                  {" · "}
                  {key.last_used_at
                    ? `último uso em ${formatDate(key.last_used_at)}`
                    : "ainda não usada"}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setKeyToRevoke(key)}
                disabled={revokingId === key.id}
                className="text-destructive hover:text-destructive"
              >
                {revokingId === key.id ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Revogar
              </Button>
            </div>
          ))}
          {revokedKeys.map((key) => (
            <div
              key={key.id}
              className="flex items-center justify-between rounded-lg border border-border/40 p-4 opacity-60"
            >
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {key.name}
                  <Badge variant="secondary">Revogada</Badge>
                </p>
                <p className="text-sm text-muted-foreground">
                  <code>{key.prefix}…</code> · revogada em {formatDate(key.revoked_at)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <AlertDialog
        open={keyToRevoke !== null}
        onOpenChange={(open) => {
          if (!open && !revokeKey.isPending) setKeyToRevoke(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revogar esta chave?</AlertDialogTitle>
            <AlertDialogDescription>
              {keyToRevoke
                ? `A chave "${keyToRevoke.name}" (${keyToRevoke.prefix}…) será revogada e o site WordPress que usa essa chave vai perder o acesso na hora.`
                : "O site WordPress que usa essa chave vai perder o acesso na hora."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokeKey.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={revokeKey.isPending}
              onClick={(event) => {
                event.preventDefault();
                handleRevoke();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {revokeKey.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Revogar chave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
