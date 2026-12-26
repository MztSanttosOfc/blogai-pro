import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowRight, BookOpen, Heart, LayoutTemplate, Share2, Sparkles } from "lucide-react";

const SITE_URL = "https://monzart.com.br";
const BLOG_URL = "https://blog.monzart.com.br";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Júnnior MonZart — Tutoriais Blogger, SEO e Monetização" },
      { name: "description", content: "Blog, tutoriais de Blogger, SEO, monetização, templates e a ferramenta BlogAI Pro, criados por Júnnior MonZart em Aracaju." },
      { property: "og:title", content: "Júnnior MonZart — Blogger, SEO e Monetização" },
      { property: "og:description", content: "Artigos práticos sobre Blogger, SEO e monetização, templates para Blogger e a ferramenta BlogAI Pro." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:image", content: `${SITE_URL}/og-image.jpg` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: `${SITE_URL}/` },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,700;1,9..144,900&display=swap" },
    ],
  }),
  component: MonzartHomePage,
});

const ARTICLES = [
  {
    category: "Tutoriais",
    date: "22 de dezembro",
    title: "Artigos relacionados no Blogger: segure o leitor",
    description: "Como mostrar textos do mesmo assunto no fim de cada post, com capa e título clicável, para o leitor continuar no blog.",
    url: `${BLOG_URL}/2026/12/artigos-relacionados-blogger.html`,
    cover: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiDeLcYoGQg7SEm5u4XwDTgyzn5Eh9-FJJnTfVQC5L282lLvKZFZ28Tnm5RlVS2LLGYRvfSvUDPXLAFOBCObBJnWrz0vzQrkoGhe8_N0Z_gLQQfzygWZ8lTyNkTFx8pSosPxcJEw7jT7NhQAb6KhiVps7pIYZt4HB1oAxJ78WBk3n0TOWW-ppcVRtWNrcFb/s1600-rw/inspirado-3-capa.webp",
    coverAlt: "Capa do artigo sobre artigos relacionados no Blogger",
    tags: ["#blogger", "#tutoriais", "#leitura"],
  },
  {
    category: "Redes sociais",
    date: "22 de dezembro",
    title: "Como ganhar dinheiro nas redes sociais sem cair em promessa fácil",
    description: "O caminho real, sem botão mágico e sem atalho vendido por anúncio: audiência que confia e oferta honesta.",
    url: `${BLOG_URL}/2026/12/dinheiro-redes-sociais.html`,
    cover: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjkSgu561nIr5qbndfXMh_VP88DkKdg7h4txuvnu3Qdlp3aEZMyi5KGQI3Ie0UVdl-z19AKWf-wWKtrHbjxnyoo_TlLezN9SL8lwJtKI3I-bXBYy69ghYe9UtWFPrpBYotlbzJMKH2EblKn8eqa3_hJ9OkgxJMa-sba6AHg2RXknzvFc7Pm8e59Ue3mSVsO/s1280-rw/07-redes.jpg",
    coverAlt: "Capa do artigo sobre ganhar dinheiro nas redes sociais",
    tags: ["#redessociais", "#monetização", "#blog"],
  },
  {
    category: "Tutoriais",
    date: "21 de dezembro",
    title: "Como criar postagem no Blogger e aparecer no Google",
    description: "Do tema à indexação: título claro, marcador, descrição de pesquisa e conferência no celular antes de publicar.",
    url: `${BLOG_URL}/2026/12/criar-postagem-blogger-aparecer-google.html`,
    cover: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhKJwu_if0RYu96rC9fe-w_NYpZp0V6Om2UVTfaRj78Kp0j-PYvW281Dyy8nWk9sBWmP8dvCyao9MhR1l6QOqwRSXtlGIs3KR9mqCMtoTJIz29zPuKHluuqiPa1KfMmEW9tC2HfDPuokt-Tj26WQsJTfqHIK5APH-Efo6qJp3X6ZMJsS3ep-zNDIUKy33-t/s1600-rw/inspirado-1-capa.webp",
    coverAlt: "Capa do artigo sobre criar postagem no Blogger",
    tags: ["#blogger", "#seo", "#google"],
  },
  {
    category: "Monetização",
    date: "20 de dezembro",
    title: "Como ganhar dinheiro com blog no Blogger em 2026",
    description: "Quem paga não é a plataforma: é o tráfego qualificado. O que construir antes de pensar em monetização.",
    url: `${BLOG_URL}/2026/12/como-ganhar-dinheiro-com-blog-no-blogger.html`,
    cover: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjcnF9WLXA9SoEvjBJOrw4-9Sunb8q_rFjyKCAFKcPtL5T4rMRYDy8GcR3EfmTLZD0ajxygtQK5ioQRVeTr0xUHD4m6zITpRoefsPDrngqjiZRhviJEQ50LzNKCqPoDZoqVC42HrYo2MRifaTxHSGbHcuXYw2KY_UnjtOTDGaZ-RTHjISZfr7FeCXioARGi/s1600-rw/media-generation-edite-a-primeira-imagem-manten-0-db39be90-1a4b-453b-a1ba-08a72af80002.webp",
    coverAlt: "Capa do artigo sobre ganhar dinheiro com blog no Blogger",
    tags: ["#monetização", "#adsense", "#blogger"],
  },
  {
    category: "Templates",
    date: "21 de dezembro",
    title: "SaborCasa Template para Blogger: blog de receitas",
    description: "Template de receitas com cards, tempo e porções, feito para blog de comida caseira no Blogger.",
    url: `${BLOG_URL}/2026/12/saborcasa-template-para-blogger-blog-de.html`,
    cover: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1260&h=750&q=80",
    coverAlt: "Capa do artigo sobre o template SaborCasa para Blogger",
    tags: ["#templates", "#receitas", "#blogger"],
  },
  {
    category: "Templates",
    date: "21 de dezembro",
    title: "LojaViva Template para Blogger: loja com carrinho e WhatsApp",
    description: "Vitrine de vendas simples no Blogger, com carrinho e pedido pelo WhatsApp.",
    url: `${BLOG_URL}/2026/12/lojaviva-template-para-blogger-loja-com.html`,
    cover: "https://images.pexels.com/photos/34149594/pexels-photo-34149594/free-photo-of-vibrant-mediterranean-souvenir-shop-display.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1",
    coverAlt: "Capa do artigo sobre o template LojaViva para Blogger",
    tags: ["#templates", "#loja", "#whatsapp"],
  },
];


let likesPromise: Promise<{ counts: Record<string, number>; liked: string[] }> | null = null;

function getDeviceId(): string {
  try {
    let id = localStorage.getItem("monzart-device-id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("monzart-device-id", id);
    }
    return id;
  } catch {
    return "visitante-sem-armazenamento";
  }
}

function fetchLikes() {
  if (!likesPromise) {
    likesPromise = fetch(`/api/public/likes?device=${encodeURIComponent(getDeviceId())}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("likes"))))
      .catch(() => ({ counts: {}, liked: [] }));
  }
  return likesPromise;
}

function ArticleActions({ article, showToast }: { article: (typeof ARTICLES)[number]; showToast: (message: string) => void }) {
  const slug = article.url.split("/").filter(Boolean).pop()?.replace(/\.html$/, "") ?? article.title;
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchLikes().then((data) => {
      if (!alive) return;
      setCount(data.counts[slug] ?? 0);
      setLiked(data.liked.includes(slug));
    });
    return () => { alive = false; };
  }, [slug]);

  const toggleLike = async () => {
    if (busy) return;
    const next = !liked;
    setBusy(true);
    setLiked(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      const r = await fetch("/api/public/likes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, device: getDeviceId(), liked: next }),
      });
      if (!r.ok) throw new Error("likes");
      const data = await r.json();
      setCount(data.count);
      setLiked(data.liked);
      likesPromise = null;
      showToast(next ? "Você curtiu este artigo ❤" : "Curtida removida");
    } catch {
      setLiked(!next);
      setCount((c) => Math.max(0, c + (next ? -1 : 1)));
      showToast("Não consegui registrar a curtida agora");
    } finally {
      setBusy(false);
    }
  };

  const shareArticle = async () => {
    const data = { title: article.title, text: article.title, url: article.url };
    try {
      if (navigator.share) {
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(article.url);
        showToast("Link copiado para compartilhar");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(article.url);
        showToast("Link copiado para compartilhar");
      } catch {
        showToast("Não consegui compartilhar agora");
      }
    }
  };

  const buttonClass = "grid h-[46px] min-w-[46px] place-items-center rounded-[14px] border px-3 transition active:scale-95";

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={liked ? "Descurtir este artigo" : "Curtir este artigo"}
        aria-pressed={liked}
        onClick={toggleLike}
        className={`${buttonClass} ${liked ? "border-[#ffc2d6] bg-[#fff0f5] text-[#e11d63]" : "border-[#e3d9ff] bg-[#f7f3ff] text-[#6d28d9] hover:bg-[#efe8ff]"}`}
      >
        <span className="inline-flex items-center gap-1.5 font-extrabold">
          <Heart className="h-[21px] w-[21px]" fill={liked ? "#e11d63" : "none"} />
          <span className="tabular-nums">{count}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label="Compartilhar este artigo"
        onClick={shareArticle}
        className={`${buttonClass} border-[#e3d9ff] bg-[#f7f3ff] text-[#6d28d9] hover:bg-[#efe8ff]`}
      >
        <Share2 className="h-[21px] w-[21px]" />
      </button>
    </div>
  );
}

function MonzartHomePage() {
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2400);
  };

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <header className="container mx-auto px-6 pt-10 pb-8 text-center border-b border-violet-100">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-violet-600">Blog • Ferramenta • Templates</p>
        <a
          href="/"
          className="mt-3 block text-[44px] leading-[1.02] font-black italic tracking-tight bg-gradient-to-r from-[#17122b] via-violet-700 to-blue-600 bg-clip-text text-transparent sm:text-[52px] md:text-6xl"
          style={{ fontFamily: "'Fraunces', Georgia, serif" }}
        >
          Júnnior MonZart
        </a>
        <div className="mx-auto mt-4 mb-6 h-[5px] w-[92px] rounded-full bg-gradient-to-r from-violet-600 to-blue-600" />
        <nav className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-violet-200 bg-violet-50 p-1.5 shadow-[0_10px_28px_rgba(109,40,217,0.12)] text-sm font-bold sm:text-[15px]">
          <a className="rounded-full px-3 py-2.5 hover:bg-white hover:text-violet-700 sm:px-3.5" href={BLOG_URL}>Blog</a>
          <Link className="rounded-full px-3 py-2.5 hover:bg-white hover:text-violet-700 sm:px-3.5" to="/blogai-pro">BlogAI Pro</Link>
          <a className="rounded-full px-3 py-2.5 hover:bg-white hover:text-violet-700 sm:px-3.5" href={`${BLOG_URL}/search/label/Templates`}>Templates</a>
          <Link className="rounded-full px-3 py-2.5 hover:bg-white hover:text-violet-700 sm:px-3.5" to="/legal/sobre">Sobre</Link>
          <Link className="rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-white hover:opacity-90" to="/login">Entrar</Link>
        </nav>
      </header>

      <main className="container mx-auto px-6 pb-24">
        <section className="max-w-4xl mx-auto text-center pt-10 pb-16 space-y-7">
          <p className="text-sm font-bold uppercase tracking-widest text-violet-600">Blogger • SEO • Monetização</p>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.1]">Tutoriais de Blogger feitos por quem usa o Blogger todos os dias.</h1>
          <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            Eu sou Júnnior MonZart, de Aracaju. No blog Monzart ensino Blogger, SEO e monetização com a experiência real de quem constrói, erra, corrige e continua. Aqui você também encontra meus templates para Blogger e a ferramenta BlogAI Pro.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-2">
            <Button asChild size="xl" className="h-14 px-10 text-lg bg-violet-600 hover:bg-violet-700 text-white">
              <a href={BLOG_URL}>Ler o blog <ArrowRight className="ml-2 w-5 h-5" /></a>
            </Button>
            <Button asChild variant="outline" size="xl" className="h-14 px-10 text-lg border-2">
              <Link to="/blogai-pro">Conhecer o BlogAI Pro</Link>
            </Button>
          </div>
        </section>

        <section className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 pb-20">
          <article className="relative overflow-hidden rounded-[28px] border border-[#e9e2ff] bg-white shadow-[0_22px_48px_rgba(76,29,149,0.16)]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(92deg,#7c3aed,#2563eb)]" />
            <div className="absolute -right-[70px] -top-[70px] h-[190px] w-[190px] rounded-full bg-[#ddd6fe] opacity-90 blur-[8px]" />
            <div className="relative p-7 pt-8 flex h-full flex-col">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-[linear-gradient(92deg,#7c3aed,#2563eb)] text-white shadow-[0_14px_28px_rgba(124,58,237,0.30)]">
                  <BookOpen className="h-8 w-8" />
                </div>
                <span className="ml-auto whitespace-nowrap rounded-full border border-[#ddd2ff] bg-[#f1edff] px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">Leia grátis</span>
              </div>
              <h2 className="mt-5 text-[30px] font-extrabold tracking-tight text-[#17122b]">Blog Monzart</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-[#5f5874]">Tutoriais e dicas de Blogger, SEO e monetização, escritos para quem está construindo o próprio blog.</p>
              <div className="mt-[18px] mb-5 flex flex-wrap gap-2">
                {["Blogger", "SEO", "AdSense"].map((chip) => (
                  <span key={chip} className="rounded-full border border-[#e7deff] bg-[#f6f3ff] px-3 py-1.5 text-[13px] font-bold text-[#342a55]">{chip}</span>
                ))}
              </div>
              <a href={BLOG_URL} className="mt-auto flex items-center justify-between rounded-2xl bg-[linear-gradient(92deg,#7c3aed,#2563eb)] px-[18px] py-4 text-[17px] font-extrabold text-white shadow-[0_14px_28px_rgba(124,58,237,0.30)] hover:opacity-90">
                Ler o blog <span className="text-[22px] leading-none">→</span>
              </a>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-[28px] border border-[#e9e2ff] bg-white shadow-[0_22px_48px_rgba(76,29,149,0.16)]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(92deg,#6d28d9,#db2777_58%,#2563eb)]" />
            <div className="absolute -right-[70px] -top-[70px] h-[190px] w-[190px] rounded-full bg-[#fbcfe8] opacity-90 blur-[8px]" />
            <div className="relative p-7 pt-8 flex h-full flex-col">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-[linear-gradient(92deg,#6d28d9,#db2777_58%,#2563eb)] text-white shadow-[0_14px_28px_rgba(190,24,93,0.26)]">
                  <Sparkles className="h-8 w-8" />
                </div>
                <span className="ml-auto whitespace-nowrap rounded-full border border-[#fbcfe8] bg-[#fdf2f8] px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#be185d]">Ferramenta</span>
              </div>
              <h2 className="mt-5 text-[30px] font-extrabold tracking-tight text-[#17122b]">BlogAI Pro</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-[#5f5874]">Ferramenta de inteligência artificial para criar conteúdo para Blogger com SEO, feita por Júnnior MonZart.</p>
              <div className="mt-[18px] mb-5 flex flex-wrap gap-2">
                {["Artigos com IA", "SEO", "Blogger"].map((chip) => (
                  <span key={chip} className="rounded-full border border-[#e7deff] bg-[#f6f3ff] px-3 py-1.5 text-[13px] font-bold text-[#342a55]">{chip}</span>
                ))}
              </div>
              <Link to="/blogai-pro" className="mt-auto flex items-center justify-between rounded-2xl bg-[linear-gradient(92deg,#6d28d9,#db2777_58%,#2563eb)] px-[18px] py-4 text-[17px] font-extrabold text-white shadow-[0_14px_28px_rgba(190,24,93,0.26)] hover:opacity-90">
                Conhecer o BlogAI Pro <span className="text-[22px] leading-none">→</span>
              </Link>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-[28px] border border-[#e9e2ff] bg-white shadow-[0_22px_48px_rgba(76,29,149,0.16)]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[linear-gradient(92deg,#2563eb,#0891b2_55%,#7c3aed)]" />
            <div className="absolute -right-[70px] -top-[70px] h-[190px] w-[190px] rounded-full bg-[#bae6fd] opacity-90 blur-[8px]" />
            <div className="relative p-7 pt-8 flex h-full flex-col">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-[linear-gradient(92deg,#2563eb,#0891b2_55%,#7c3aed)] text-white shadow-[0_14px_28px_rgba(37,99,235,0.28)]">
                  <LayoutTemplate className="h-8 w-8" />
                </div>
                <span className="ml-auto whitespace-nowrap rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#1d4ed8]">Demo ao vivo</span>
              </div>
              <h2 className="mt-5 text-[30px] font-extrabold tracking-tight text-[#17122b]">Templates Blogger</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-[#5f5874]">Templates para Blogger com demonstração ao vivo, versão grátis e versão Pro sem créditos.</p>
              <div className="mt-[18px] mb-5 flex flex-wrap gap-2">
                {["Grátis", "Pro R$ 25", "Demo real"].map((chip) => (
                  <span key={chip} className="rounded-full border border-[#e7deff] bg-[#f6f3ff] px-3 py-1.5 text-[13px] font-bold text-[#342a55]">{chip}</span>
                ))}
              </div>
              <a href={`${BLOG_URL}/search/label/Templates`} className="mt-auto flex items-center justify-between rounded-2xl bg-[linear-gradient(92deg,#2563eb,#0891b2_55%,#7c3aed)] px-[18px] py-4 text-[17px] font-extrabold text-white shadow-[0_14px_28px_rgba(37,99,235,0.28)] hover:opacity-90">
                Ver templates <span className="text-[22px] leading-none">→</span>
              </a>
            </div>
          </article>
        </section>

        <section className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.26em] text-violet-600 mb-2">Do blog</p>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">Artigos recentes</h2>
            </div>
            <a className="rounded-full border border-[#e3d9ff] bg-white px-4 py-2.5 text-sm font-extrabold text-violet-700 shadow-[0_8px_20px_rgba(76,29,149,0.10)] hover:bg-violet-50" href={BLOG_URL}>Ver todos →</a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ARTICLES.map((article) => (
              <article key={article.url} className="flex flex-col overflow-hidden rounded-[26px] border border-[#e9e2ff] bg-white shadow-[0_24px_52px_rgba(76,29,149,0.15)]">
                <div className="flex items-center gap-3 px-[18px] pb-3.5 pt-4">
                  <div aria-hidden="true" className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[15px] bg-[linear-gradient(135deg,#7c3aed,#2563eb)] text-[19px] font-black italic text-white shadow-[0_10px_22px_rgba(124,58,237,0.32)]" style={{ fontFamily: "'Fraunces', Georgia, serif" }}>JM</div>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-[#17122b]">Júnnior MonZart</p>
                    <p className="mt-0.5 text-[13px] text-[#8a84a3]">{article.date}</p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-full border border-[#ddd2ff] bg-[#f1edff] px-2.5 py-[7px] text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#6d28d9]">{article.category}</span>
                </div>
                <a href={article.url} aria-label={article.title}>
                  <img className="block aspect-video w-full bg-[#e9e2ff] object-cover" src={article.cover} alt={article.coverAlt} loading="lazy" />
                </a>
                <div className="flex flex-1 flex-col px-5 pb-[18px] pt-5">
                  <h3 className="text-[27px] font-bold leading-[1.16] tracking-[-0.015em] text-[#17122b]" style={{ fontFamily: "'Fraunces', Georgia, serif" }}>
                    <a className="hover:text-violet-700" href={article.url}>{article.title}</a>
                  </h3>
                  <p className="mt-2.5 flex-1 text-base leading-[1.58] text-[#5f5874]">{article.description}</p>
                  <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1">
                    {article.tags.map((tag) => (
                      <span key={tag} className="text-[13px] font-bold text-[#7c6aa8]">{tag}</span>
                    ))}
                  </div>
                  <div className="mt-[18px] flex items-center justify-between gap-3.5 border-t border-[#f0ebff] pt-4">
                    <a className="inline-flex items-center gap-2 rounded-[14px] bg-[linear-gradient(92deg,#7c3aed,#2563eb)] px-4 py-3 text-[15px] font-extrabold text-white shadow-[0_12px_24px_rgba(124,58,237,0.28)] hover:opacity-90" href={article.url}>➤ VER CONTEÚDO</a>
                    <ArticleActions article={article} showToast={showToast} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <a
          href={BLOG_URL}
          className="mx-auto mt-10 block max-w-3xl rounded-[22px] border-[1.5px] border-[#ddd0ff] bg-white p-5 text-center shadow-[0_18px_40px_rgba(76,29,149,0.12)] hover:bg-violet-50"
        >
          <span className="flex items-center justify-center gap-2.5 text-lg font-extrabold text-[#4c1d95]">
            <span aria-hidden="true" className="grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-[linear-gradient(92deg,#7c3aed,#2563eb)] text-lg text-white">➤</span>
            Ver outros posts no blog
          </span>
          <span className="mt-2 block text-sm leading-relaxed text-[#8a84a3]">Tem muito mais tutorial de Blogger, SEO e monetização esperando por você.</span>
        </a>

        <section className="mx-auto max-w-3xl pt-20">
          <div className="relative overflow-hidden rounded-[30px] border border-[#e6dcff] bg-white px-6 pb-8 pt-10 text-center shadow-[0_28px_60px_rgba(76,29,149,0.17)] sm:px-10">
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[7px] bg-[linear-gradient(92deg,#7c3aed,#2563eb,#06b6d4)]" />
            <div aria-hidden="true" className="absolute -right-[110px] -top-[120px] h-[230px] w-[230px] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.18),transparent_68%)]" />
            <img
              className="relative z-[1] mx-auto h-32 w-32 rounded-full border-[5px] border-white object-cover shadow-[0_16px_34px_rgba(76,29,149,0.28),0_0_0_3px_#ddd0ff]"
              src="https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjkteeru6Ov8Hnk9gSqTZ8OefDcoZhIgQhDtamQho5XpGnjlTOlp4mSuSxEoXdEMJRfmZGmVwIWEUlj4uK6yqZCV00HiIxRKx1HTz8PD51V_0U6aa4vHwiQnf1YLxyrsxgBlvtgojC-ifoBEZrBBqLwyGm7lxGDJE-sXmlu51p5SaRLu7FPD2_nG5ek/s1136/1000317688.png"
              alt="Foto de Júnnior MonZart"
              loading="lazy"
            />
            <h2
              className="relative z-[1] mt-5 bg-gradient-to-r from-[#4c1d95] via-violet-700 to-blue-600 bg-clip-text text-4xl font-black italic tracking-tight text-transparent"
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              Júnnior MonZart
            </h2>
            <p className="relative z-[1] mt-1 text-[13px] font-bold uppercase tracking-[0.08em] text-[#8a84a3]">Blogger • SEO • Monetização</p>
            <p className="relative z-[1] mx-auto mb-6 mt-[18px] max-w-2xl text-base leading-relaxed text-[#5f5874] sm:text-lg">
              Júnnior MonZart escreve sobre Blogger, SEO e monetização a partir da prática: blog pelo celular, template que quebra, conta trocada, reprovação e correção. Nada de promessa fácil, o caminho mostrado é o que ele mesmo está fazendo.
            </p>
            <a
              className="relative z-[1] flex items-center justify-center gap-2.5 rounded-2xl bg-[linear-gradient(92deg,#7c3aed,#2563eb)] px-5 py-4 font-extrabold text-white shadow-[0_14px_28px_rgba(124,58,237,0.30)] hover:opacity-90"
              href={`${BLOG_URL}/p/sobre-nos.html`}
            >
              Conhecer a história completa <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="relative border-t border-[#e9e2ff] bg-white text-center">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[5px] bg-[linear-gradient(92deg,#7c3aed,#2563eb,#06b6d4)]" />
        <div className="container mx-auto px-6 pb-9 pt-10">
          <p
            className="bg-gradient-to-r from-[#4c1d95] via-violet-700 to-blue-600 bg-clip-text text-[29px] font-black italic text-transparent"
            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
          >
            Júnnior MonZart
          </p>
          <p className="mb-6 mt-2 text-sm text-[#8a84a3]">Blog, templates para Blogger e BlogAI Pro.</p>
          <nav className="mx-auto flex max-w-xl flex-wrap justify-center gap-2.5 text-sm font-bold">
            <a className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" href={BLOG_URL}>Blog</a>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/blogai-pro">BlogAI Pro</Link>
            <a className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" href={`${BLOG_URL}/search/label/Templates`}>Templates</a>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/legal/sobre">Sobre</Link>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/legal/privacidade">Privacidade</Link>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/legal/termos">Termos</Link>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/legal/cookies">Cookies</Link>
            <a className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" href={`${BLOG_URL}/p/contato.html`}>Contato</a>
            <Link className="rounded-full border border-[#e9e2ff] bg-[#f7f3ff] px-4 py-2.5 text-[#4c1d95] hover:bg-violet-100" to="/suporte">Suporte</Link>
          </nav>
          <p className="mt-7 text-[13px] text-[#a49dc0]">© {new Date().getFullYear()} Júnnior MonZart. Todos os direitos reservados.</p>
        </div>
      </footer>
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#17122b] px-[18px] py-3 font-bold text-white shadow-2xl transition-all duration-300 ${toast ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-20 opacity-0"}`}
      >
        {toast}
      </div>
      <CookieNotice />
    </div>
  );
}

function CookieNotice() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("monzart_cookie_consent") === "1") setVisible(false);
    } catch {
      /* mantém visível */
    }
  }, []);
  if (!visible) return null;
  return (
    <div role="dialog" aria-label="Aviso de cookies" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl rounded-2xl border border-border bg-card p-5 shadow-2xl sm:inset-x-6">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Usamos cookies para manter o site funcionando, lembrar suas preferências e medir a audiência. Ao continuar navegando, você concorda com o uso conforme nossa{" "}
        <Link className="font-semibold text-violet-600 hover:underline" to="/legal/cookies">Política de Cookies</Link>.
      </p>
      <div className="mt-4 flex justify-end">
        <Button
          className="bg-violet-600 hover:bg-violet-700 text-white"
          onClick={() => {
            try { localStorage.setItem("monzart_cookie_consent", "1"); } catch { /* ignore */ }
            setVisible(false);
          }}
        >
          Entendi
        </Button>
      </div>
    </div>
  );
}
