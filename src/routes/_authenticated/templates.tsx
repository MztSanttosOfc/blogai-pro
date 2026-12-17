import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, ShoppingCart, Download, LayoutTemplate, X, Monitor, Smartphone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/templates")({
  head: () => ({
    meta: [
      { title: "Templates — BlogAI Pro" },
      {
        name: "description",
        content:
          "Templates Blogger profissionais MonZart: gratuitos e Pro, com prévia ao vivo e tutorial de instalação.",
      },
    ],
  }),
  component: TemplatesPage,
});

const TUTORIAL_URL = "https://blog.monzart.com.br/search/label/Templates";

type BlogTemplate = {
  id: string;
  name: string;
  description: string;
  badge: string;
  features: string[];
};

const TEMPLATES: BlogTemplate[] = [
  {
    id: "monzart-v1",
    name: "Template MonZart v1",
    description:
      "Template Blogger minimalista em duas colunas — área do post e sidebar — com foto no cabeçalho, menu e identidade roxo/azul MonZart, no estilo do blog do criador. Responsivo e fácil de editar pelo Layout.",
    badge: "Grátis",
    features: [
      "Duas colunas: post + sidebar",
      "Foto no cabeçalho",
      "Menu editável pelo Layout",
      "Sidebar com gadgets prontos",
      "Responsivo para celular",
      "Cores editáveis no personalizador",
    ],
  },
];

function TemplatePreview() {
  return (
    <div
      className="overflow-hidden rounded-xl border"
      style={{ background: "linear-gradient(135deg,#4a148c,#673ab7 55%,#0000ff)" }}
      aria-hidden="true"
    >
      <div className="px-4 pb-2 pt-5 text-center">
        <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-amber-300 to-orange-400 text-lg font-extrabold text-white shadow">JM</div><div className="text-lg font-extrabold tracking-wide text-amber-300">Seu Blog</div>
        <div className="mt-1 text-[11px] text-white/80">Tutoriais, dicas e monetização</div>
      </div>
      <div className="mx-3 flex justify-center gap-4 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-neutral-800">
        <span>HOME</span>
        <span>CONTEÚDOS</span>
        <span>SOBRE</span>
        <span>CONTATO</span>
      </div>
      <div className="grid grid-cols-[1fr_84px] gap-3 p-3">
        {[0, 1].map((i) => (
          <div key={i} className="overflow-hidden rounded-2xl border-2 border-neutral-900 bg-white">
            <div
              className="flex h-16 items-center justify-center px-2 text-center text-[11px] font-extrabold text-amber-300"
              style={{ background: "linear-gradient(135deg,#1a0533,#673ab7 60%,#00cfff)" }}
            >
              {i === 0 ? "COMO CRIAR UM BLOG" : "DICAS DE SEO"}
            </div>
            <div className="p-2.5 text-center">
              <div className="text-[9px] font-bold tracking-[0.2em] text-[#673ab7]">
                {i === 0 ? "TUTORIAIS" : "DICAS"}
              </div>
              <div className="mt-1 text-xs font-extrabold leading-tight text-neutral-900">
                {i === 0 ? "Como criar um blog no Blogger" : "SEO que funciona de verdade"}
              </div>
              <span className="mt-2 inline-block rounded bg-neutral-900 px-2.5 py-1 text-[9px] font-bold text-white">
                ➤ CONTINUE LENDO
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


type PreviewMode = "desktop" | "mobile";

function PostCard({ title, tag, small = false }: { title: string; tag: string; small?: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-black/5">
      <div className={`flex items-center justify-center px-3 text-center font-extrabold text-amber-300 ${small ? "h-20 text-[11px]" : "h-24 text-xs"}`} style={{ background: "linear-gradient(135deg,#1a0533,#673ab7 60%,#00cfff)" }}>{title.toUpperCase()}</div>
      <div className="space-y-1 p-3 text-center">
        <div className="text-[9px] font-bold tracking-[0.25em] text-[#673ab7]">{tag}</div>
        <div className="text-sm font-extrabold leading-tight text-neutral-900">{title}</div>
        <p className="text-[11px] leading-snug text-neutral-500">Resumo curto e elegante do post, feito para atrair o clique.</p>
        <span className="mt-1 inline-block rounded-full bg-neutral-900 px-3 py-1 text-[9px] font-bold text-white">CONTINUE LENDO</span>
      </div>
    </div>
  );
}

function TemplateMockup({ mode }: { mode: PreviewMode }) {
  const mobile = mode === "mobile";
  return (
    <div className={`mx-auto overflow-hidden bg-[#f6f3fb] shadow-xl ring-1 ring-black/10 ${mobile ? "w-[280px] rounded-[2rem] border-4 border-neutral-900" : "w-full rounded-xl border"}`} aria-hidden="true">
      <div className="px-4 pb-3 pt-5 text-center" style={{ background: "linear-gradient(135deg,#4a148c,#673ab7 55%,#0000ff)" }}>
        <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-amber-300 to-orange-400 text-lg font-extrabold text-white shadow">JM</div>
        <div className="text-lg font-extrabold tracking-wide text-white">Seu Blog</div>
        <div className="text-[11px] text-white/80">Tutoriais, dicas e monetização</div>
        <div className={`mx-auto mt-3 flex justify-center gap-3 rounded-full bg-white px-3 py-1.5 font-bold text-neutral-800 shadow ${mobile ? "text-[8px]" : "max-w-md text-[10px]"}`}>
          <span>HOME</span><span>CONTEÚDOS</span><span>SOBRE</span><span>CONTATO</span>
        </div>
      </div>
      {mobile ? (
        <div className="space-y-3 p-3">
          <PostCard title="Como criar um blog no Blogger" tag="TUTORIAIS" small />
          <PostCard title="SEO que funciona de verdade" tag="DICAS" small />
          <div className="rounded-2xl bg-white p-3 text-center shadow-md ring-1 ring-black/5">
            <div className="text-[10px] font-extrabold tracking-widest text-[#673ab7]">SOBRE</div>
            <p className="mt-1 text-[11px] text-neutral-500">Sidebar organizada com autor, populares e categorias.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_190px] gap-4 p-4">
          <div className="grid grid-cols-2 gap-4">
            <PostCard title="Como criar um blog no Blogger" tag="TUTORIAIS" />
            <PostCard title="SEO que funciona de verdade" tag="DICAS" />
          </div>
          <aside className="space-y-3">
            <div className="rounded-2xl bg-white p-3 text-center shadow-md ring-1 ring-black/5">
              <div className="mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-xs font-extrabold text-white">JM</div>
              <div className="text-xs font-extrabold text-neutral-900">Autor</div>
              <p className="text-[10px] text-neutral-500">Criador de conteúdo e tutoriais.</p>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-black/5">
              <div className="text-[10px] font-extrabold tracking-widest text-[#673ab7]">POPULARES</div>
              <ul className="mt-1 space-y-1 text-[11px] text-neutral-600"><li>• Monetização com AdSense</li><li>• Domínio próprio</li><li>• Imagens leves</li></ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function TemplatesPage() {
  const [preview, setPreview] = useState<BlogTemplate | null>(null);
  const [mode, setMode] = useState<PreviewMode>("desktop");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <LayoutTemplate className="h-6 w-6 text-primary" />
          Templates
        </h1>
        <p className="text-sm text-muted-foreground">
          Templates Blogger profissionais para o seu blog. Veja ao vivo, baixe e aprenda a instalar
          e editar no blog MonZart.
        </p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2">
        {TEMPLATES.map((tpl) => (
          <Card key={tpl.id} className="space-y-4 overflow-hidden p-4">
            <TemplateMockup mode="desktop" />
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{tpl.name}</h2>
                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">{tpl.badge}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{tpl.description}</p>
              <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                {tpl.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPreview(tpl)}>
                <Eye className="mr-2 h-4 w-4" />
                Ver ao vivo
              </Button>
              <Button asChild variant="hero">
                <Link to="/pricing">
                  <ShoppingCart className="mr-2 h-4 w-4" />
                  Comprar
                </Link>
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{preview?.name} — prévia ao vivo</DialogTitle>
            <DialogDescription>
              Assim fica a página inicial do seu blog com este template. Gostou? Baixe e aprenda a
              instalar e editar passo a passo no blog MonZart.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-center gap-2">
            <Button variant={mode === "desktop" ? "hero" : "outline"} size="sm" onClick={() => setMode("desktop")}><Monitor className="mr-2 h-4 w-4" />Desktop</Button>
            <Button variant={mode === "mobile" ? "hero" : "outline"} size="sm" onClick={() => setMode("mobile")}><Smartphone className="mr-2 h-4 w-4" />Celular</Button>
          </div>
          <TemplateMockup mode={mode} />
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPreview(null)}>
              <X className="mr-2 h-4 w-4" />
              Fechar
            </Button>
            <Button asChild variant="hero">
              <a href={TUTORIAL_URL} target="_blank" rel="noopener noreferrer">
                <Download className="mr-2 h-4 w-4" />
                Baixar e instalar
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
