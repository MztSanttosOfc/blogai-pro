import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getMyRole } from "@/lib/admin.functions";
import { getOwnerTemplateProDownload } from "@/lib/template-checkout.functions";
import {
  Eye,
  ShoppingCart,
  Download,
  LayoutTemplate,
  X,
  Monitor,
  Smartphone,
  Search,
  CalendarDays,
  ArrowRight,
  Check,
  Star,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronRight,
} from "lucide-react";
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
          "JM Templates Pro para Blogger: prévia desktop e celular, download e tutorial de instalação.",
      },
    ],
  }),
  component: TemplatesPage,
});

/* JM Templates Pro: Comprar leva ao post de venda; Baixar baixa o XML direto;
   a prévia (print ao vivo) vem do blog de teste testetemplatespro1234. */
const TUTORIAL_URL = "https://blog.monzart.com.br/2026/12/template-monzart-v1-para-blogger.html"; const JM_DESKTOP="/previews/jm-desktop.png";const JM_CELULAR="/previews/jm-celular.jpg";const TITAS_DESKTOP="/previews/titas-desktop.jpg";const TITAS_CELULAR="/previews/titas-celular.jpg"; const DOWNLOAD_URL = "/downloads/jm-templates-pro.xml"; const TITAS_DOWNLOAD_URL = "/downloads/jovens-titas.xml"; const buyUrl = (id: string) => `/comprar-template?template=${id === "titas" ? "titas" : id === "kawaii" ? "kawaii" : id === "cidadehoje" ? "cidadehoje" : id === "lojaviva" ? "lojaviva" : id === "saborcasa" ? "saborcasa" : "jm"}`; const downloadUrl = (id: string) => (id === "titas" ? TITAS_DOWNLOAD_URL : id === "kawaii" ? "/downloads/kawaii.xml" : id === "cidadehoje" ? "/downloads/cidadehoje.xml" : id === "lojaviva" ? "/downloads/lojaviva.xml" : id === "saborcasa" ? "/downloads/saborcasa.xml" : DOWNLOAD_URL);

/* Fotos reais (Unsplash) para a prévia parecer um blog vivo, como numa loja */
const img = (id: string, w = 900) =>
  `https://images.unsplash.com/${id}?w=${w}&q=80&auto=format&fit=crop`;

const PHOTOS = {
  featured: img("photo-1499750310107-5fef28a66643", 1200), // laptop + café, escrevendo blog
  seo: img("photo-1460925895917-afdab827c52f"), // analytics no laptop
  code: img("photo-1498050108023-c5249f4df085"), // código no MacBook
  marketing: img("photo-1432888622747-4eb9a8efeb07"), // marketing digital
  team: img("photo-1519389950473-47ba0277781c"), // equipe com laptops
  writing: img("photo-1486312338219-ce68d2c6f44d"), // pessoa no laptop
  author: img("photo-1494790108377-be9c29b29330", 300), // retrato do autor
};

type BlogTemplate = {
  id: string;
  name: string;
  description: string;
  badge: string;
  features: string[]; previewDesktop: string; previewCelular: string; demoUrl: string; blogUrl: string;
};

const TEMPLATES: BlogTemplate[] = [
  {
    id: "jm-templates-pro", blogUrl: "https://blog.monzart.com.br/2026/12/template-monzart-v1-para-blogger.html", previewDesktop: JM_DESKTOP, previewCelular: JM_CELULAR, demoUrl: "/demo/jm.html",
    name: "JM Templates Pro",
    description:
      "Template Blogger profissional estilo magazine em preto, branco e cinza: topo com logo central, menu em pílula com busca, slider de destaques, grid de posts, sidebar completa e rodapé rico. prévia desktop e celular do blog de teste, com download direto do XML.",
    badge: "Grátis",
    features: [
      "Topo preto com logo central e redes sociais",
      "Destaque grande + grid de posts com foto",
      "Sidebar com sociais, populares e inscrição",
      "Rodapé rico em 4 colunas",
      "Menu em pílula com busca + prévia desktop/celular",
      "Cores editáveis no personalizador"],}, {id:"titas", blogUrl:"https://blog.monzart.com.br/2026/12/jovens-titas-template-pro-para-blogger.html", previewDesktop:TITAS_DESKTOP, previewCelular:TITAS_CELULAR, demoUrl:"/demo/titas.html", name:"Jovens Titãs", description:"Template Blogger temático roxo e colorido, com capa de personagens, menu de episódios, busca e sidebar de populares.", badge:"Novo", features:["Capa roxa com personagens e chamada","Menu Início, Personagens, Missões e Episódios","Busca + redes sociais em destaque","Cards coloridos com marcadores","Sidebar com populares e marcadores","Prévia desktop/celular"]}, {id:"kawaii", blogUrl:"https://blog.monzart.com.br/2026/12/kawaiigoodies-template-pro-para-blogger.html", previewDesktop:"/previews/kawaii-desktop.svg", previewCelular:"/previews/kawaii-celular.svg", demoUrl:"/demo/kawaii.html", name:"Kawaii/Goodies", description:"Template Blogger pastel rosa estilo kawaii/goodies: cabeçalho fofo, menu em pílula, cards arredondados, sidebar goodies, comentários e 404 fofa. Grátis com crédito travado; Pro sem trava.", badge:"Novo", features:["Pastel rosa com bolinhas e fontes arredondadas","Menu pílula + cards com foto","Sidebar goodies, populares e newsletter","Páginas Sobre/Contato e comentários fofos","404 fofa e busca estilizada","Grátis com crédito • Pro R$ 25 sem trava"]}, {id:"cidadehoje", blogUrl:"https://blog.monzart.com.br/2026/12/cidadehoje-template-pro-para-blogger.html", previewDesktop:"/previews/cidadehoje-desktop.svg", previewCelular:"/previews/cidadehoje-celular.svg", demoUrl:"/demo/cidadehoje.html", name:"CidadeHoje", description:"Template Blogger de Notícias/Magazine: faixa de últimas notícias, manchete grande, categorias coloridas, mais lidas, vídeos e newsletter. Grátis com crédito travado; Pro sem trava.", badge:"Novo", features:["Faixa animada de últimas notícias","Manchete + grade por categoria","Mais lidas, vídeos e newsletter","Sidebar com publicidade 300×250","Busca, comentários e 404 personalizada","Grátis com crédito • Pro R$ 25 sem trava"]}, {id:"lojaviva", blogUrl:"https://blog.monzart.com.br/2026/12/lojaviva-template-para-blogger-loja-com.html", previewDesktop:"/previews/lojaviva-desktop.svg", previewCelular:"/previews/lojaviva-celular.svg", demoUrl:"/demo/lojaviva.html", name:"LojaViva", description:"Template Blogger de loja online azul turquesa: vitrine de produtos com preço, carrinho simples e finalização do pedido pelo WhatsApp. Grátis com crédito travado; Pro sem trava.", badge:"Novo", features:["Vitrine com foto, categoria e preço","Carrinho com total e quantidades","Finalizar pedido pelo WhatsApp","Categorias por marcadores e busca","Página do produto e comentários","Grátis com crédito • Pro R$ 25 sem trava"]}, {id:"saborcasa", blogUrl:"https://blog.monzart.com.br/2026/12/saborcasa-template-pro-para-blogger.html", previewDesktop:"/previews/saborcasa-desktop.svg", previewCelular:"/previews/saborcasa-celular.svg", demoUrl:"/demo/saborcasa.html", name:"SaborCasa", description:"Template Blogger de receitas culinária laranja quente: cards com tempo e porções, ingredientes clicáveis, modo de preparo numerado e imprimir receita. Grátis com crédito travado; Pro sem trava.", badge:"Novo", features:["Cards foto, tempo e porções","Ingredientes clicáveis pra marcar","Modo de preparo numerado + imprimir","Sidebar autora, mais vistas e newsletter","Busca, categorias e comentários","Grátis com crédito • Pro R$ 25 sem trava"]},];

type PreviewMode = "desktop" | "mobile";

function Tag({ children }: { children: string }) {
  return (
    <span className="inline-block rounded-full bg-[#673ab7] px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white shadow">
      {children}
    </span>
  );
}

function PostCard({
  photo,
  title,
  tag,
  excerpt,
}: {
  photo: string;
  title: string;
  tag: string;
  excerpt: string;
}) {
  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-black/5">
      <div className="relative">
        <img src={photo} alt="" loading="lazy" className="h-48 w-full object-cover sm:h-52" />
        <span className="absolute left-3 top-3">
          <Tag>{tag}</Tag>
        </span>
      </div>
      <div className="space-y-2 p-4">
        <h4 className="text-base font-extrabold leading-snug text-neutral-900">{title}</h4>
        <p className="line-clamp-2 text-[12px] leading-snug text-neutral-500">{excerpt}</p>
        <div className="flex items-center justify-between pt-1">
          <span className="flex items-center gap-1 text-[10px] text-neutral-400">
            <CalendarDays className="h-3 w-3" /> 17 dez 2026
          </span>
          <span className="flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wide text-[#673ab7]">
            Ler mais <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </article>
  );
}

function FeaturedPost({ tall = false }: { tall?: boolean }) {
  return (
    <article className="relative overflow-hidden rounded-2xl shadow-md ring-1 ring-black/10">
      <img
        src={PHOTOS.featured}
        alt=""
        loading="lazy"
        className={`w-full object-cover ${tall ? "h-72" : "h-52"}`}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#1d1430]/95 via-[#1d1430]/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-4">
        <Tag>Destaque</Tag>
        <h3 className="text-[22px] font-extrabold leading-tight text-white">
          Como criar um blog profissional no Blogger
        </h3>
        <p className="line-clamp-2 text-[11px] leading-snug text-white/85">
          O passo a passo completo para sair do zero, deixar o blog bonito e pronto para
          monetizar.
        </p>
        <div className="flex items-center gap-2 pt-0.5 text-[10px] text-white/75">
          <img src={PHOTOS.author} alt="" className="h-5 w-5 rounded-full object-cover ring-2 ring-white/70" />
          <span className="font-semibold text-white">Marina Silva</span>
          <span>·</span>
          <span>17 dez 2026</span>
        </div>
      </div>
    </article>
  );
}

function Sidebar({ belowPosts = false }: { belowPosts?: boolean }) {
  const popular = [
    { photo: PHOTOS.marketing, title: "Monetização com AdSense sem reprovação" },
    { photo: PHOTOS.writing, title: "Domínio próprio no Blogger, passo a passo" },
    { photo: PHOTOS.team, title: "Imagens leves sem perder qualidade" },
  ];
  return (
    <aside className="min-w-0 space-y-3">
      <div className="rounded-2xl bg-white p-3 text-center shadow-md ring-1 ring-black/5">
        <img
          src={PHOTOS.author}
          alt=""
          loading="lazy"
          className="mx-auto h-12 w-12 rounded-full object-cover ring-[3px] ring-[#673ab7]"
        />
        <div className="mt-2 text-sm font-extrabold text-neutral-900">Marina Silva</div>
        <p className="mt-1 text-[11px] leading-snug text-neutral-500">
          Criador de conteúdo, tutoriais de Blogger, SEO e monetização.
        </p>
        <span className="mt-2.5 inline-block rounded-full bg-gradient-to-r from-[#0000ff] to-[#00cfff] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white">
          Seguir
        </span>
      </div>
      <div className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-black/5">
        <div className="border-b-2 border-[#efe9fb] pb-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-900">
          Populares
        </div>
        <ul className="divide-y divide-neutral-100">
          {popular.map((p) => (
            <li key={p.title} className="flex items-center gap-2.5 py-2.5">
              <img src={p.photo} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
              <span className="text-[11px] font-semibold leading-snug text-neutral-700">{p.title}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl bg-white p-3 shadow-md ring-1 ring-black/5">
        <div className="border-b-2 border-[#efe9fb] pb-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-900">
          Categorias
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {["Tutoriais", "Dicas", "SEO", "AdSense", "Templates"].map((c) => (
            <span key={c} className="rounded-full bg-[#efe9fb] px-2.5 py-1 text-[10px] font-semibold text-[#673ab7]">
              {c}
            </span>
          ))}
        </div>
      </div>
      <div className="rounded-2xl bg-gradient-to-br from-[#4a148c] via-[#673ab7] to-[#0000ff] p-3 text-center shadow-md">
        <div className="text-[13px] font-extrabold text-white">Receba os tutoriais novos</div>
        <p className="mt-1 text-[11px] text-white/85">Blogger, SEO e monetização no seu e-mail.</p>
        <span className="mt-2.5 inline-block rounded-full bg-white px-4 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#673ab7]">
          Quero receber
        </span>
      </div>
    </aside>
  );
}

function TemplateMockup({ mode, tpl }: { mode: PreviewMode; tpl: BlogTemplate }) {
  const mobile = mode === "mobile"; return (<img src={mobile ? tpl.previewCelular : tpl.previewDesktop} alt={`Prévia ${mobile ? "celular" : "desktop"} do template ${tpl.name}`} className="block w-full object-cover object-top" loading="lazy" />);
  return (
    <div
      className={`mx-auto overflow-hidden bg-[#f6f6fa] text-left shadow-xl ring-1 ring-black/10 ${
        mobile ? "w-full rounded-[2rem] border-4 border-neutral-900" : "w-full rounded-xl border"
      }`}
      aria-hidden="true"
    >
      {/* barra superior */}
      <div className="flex justify-between bg-[#1d1430] px-4 py-1.5 text-[9px] text-white/85">
        <span>Bem-vindo ao blog</span>
        <span>Início · Tutoriais · Dicas · Contato</span>
      </div>
      {/* topo branco com logo roxo e busca */}
      <div className={`flex items-center gap-3 bg-white px-4 py-3.5 ${mobile ? "flex-col text-center" : "flex-row justify-between text-left"}`}>
        <div>
          <div className="text-[22px] font-extrabold leading-none tracking-tight text-neutral-900">
            Seu<span className="text-[#673ab7]">Blog</span>
            <span className="text-[#00cfff]">.</span>
          </div>
          <div className="mt-1 text-[10px] text-neutral-500">Tutoriais, dicas e monetização</div>
        </div>
        <div className={`flex items-center overflow-hidden rounded-full bg-[#f3f0fb] ring-1 ring-black/5 ${mobile ? "w-full" : "w-56 shrink-0"}`}>
          <span className="flex-1 px-3.5 text-[10px] text-neutral-400">Buscar tutoriais...</span>
          <span className="flex items-center gap-1 bg-gradient-to-r from-[#0000ff] to-[#00cfff] px-3.5 py-2 text-[9px] font-bold uppercase text-white">
            <Search className="h-3 w-3" /> Buscar
          </span>
        </div>
      </div>
      {/* menu */}
      <div className="relative" style={{ background: "linear-gradient(90deg,#4a148c,#673ab7 55%,#0000ff)" }}>
        <nav className="flex gap-5 overflow-x-auto whitespace-nowrap px-4 py-2.5 pr-10 text-[10px] font-bold uppercase tracking-wider text-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span>Home</span><span>Tutoriais</span><span>Dicas</span>
          <span>Templates</span><span>Sobre</span><span>Contato</span>
        </nav>
        {mobile && (
          <span className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-end bg-gradient-to-l from-[#0000ff] via-[#0000ff]/80 to-transparent pr-1 text-white" aria-hidden="true">
            <ChevronRight className="h-4 w-4 animate-pulse" />
          </span>
        )}
      </div>

      {mobile ? (
        <div className="space-y-3.5 p-3.5">
          <div className="border-b-[3px] border-[#673ab7] pb-1.5 text-sm font-extrabold text-neutral-900">
            Últimas <span className="text-[#673ab7]">postagens</span>
          </div>
          <FeaturedPost />
          <PostCard
            photo={PHOTOS.seo}
            tag="Dicas"
            title="SEO que funciona de verdade"
            excerpt="Descrição de pesquisa, links internos e o que realmente atrai clique no Google."
          />
          <PostCard
            photo={PHOTOS.marketing}
            tag="Tutoriais"
            title="Monetização com AdSense"
            excerpt="Como preparar o blog para ser aprovado sem cair em conteúdo de baixo valor."
          />
          <Sidebar />
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,1fr)] gap-5 p-5">
          <div className="space-y-4">
            <div className="flex items-end justify-between border-b-[3px] border-[#673ab7] pb-1.5">
              <span className="text-base font-extrabold text-neutral-900">
                Últimas <span className="text-[#673ab7]">postagens</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#673ab7]">Ver todas</span>
            </div>
            <FeaturedPost tall />
            <div className="grid grid-cols-2 gap-5">
              <PostCard
                photo={PHOTOS.seo}
                tag="Dicas"
                title="SEO que funciona de verdade"
                excerpt="Descrição de pesquisa, links internos e o que realmente atrai clique."
              />
              <PostCard
                photo={PHOTOS.code}
                tag="Tutoriais"
                title="Editar o template sem quebrar nada"
                excerpt="Cores, menu e gadgets pelo Layout, sem precisar mexer no código."
              />
              <PostCard
                photo={PHOTOS.marketing}
                tag="Tutoriais"
                title="Monetização com AdSense"
                excerpt="Como preparar o blog para ser aprovado de primeira."
              />
              <PostCard
                photo={PHOTOS.team}
                tag="Dicas"
                title="Imagens leves, blog rápido"
                excerpt="Qualidade alta e carregamento leve ao mesmo tempo. É possível."
              />
            </div>
          </div>
          <Sidebar belowPosts />
        </div>
      )}

      {/* rodapé rico */}
      <div className={`grid gap-3 bg-[#1d1430] px-4 py-4 text-[9px] leading-relaxed text-white/70 ${mobile ? "grid-cols-2" : "grid-cols-4"}`}>
        <span>
          <b className="text-[11px] text-white">
            Seu<span className="text-[#b39ddb]">Blog</span>.
          </b>
          <br />
          Tutoriais de Blogger, SEO e monetização toda semana.
        </span>
        <span>
          <b className="text-white">Links</b>
          <br />
          Início · Sobre · Contato
        </span>
        <span>
          <b className="text-white">Categorias</b>
          <br />
          Tutoriais · Dicas · Templates
        </span>
        <span>
          <b className="text-white">Em alta</b>
          <br />
          AdSense · SEO · Domínio próprio
        </span>
      </div>
    </div>
  );
}


const DESKTOP_DESIGN_WIDTH = 1100;

function ScaledDesktopPreview({ tpl, interactive = false }: { tpl: BlogTemplate; interactive?: boolean }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.5);
  const [contentHeight, setContentHeight] = useState(900);
  const [zoom, setZoom] = useState<number | null>(null);
  const scale = zoom ?? fitScale;

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const update = () => {
      const h = inner.offsetHeight || 900;
      setContentHeight(h);
      const byWidth = outer.clientWidth / DESKTOP_DESIGN_WIDTH;
      const byHeight = outer.clientHeight / h;
      setFitScale(Math.max(0.1, Math.min(byWidth, byHeight, 1)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={outerRef}
        className={`h-full min-h-0 w-full ${zoom ? "overflow-auto overscroll-contain" : "overflow-hidden"} flex items-start justify-center`}
      >
        <div style={{ width: DESKTOP_DESIGN_WIDTH * scale, height: contentHeight * scale }} className="shrink-0">
          <div
            ref={innerRef}
            style={{ width: DESKTOP_DESIGN_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            <TemplateMockup mode="desktop" tpl={tpl} />
          </div>
        </div>
      </div>
      {interactive && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-neutral-900/85 p-1 text-white shadow-lg">
          <button type="button" aria-label="Diminuir zoom" className="rounded-full p-2 hover:bg-white/15"
            onClick={() => setZoom(Math.max(fitScale, scale - 0.15))}>
            <ZoomOut className="h-4 w-4" />
          </button>
          <button type="button" className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold hover:bg-white/15"
            onClick={() => setZoom(zoom ? null : Math.max(0.6, fitScale * 1.8))}>
            <Maximize2 className="h-3.5 w-3.5" /> {zoom ? "Ajustar" : "Ampliar e rolar"}
          </button>
          <button type="button" aria-label="Aumentar zoom" className="rounded-full p-2 hover:bg-white/15"
            onClick={() => setZoom(Math.min(1.2, scale + 0.15))}>
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function MobilePreview({ tpl }: { tpl: BlogTemplate }) {
  return (
    <div className="flex h-full min-h-0 w-full justify-center overflow-hidden">
      <div className="h-full max-h-full w-[min(340px,calc(100vw-3rem))] overflow-y-auto overscroll-contain rounded-[2rem] shadow-xl [scrollbar-width:thin]">
        <TemplateMockup mode="mobile" tpl={tpl} />
      </div>
    </div>
  );
}

function TemplatesPage() {
  const [preview, setPreview] = useState<BlogTemplate | null>(null);
  const [mode, setMode] = useState<PreviewMode>("desktop");
  const [downloadingPro, setDownloadingPro] = useState(false);
  const fetchRole = useServerFn(getMyRole);
  const ownerDownload = useServerFn(getOwnerTemplateProDownload);
  const { data: roleData } = useQuery({
    queryKey: ["my-role"],
    queryFn: () => fetchRole(),
  });
  const isOwner = roleData?.isAdmin === true;

  async function handleOwnerDownload(tplId: string) {
    setDownloadingPro(true);
    try {
      const { downloadUrl } = await ownerDownload({
        data: { template: tplId === "titas" || tplId === "kawaii" || tplId === "cidadehoje" || tplId === "lojaviva" || tplId === "saborcasa" ? tplId : "jm" },
      });
      window.location.href = downloadUrl;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao baixar o Template Pro.");
    } finally {
      setDownloadingPro(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><LayoutTemplate className="h-6 w-6 text-primary" />Templates</h1>
        <p className="text-base text-muted-foreground">Descubra {TEMPLATES.length} modelos para Blogger e Blogspot. Toque num tema para ver no blog: apresentação, tutorial, download grátis e Pro.</p>
      </header>
      <section className="rounded-2xl border bg-card p-3 sm:p-5">
        <h2 className="mb-4 text-lg font-bold">{TEMPLATES.length} temas nesta lista <span className="ml-2 text-sm font-normal text-muted-foreground">Ir para um tema</span></h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {TEMPLATES.map((tpl,i)=>(
            <article key={tpl.id} className="overflow-hidden rounded-xl border bg-background shadow-sm">
              <a href={tpl.blogUrl} target="_blank" rel="noopener" className="block" aria-label={`Ver ${tpl.name} no blog`}>
                <img src={tpl.previewDesktop} alt={`Captura do template ${tpl.name}`} loading="lazy" className="aspect-[16/10] w-full object-cover object-top" />
                <div className="p-2.5 text-sm sm:p-3 sm:text-base"><span className="text-muted-foreground">{i+1}</span> <strong>{tpl.name}</strong></div>
              </a>
              <div className="flex flex-wrap gap-1.5 px-2.5 pb-3 sm:px-3">
                <a className="rounded-full border px-2.5 py-1 text-xs font-semibold" href={tpl.demoUrl} target="_blank" rel="noopener">Demo</a>
                <a className="rounded-full border px-2.5 py-1 text-xs font-semibold" href={downloadUrl(tpl.id)} download>Baixar grátis</a>
                <a className="rounded-full bg-[#673ab7] px-2.5 py-1 text-xs font-semibold text-white" href={buyUrl(tpl.id)}>Comprar Pro</a>
                {isOwner && <button className="rounded-full border px-2.5 py-1 text-xs font-semibold" onClick={()=>handleOwnerDownload(tpl.id)} disabled={downloadingPro}>Pro (dono)</button>}
              </div>
            </article>))}
        </div>
      </section>
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="flex h-[92dvh] max-h-[92dvh] w-[calc(100vw-1rem)] flex-col overflow-hidden p-4 sm:max-w-6xl sm:p-6">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="pr-2 leading-snug">{preview?.name} — prévia</DialogTitle>
            <DialogDescription>
              Assim fica a página inicial do seu blog com este template. Gostou? Baixe e aprenda a
              instalar e editar passo a passo no blog MonZart.
            </DialogDescription>
          </DialogHeader>
          <div className="flex shrink-0 justify-center gap-2">
            <Button variant={mode === "desktop" ? "hero" : "outline"} size="sm" onClick={() => setMode("desktop")}>
              <Monitor className="mr-2 h-4 w-4" />
              Desktop
            </Button>
            <Button variant={mode === "mobile" ? "hero" : "outline"} size="sm" onClick={() => setMode("mobile")}>
              <Smartphone className="mr-2 h-4 w-4" />
              Celular
            </Button>
          </div>
          <div className="min-h-0 flex-1">
            {mode === "desktop" ? <ScaledDesktopPreview tpl={preview ?? TEMPLATES[0]} interactive /> : <MobilePreview tpl={preview ?? TEMPLATES[0]} />}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPreview(null)}>
              <X className="mr-2 h-4 w-4" />
              Fechar
            </Button>
            <Button asChild className="h-11 bg-emerald-500 px-6 text-base font-semibold text-white shadow hover:bg-emerald-600">
              <a href={downloadUrl(preview?.id ?? "jm")} download>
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
