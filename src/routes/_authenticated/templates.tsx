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
      "Template Blogger profissional estilo magazine: topo com logo, menu e busca, post em destaque, grid de posts, sidebar e rodapé rico, na identidade roxo/azul MonZart. Responsivo e fácil de editar pelo Layout.",
    badge: "Grátis",
    features: [
      "Topo com logo, menu e busca",
      "Post em destaque + grid de posts",
      "Sidebar com gadgets prontos",
      "Rodapé rico em 4 colunas",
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
    <div className={`mx-auto overflow-hidden bg-[#f6f3fb] text-left shadow-xl ring-1 ring-black/10 ${mobile ? "w-[280px] rounded-[2rem] border-4 border-neutral-900" : "w-full rounded-xl border"}`} aria-hidden="true">
      <div className="flex justify-between bg-[#1d1430] px-3 py-1.5 text-[9px] text-white/85"><span>Bem-vindo ao blog</span><span>Início · Tutoriais · Dicas</span></div>
      <div className={`flex items-center gap-3 bg-white px-4 py-3 ${mobile ? "flex-col text-center" : "justify-between"}`}>
        <div className="flex items-center gap-2.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-sm font-extrabold text-white ring-2 ring-[#673ab7]">JM</div>
          <div><div className="text-base font-extrabold leading-none text-neutral-900">Seu Blog</div><div className="mt-1 text-[10px] text-neutral-500">Tutoriais, dicas e monetização</div></div>
        </div>
        <div className={`flex items-center overflow-hidden rounded-full bg-[#f3f0fb] ring-1 ring-black/5 ${mobile ? "w-full" : "w-44"}`}><span className="flex-1 px-3 text-[10px] text-neutral-400">Buscar tutoriais...</span><span className="bg-gradient-to-r from-[#0000ff] to-[#00cfff] px-3 py-1.5 text-[9px] font-bold uppercase text-white">Buscar</span></div>
      </div>
      <div className="flex gap-4 overflow-hidden px-4 py-2.5 text-[10px] font-bold uppercase tracking-wide text-white" style={{ background: "linear-gradient(90deg,#4a148c,#673ab7 55%,#0000ff)" }}>
        <span>Home</span><span>Tutoriais</span><span>Dicas</span>{!mobile && <><span>Sobre</span><span>Contato</span></>}
      </div>
      {mobile ? (
        <div className="space-y-3 p-3">
          <div className="border-b-[3px] border-[#673ab7] pb-1.5 text-sm font-extrabold text-neutral-900">Últimas <span className="text-[#673ab7]">postagens</span></div>
          <PostCard title="Como criar um blog no Blogger" tag="TUTORIAIS" small />
          <PostCard title="SEO que funciona de verdade" tag="DICAS" small />
          <div className="rounded-2xl bg-white p-3 text-center shadow-md ring-1 ring-black/5"><div className="text-[10px] font-extrabold tracking-widest text-[#673ab7]">SOBRE</div><p className="mt-1 text-[11px] text-neutral-500">Sidebar com autor, populares e categorias.</p></div>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_170px] gap-4 p-4">
          <div className="space-y-4">
            <div className="border-b-[3px] border-[#673ab7] pb-1.5 text-base font-extrabold text-neutral-900">Últimas <span className="text-[#673ab7]">postagens</span></div>
            <PostCard title="Como criar um blog no Blogger" tag="DESTAQUE" />
            <div className="grid grid-cols-2 gap-4"><PostCard title="SEO que funciona" tag="DICAS" small /><PostCard title="Monetização AdSense" tag="TUTORIAIS" small /></div>
          </div>
          <aside className="space-y-3">
            <div className="rounded-2xl bg-white p-3 text-center shadow-md ring-1 ring-black/5"><div className="mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-xs font-extrabold text-white">JM</div><div className="text-xs font-extrabold text-neutral-900">Autor</div><p className="text-[10px] text-neutral-500">Criador de conteúdo e tutoriais.</p></div>
            <div className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-black/5"><div className="text-[10px] font-extrabold tracking-widest text-[#673ab7]">POPULARES</div><ul className="mt-1 space-y-1 text-[11px] text-neutral-600"><li>• Monetização com AdSense</li><li>• Domínio próprio</li><li>• Imagens leves</li></ul></div>
            <div className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-black/5"><div className="text-[10px] font-extrabold tracking-widest text-[#673ab7]">CATEGORIAS</div><div className="mt-2 flex flex-wrap gap-1.5">{["Dicas","Tutoriais","SEO"].map(c=><span key={c} className="rounded-full bg-[#efe9fb] px-2 py-0.5 text-[10px] font-semibold text-[#673ab7]">{c}</span>)}</div></div>
          </aside>
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 bg-[#1d1430] px-4 py-3 text-[9px] text-white/75"><span><b className="text-white">Sobre</b><br/>Seu blog</span><span><b className="text-white">Links</b><br/>Início</span><span><b className="text-white">Categorias</b><br/>Tutoriais</span><span><b className="text-white">Em alta</b><br/>AdSense</span></div>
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
            <div className="grid gap-2.5">
              <Button className="h-12 w-full bg-sky-500 text-base font-semibold text-white shadow hover:bg-sky-600" onClick={() => setPreview(tpl)}>
                <Eye className="mr-2 h-5 w-5" />
                Visualização ao vivo
              </Button>
              <Button asChild className="h-12 w-full bg-red-500 text-base font-semibold text-white shadow hover:bg-red-600">
                <Link to="/pricing">
                  <ShoppingCart className="mr-2 h-5 w-5" />
                  Comprar
                </Link>
              </Button>
              <Button asChild className="h-12 w-full bg-emerald-500 text-base font-semibold text-white shadow hover:bg-emerald-600">
                <a href={TUTORIAL_URL} target="_blank" rel="noopener noreferrer">
                  <Download className="mr-2 h-5 w-5" />
                  Baixar
                </a>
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
            <Button asChild className="h-11 bg-emerald-500 px-6 text-base font-semibold text-white shadow hover:bg-emerald-600">
              <a href={TUTORIAL_URL} target="_blank" rel="noopener noreferrer">
                <Download className="mr-2 h-5 w-5" />
                Baixar
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
