import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Copy, Download, LayoutTemplate, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getTemplateCheckoutInfo,
  createTemplatePixPayment,
  checkTemplateOrderStatus,
} from "@/lib/template-checkout.functions";

type TemplateSlug = "jm" | "titas" | "kawaii" | "cidadehoje" | "lojaviva" | "saborcasa";

const PRODUCT_COPY: Record<
  TemplateSlug,
  { name: string; blurb: string; freeUrl: string }
> = {
  jm: {
    name: "JM Templates Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o JM Templates Pro sem o crédito no rodapé, com todas as alterações liberadas e suporte de instalação.",
    freeUrl: "https://blog.monzart.com.br/2026/12/template-monzart-v1-para-blogger.html",
  },
  titas: {
    name: "Jovens Titãs Template Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o template Jovens Titãs completo para Blogger, com todas as alterações liberadas e suporte de instalação.",
    freeUrl:
      "https://blog.monzart.com.br/2026/12/jovens-titas-template-pro-para-blogger.html",
  },
  kawaii: {
    name: "Kawaii/Goodies Template Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o template Kawaii/Goodies completo para Blogger, sem a trava de crédito da versão grátis e com todas as alterações liberadas.",
    freeUrl: "https://blog.monzart.com.br/",
  },
  cidadehoje: {
    name: "CidadeHoje Template Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o template CidadeHoje de Notícias/Magazine completo para Blogger, sem a trava de crédito da versão grátis e com todas as alterações liberadas.",
    freeUrl: "https://blog.monzart.com.br/",
  },
  lojaviva: {
    name: "LojaViva Template Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o template LojaViva de loja online para Blogger, sem a trava de crédito da versão grátis, com vitrine, carrinho e finalização do pedido pelo WhatsApp.",
    freeUrl: "https://blog.monzart.com.br/2026/12/lojaviva-template-para-blogger-loja-com.html",
  },
  saborcasa: {
    name: "SaborCasa Template Pro",
    blurb:
      "Compra única, sem assinatura e sem créditos: pague, receba o template SaborCasa de receitas para Blogger, sem a trava de crédito da versão grátis, com cards de tempo e porções, ingredientes clicáveis e imprimir receita.",
    freeUrl: "https://blog.monzart.com.br/2026/12/saborcasa-template-pro-para-blogger.html",
  },
};

export const Route = createFileRoute("/comprar-template")({
  validateSearch: (search: Record<string, unknown>): { template: TemplateSlug } => ({
    template: search.template === "titas" || search.template === "kawaii" || search.template === "cidadehoje" || search.template === "lojaviva" || search.template === "saborcasa" ? search.template : "jm",
  }),
  component: ComprarTemplatePage,
});

const onlyDigits = (v: string) => v.replace(/\D/g, "");
const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

interface PixData {
  orderId: string;
  pixCode: string;
  amountCents: number;
}

function ComprarTemplatePage() {
  const { template } = Route.useSearch();
  const copy = PRODUCT_COPY[template];
  const getInfo = useServerFn(getTemplateCheckoutInfo);
  const createPix = useServerFn(createTemplatePixPayment);
  const checkStatus = useServerFn(checkTemplateOrderStatus);

  const [amountCents, setAmountCents] = useState(2500);
  const [amountUsdCents, setAmountUsdCents] = useState(490);
  const [paymentReady, setPaymentReady] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [pix, setPix] = useState<PixData | null>(null);
  const [paid, setPaid] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    getInfo({ data: { template } })
      .then((info) => {
        setAmountCents(info.amountCents);
        setAmountUsdCents(info.amountUsdCents);
        setPaymentReady(info.paymentReady);
      })
      .catch(() => {});
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startPolling = (orderId: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await checkStatus({ data: { orderId } });
        if (res.status === "paid") {
          if (pollRef.current) clearInterval(pollRef.current);
          setDownloadUrl(res.downloadUrl);
          setPaid(true);
          toast.success(`Pagamento confirmado! ${copy.name} liberado.`);
        } else if (res.status === "failed") {
          if (pollRef.current) clearInterval(pollRef.current);
          toast.error("Pagamento não foi concluído. Tente novamente.");
        }
      } catch {
        /* keep polling silently */
      }
    }, 5000);
  };

  const handleGenerate = async () => {
    if (name.trim().length < 3) return toast.error("Informe seu nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return toast.error("Informe um e-mail válido — é para ele que vai a entrega.");
    if (onlyDigits(cpf).length !== 11) return toast.error("Informe um CPF válido (11 dígitos).");
    if (onlyDigits(phone).length < 10) return toast.error("Informe um telefone válido com DDD.");
    setLoading(true);
    try {
      const res = await createPix({
        data: { template, name: name.trim(), email: email.trim(), cpf: onlyDigits(cpf), phone: onlyDigits(phone) },
      });
      setPix(res);
      startPolling(res.orderId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao gerar o Pix.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!pix) return;
    await navigator.clipboard.writeText(pix.pixCode);
    toast.success("Código Pix copiado!");
  };

  const handleManualCheck = async () => {
    if (!pix) return;
    try {
      const res = await checkStatus({ data: { orderId: pix.orderId } });
      if (res.status === "paid") {
        setDownloadUrl(res.downloadUrl);
        setPaid(true);
        toast.success(`Pagamento confirmado! ${copy.name} liberado.`);
      } else {
        toast.info("Ainda não identificamos o pagamento. Aguarde alguns instantes.");
      }
    } catch {
      toast.error("Não foi possível verificar o pagamento agora.");
    }
  };

  return (
    <div className="container mx-auto min-h-screen max-w-2xl space-y-6 px-6 py-16">
      <header className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <LayoutTemplate className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{copy.name}</h1>
<p className="text-muted-foreground">{copy.blurb}</p>
        </div>
      </header>

      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm text-muted-foreground">Preço único</p>
            <p className="text-4xl font-bold">{brl(amountCents)}</p>
          </div>
          <p className="text-sm text-muted-foreground">
            ≈ {usd(amountUsdCents)} USD
            <span className="block text-xs">Pagamento via Pix (SyncPay), em reais.</span>
          </p>
        </div>

        {paid ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CheckCircle2 className="h-16 w-16 text-success" />
            <p className="font-semibold">Pagamento confirmado!</p>
            <p className="text-sm text-muted-foreground">
              Seu {copy.name} está liberado. Guarde o comprovante e o e-mail da compra para o
              suporte.
            </p>
            {downloadUrl ? (
              <Button asChild className="w-full" variant="hero">
                <a href={downloadUrl}>
                  <Download className="mr-2 h-4 w-4" /> Baixar o {copy.name}
                </a>
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Você receberá o arquivo Pro e as instruções no e-mail informado, com suporte de
                instalação.
              </p>
            )}
          </div>
        ) : !pix ? (
          <div className="space-y-4">
            {!paymentReady && (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                O pagamento está sendo liberado. Volte em instantes para concluir a compra.
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="name">Nome completo</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail (entrega do template)</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cpf">CPF</Label>
                <Input
                  id="cpf"
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={cpf}
                  maxLength={14}
                  onChange={(e) => setCpf(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Telefone (com DDD)</Label>
                <Input
                  id="phone"
                  inputMode="numeric"
                  placeholder="(11) 99999-9999"
                  value={phone}
                  maxLength={15}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
            <Button className="w-full" variant="hero" onClick={handleGenerate} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Gerando Pix...
                </>
              ) : (
                `Pagar ${brl(amountCents)} no Pix`
              )}
            </Button>
            <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <ShieldCheck className="h-3 w-3" /> Pagamento seguro processado pela SyncPay. Não é
              assinatura do BlogAI Pro.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-center rounded-xl bg-white p-4">
              <QRCodeSVG value={pix.pixCode} size={200} level="M" />
            </div>
            <div className="space-y-2">
              <Label>Pix copia e cola — {brl(pix.amountCents)}</Label>
              <div className="flex gap-2">
                <Input readOnly value={pix.pixCode} className="font-mono text-xs" />
                <Button size="icon" variant="outline" onClick={handleCopy} aria-label="Copiar">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Aguardando confirmação do pagamento...
            </div>
            <Button variant="outline" className="w-full" onClick={handleManualCheck}>
              Já paguei, verificar agora
            </Button>
          </div>
        )}
      </Card>

      <p className="text-center text-sm text-muted-foreground">
        Prefere começar grátis?{" "}
        <a className="font-medium text-primary underline" href={copy.freeUrl}>
          Baixe a versão gratuita no blog
        </a>
        .
      </p>
    </div>
  );
}
