import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { BrandLogo } from "@/components/BrandLogo";
import { 
  Sparkles, 
  Search, 
  Send, 
  Globe, 
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Check,
  ChevronLeft,
  ChevronRight,
  Play
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { APP_INFO } from "@/lib/app-info";

const SITE_URL = "https://app.monzart.com.br";

export const Route = createFileRoute("/blogai-pro")({
  head: () => ({
    meta: [
      { title: "BlogAI Pro — IA Premium para Blogueiros Profissionais" },
      {
        name: "description",
        content: "Crie artigos com IA para Blogger e WordPress. Gere, revise, agende e publique. Teste com 10 artigos grátis, sem cartão.",
      },
      { property: "og:title", content: "BlogAI Pro — Inteligência Artificial para Blogger e WordPress" },
      { property: "og:description", content: "Gere artigos otimizados para SEO e publique em segundos no seu blog." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/blogai-pro` },
      { property: "og:image", content: `${SITE_URL}/og-image.jpg` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/blogai-pro` }],
  }),
  component: ProfessionalLandingPage,
});

const FEATURES = [
  {
    icon: Sparkles,
    title: "IA para Blogger e WordPress",
    desc: "Artigos no formato do seu blog: publique no Blogger ou pelo plugin oficial no WordPress.",
  },
  {
    icon: Search,
    title: "SEO Inteligente",
    desc: "Otimização automática de palavras-chave e tags.",
  },
  {
    icon: Send,
    title: "Publicação Automática",
    desc: "Envio direto para seu blog com apenas um clique.",
  },
  {
    icon: Globe,
    title: "Integração com Google",
    desc: "Conexão oficial e segura com Search Console.",
  },
];

const PUBLIC_PLANS = [
  {
    name: "Gratuito",
    description: "Para conhecer a plataforma",
    price: "R$ 0",
    period: "teste único",
    features: [
      "10 créditos de boas-vindas = 10 artigos sem imagens (uma única vez, sem renovação mensal)",
      "Gerador de SEO básico",
      "Biblioteca de artigos",
      "Exportar texto",
    ],
    cta: "Começar gratuitamente",
    to: "/signup" as const,
    badge: null,
    cardClassName: "border-border bg-card text-card-foreground",
    mutedClassName: "text-muted-foreground",
    buttonClassName:
      "border-violet-600 bg-transparent text-violet-700 hover:bg-violet-50 hover:text-violet-700",
    buttonVariant: "outline" as const,
  },
  {
    name: "Pro",
    description: "Para blogueiros que publicam com frequência",
    price: "R$ 49",
    period: "/mês",
    features: [
      "150 créditos a cada 30 dias: 150 artigos sem imagens ou 50 artigos com imagens",
      "SEO avançado + FAQ + Tags",
      "Múltiplos idiomas e tons",
      "Publicação no Blogger e WordPress",
      "Suporte prioritário",
    ],
    cta: "Assinar o Pro",
    to: "/pricing" as const,
    badge: "MAIS POPULAR",
    cardClassName:
      "border-transparent bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-xl shadow-violet-500/25",
    mutedClassName: "text-white/85",
    buttonClassName: "bg-white text-violet-700 hover:bg-white/90 hover:text-violet-700",
    buttonVariant: "default" as const,
  },
  {
    name: "Premium",
    description: "Para profissionais e agências",
    price: "R$ 129",
    period: "/mês",
    features: [
      "Artigos sem imagens ilimitados; até 100 artigos com imagens por mês (depois disso, gera sem imagens ou aguarda o próximo mês)",
      "Tudo do plano Pro",
      "Agendamento automático",
      "Otimização de monetização",
      "Suporte prioritário",
    ],
    cta: "Assinar o Premium",
    to: "/pricing" as const,
    badge: "MAIS COMPLETO",
    cardClassName: "border-slate-800 bg-slate-950 text-white shadow-xl shadow-slate-950/20",
    mutedClassName: "text-white/80",
    buttonClassName: "bg-yellow-400 text-yellow-950 hover:bg-yellow-300 hover:text-yellow-950",
    buttonVariant: "default" as const,
  },
];

const PROVA_REAL_SLIDES = [
  {
    src: "/prova-real-painel.webp",
    titulo: "Painel",
    legenda: "Seus artigos, créditos e plano num lugar só.",
    alt: "Print real do painel do BlogAI Pro com artigos gerados, créditos disponíveis e plano atual",
  },
  {
    src: "/prova-real-gerador.webp",
    titulo: "Gerador",
    legenda: "Você escolhe o tema e o modo: Inteligente, Automático ou Avançado.",
    alt: "Print real do gerador de artigos do BlogAI Pro com os modos Inteligente, Automático e Avançado",
  },
  {
    src: "/prova-real-artigo-gerado.webp",
    titulo: "Artigo gerado",
    legenda: "Artigo real gerado na ferramenta, com estrutura, FAQ e tags para revisar.",
    alt: "Print real de artigo gerado no BlogAI Pro, com título, texto e abas de estrutura, FAQ e tags",
  },
  {
    src: "/prova-real-biblioteca.webp",
    titulo: "Biblioteca",
    legenda: "Tudo salvo para revisar, editar e publicar quando aprovar.",
    alt: "Print real da biblioteca do BlogAI Pro com os artigos salvos e opções de ver, editar e publicar",
  },
];

function ProvaRealContainer() {
  const [slide, setSlide] = useState(0);
  const [videoAberto, setVideoAberto] = useState(false);
  const toqueX = useRef<number | null>(null);
  const total = PROVA_REAL_SLIDES.length;
  const irPara = (i: number) => setSlide(((i % total) + total) % total);
  const atual = PROVA_REAL_SLIDES[slide];

  return (
    <div className="mt-10 flex flex-col gap-6">
      {/* Slides dos prints reais, em cima e em toda a largura da seção */}
      <div className="w-full overflow-hidden rounded-3xl border border-violet-500/30 bg-slate-950/80 shadow-xl shadow-violet-950/30">
        <div
          className="relative touch-pan-y select-none"
          onTouchStart={(e) => { toqueX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (toqueX.current === null) return;
            const dx = e.changedTouches[0].clientX - toqueX.current;
            if (Math.abs(dx) > 40) irPara(slide + (dx < 0 ? 1 : -1));
            toqueX.current = null;
          }}
        >
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${slide * 100}%)` }}
          >
            {PROVA_REAL_SLIDES.map((s) => (
              <div
                key={s.src}
                className="flex w-full shrink-0 justify-center bg-gradient-to-br from-violet-950/60 via-slate-950 to-blue-950/60 px-4 pt-4 sm:px-6 sm:pt-6"
              >
                <img
                  src={s.src}
                  alt={s.alt}
                  width={640}
                  height={906}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="aspect-[640/906] w-full max-w-xl rounded-t-2xl object-cover object-top shadow-2xl shadow-black/40"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => irPara(slide - 1)}
            aria-label="Print anterior"
            className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur transition hover:bg-violet-600"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => irPara(slide + 1)}
            aria-label="Próximo print"
            className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur transition hover:bg-violet-600"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
          <span className="absolute right-3 top-3 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
            {slide + 1}/{total}
          </span>
        </div>
        <div className="space-y-3 p-5 text-left">
          <p className="font-display text-lg font-extrabold text-white">{atual.titulo}</p>
          <p className="text-sm leading-relaxed text-white/75">{atual.legenda}</p>
          <div className="flex items-center gap-2" role="tablist" aria-label="Prints da ferramenta">
            {PROVA_REAL_SLIDES.map((s, i) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={i === slide}
                aria-label={`Ver print: ${s.titulo}`}
                onClick={() => irPara(i)}
                className={`h-2.5 rounded-full transition-all ${i === slide ? "w-8 bg-gradient-to-r from-violet-500 to-blue-500" : "w-2.5 bg-white/30 hover:bg-white/60"}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Contêiner exclusivo do vídeo, separado abaixo dos slides */}
      <div className="w-full overflow-hidden rounded-3xl border border-violet-500/30 bg-slate-950/80 shadow-xl shadow-violet-950/30">
        <div className="relative aspect-video w-full">
          {videoAberto ? (
            <iframe
              src="https://www.youtube-nocookie.com/embed/moepADDrUz8?autoplay=1&rel=0"
              title="Como criar artigo com IA no Blogger | Conheça o BlogAI Pro (10 grátis)"
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => setVideoAberto(true)}
              aria-label="Assistir ao vídeo: Como criar artigo com IA no Blogger, conheça o BlogAI Pro"
              className="group absolute inset-0 block h-full w-full text-left"
            >
              <img
                src="/prova-real-video-capa.webp"
                alt="Capa do vídeo do BlogAI Pro no YouTube, com print real do artigo gerado na ferramenta"
                width={960}
                height={540}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" aria-hidden="true" />
              <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-xl shadow-violet-950/50 transition group-hover:scale-110">
                <Play className="ml-1 h-7 w-7 fill-current" aria-hidden="true" />
              </span>
              <span className="absolute bottom-4 left-5 right-5 font-display text-lg font-extrabold leading-tight text-white">
                Veja a ferramenta por dentro em 1 minuto
              </span>
            </button>
          )}
        </div>
        <div className="space-y-2 p-5 text-left">
          <p className="font-display text-lg font-extrabold text-white">Vídeo de demonstração</p>
          <p className="text-sm leading-relaxed text-white/75">
            Passeio real pelo painel, gerador, artigo gerado e biblioteca. O vídeo só carrega
            quando você toca no play, para a página continuar leve.
          </p>
          <a
            href="https://youtu.be/moepADDrUz8"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-300 hover:text-violet-200"
          >
            Abrir no YouTube <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}

export function ProfessionalLandingPage() {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduz) { video.pause(); return; }
    let alvo = 0, atual = 0, raf = 0;
    const desenha = () => {
      atual += (alvo - atual) * 0.08;
      const p = atual;
      video.style.transform = `translateY(${-50 + p * 10}%) translateX(${-p * 4}vw) scale(${1 + p * 0.06})`;
      video.style.opacity = String((window.innerWidth < 640 ? 0.9 : 0.95) - p * 0.12);
      if (Math.abs(alvo - atual) > 0.0005) raf = requestAnimationFrame(desenha);
    };
    const aoRolar = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      alvo = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(desenha);
    };
    aoRolar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    window.addEventListener("resize", aoRolar);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", aoRolar); window.removeEventListener("resize", aoRolar); };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#05051a] text-foreground selection:bg-primary/20 overflow-x-hidden">
      {/* Personagem em vídeo: fixo atrás, acompanha a rolagem da página inteira */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(60%_50%_at_85%_20%,rgba(124,58,237,.35),transparent_60%),radial-gradient(50%_40%_at_10%_80%,rgba(37,99,235,.28),transparent_60%),#05051a]">
        <video ref={videoRef} autoPlay muted loop playsInline preload="metadata" poster="/personagem-hero.webp" className="absolute right-[-30%] top-[38%] h-[58svh] w-auto opacity-80 [mask-image:linear-gradient(90deg,transparent_0,#000_22%),linear-gradient(180deg,transparent_0,#000_12%,#000_82%,transparent_100%)] [mask-composite:intersect] will-change-transform sm:right-[-4%] sm:top-1/2 sm:h-[88svh] sm:opacity-95">
          <source src="/personagem-loop.mp4" type="video/mp4" />
        </video>
      </div>

      {/* Hero com personagem animado (prévia aprovada) */}
      <style>{`
        @keyframes mz-breathe{0%,100%{transform:scale(1.06) translate3d(0,0,0)}50%{transform:scale(1.11) translate3d(-1.2%,-1%,0)}}
        @keyframes mz-scan{from{transform:translateY(-55%)}to{transform:translateY(55%)}}
        @keyframes mz-particles{to{background-position:130px -260px,-130px -380px}}
        @keyframes mz-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
        @keyframes mz-shine{to{background-position:200% 0}}
        .mz-character{animation:mz-breathe 9s ease-in-out infinite;will-change:transform}
        .mz-scan{animation:mz-scan 7s linear infinite}
        .mz-particles{animation:mz-particles 16s linear infinite}
        .mz-holo{animation:mz-float 5.5s ease-in-out infinite}
        .mz-grad{background:linear-gradient(90deg,#c4b5fd,#818cf8,#38bdf8);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:mz-shine 4s linear infinite}
        @media(prefers-reduced-motion:reduce){.mz-character,.mz-scan,.mz-particles,.mz-holo,.mz-grad{animation:none!important}.mz-character{transform:none}}
        /* Seções abaixo do hero: escuras e translúcidas, personagem visível rolando */
        .mz-below{color:#fff}
        .mz-below h2,.mz-below h3,.mz-below h4,.mz-below summary{text-shadow:0 2px 18px rgba(0,0,0,.65)}
        .mz-below .bg-card,.mz-below .bg-card\\/50,.mz-below .bg-white{background:rgba(9,9,38,.60)!important;backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px)}
        .mz-below .bg-card\\/30{background:rgba(5,5,26,.45)!important}
        .mz-below .bg-muted,.mz-below .bg-violet-50,.mz-below .bg-violet-100{background:rgba(124,58,237,.22)!important}
        .mz-below .text-muted-foreground{color:#cbd5e1!important}
        .mz-below .text-card-foreground{color:#fff!important}
        .mz-below .text-violet-700,.mz-below .text-violet-800{color:#c4b5fd!important}
        .mz-below .text-emerald-600{color:#34d399!important}
        .mz-below .border-border,.mz-below .border-border\\/50,.mz-below .border-border\\/40,.mz-below .border-border\\/20,.mz-below .border-violet-200,.mz-below .border-violet-100{border-color:rgba(255,255,255,.14)!important}
        .mz-below footer span{color:#fff}
      `}</style>
      <section className="relative z-10 overflow-hidden text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(3,3,24,.88)_0%,rgba(3,3,24,.62)_42%,rgba(3,3,24,.94)_100%)] sm:bg-[linear-gradient(90deg,rgba(3,3,24,.96)_0%,rgba(5,5,32,.88)_38%,rgba(5,5,32,.28)_68%,rgba(5,5,32,.08)_100%),linear-gradient(0deg,rgba(3,3,24,.92),transparent_38%)]" />
        <div aria-hidden="true" className="mz-particles pointer-events-none absolute inset-0 opacity-35 [background-image:radial-gradient(circle,#93c5fd_1px,transparent_1.6px),radial-gradient(circle,#c4b5fd_1px,transparent_1.5px)] [background-size:130px_130px,190px_190px] [background-position:0_0,60px_80px]" />
        <div aria-hidden="true" className="mz-scan pointer-events-none absolute inset-x-0 -inset-y-[20%] bg-[linear-gradient(180deg,transparent_46%,rgba(56,189,248,.13)_50%,transparent_54%)]" />

      {/* Navbar Minimalista */}
      <header className="container relative z-10 mx-auto flex flex-nowrap items-center justify-between gap-2 px-3 py-6 animate-in fade-in slide-in-from-top-4 duration-700 sm:gap-3 sm:px-6 sm:py-8">
        <BrandLogo invert className="min-w-0 shrink [&_span]:!text-white [&>div:first-child]:h-8 [&>div:first-child]:w-8 sm:[&>div:first-child]:h-9 sm:[&>div:first-child]:w-9 [&_span]:whitespace-nowrap [&_span]:text-base sm:[&_span]:text-lg" />
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <Button variant="ghost" asChild className="hidden text-white hover:bg-white/10 hover:text-white sm:inline-flex transition-colors">
            <Link to="/login">{t("auth.login", "Entrar")}</Link>
          </Button>
          <Button asChild className="whitespace-nowrap bg-emerald-600 px-3 text-xs text-white shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-700 hover:scale-105 active:scale-95 sm:px-4 sm:text-sm">
            <Link to="/signup" aria-label="Começar Gratuitamente">
              <span className="sm:hidden">Começar grátis</span>
              <span className="hidden sm:inline">Começar Gratuitamente</span>
            </Link>
          </Button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="container relative z-10 mx-auto px-6 pt-14 pb-20 text-left sm:pt-16 sm:pb-24">
        <div className="max-w-[650px] space-y-8">
          {/* Badge */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-violet-300/45 bg-violet-600/25 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur-md"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Blogger e WordPress em um só painel</span>
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="font-display text-[46px] font-extrabold leading-[0.98] tracking-[-0.045em] text-white [text-shadow:0_8px_40px_rgba(0,0,0,.55)] md:text-6xl lg:text-7xl"
          >
            Crie artigos com IA para <span className="mz-grad">Blogger e WordPress</span>
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="max-w-[590px] text-lg leading-relaxed text-indigo-100 md:text-xl"
          >
            Gere, revise, agende e publique. Teste com 10 artigos grátis, sem cartão.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-col gap-4 pt-4 sm:flex-row sm:flex-wrap"
          >
            <Button asChild size="xl" className="h-14 w-full rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-10 text-lg font-extrabold text-white shadow-[0_18px_45px_rgba(124,58,237,.5)] transition-all hover:scale-105 active:scale-95 sm:w-auto">
              <Link to="/signup">
                Criar meu primeiro artigo grátis <ArrowRight className="ml-2 w-5 h-5" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="xl" className="h-14 w-full rounded-full border border-white/40 bg-[#050520]/40 px-10 text-lg font-extrabold text-white backdrop-blur-md transition-all hover:bg-white/10 hover:text-white active:scale-95 sm:w-auto">
              <Link to="/login">Entrar na Plataforma</Link>
            </Button>
          </motion.div>
          <div className="flex flex-wrap gap-2.5 pt-1 text-sm font-extrabold text-blue-100">
            {["10 artigos grátis", "Sem cartão", "Pix", "Cancele quando quiser"].map((item) => (
              <span key={item} className="rounded-full border border-white/20 bg-[#050520]/50 px-3 py-2 backdrop-blur-md">{item}</span>
            ))}
          </div>
        </div>
        <div aria-hidden="true" className="mz-holo absolute bottom-[13%] right-[5%] hidden rounded-[18px] border border-sky-300/55 bg-[#080a2d]/70 px-4 py-3.5 font-extrabold shadow-[0_0_35px_rgba(56,189,248,.28)] backdrop-blur-md lg:block">
          Artigo gerado ✓<small className="mt-0.5 block font-bold text-sky-200">SEO • FAQ • Tags</small>
        </div>
      </main>
      </section>

      <div className="mz-below relative z-10 bg-[linear-gradient(180deg,rgba(5,5,26,.42)_0%,rgba(5,5,26,.58)_18%,rgba(5,5,26,.66)_100%)]">
      <main className="container mx-auto px-6 pb-24">
        {/* Features Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-16 max-w-6xl mx-auto">
          {FEATURES.map((feature, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.4 + idx * 0.1 }}
              className="group p-6 rounded-2xl bg-card border border-border/50 hover:border-emerald-500/30 hover:shadow-elegant transition-all duration-300 text-left relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 mb-4 group-hover:scale-110 transition-transform">
                <feature.icon className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-lg mb-2">{feature.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{feature.desc}</p>
            </motion.div>
          ))}
        </div>

        {/* Exemplo real */}
        <section className="mx-auto mt-32 max-w-6xl text-left" aria-labelledby="exemplo-real-title">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-700">
              Exemplo real
            </div>
            <h2 id="exemplo-real-title" className="font-display text-3xl font-extrabold tracking-tight md:text-5xl">
              Veja um exemplo real
            </h2>
            <p className="text-muted-foreground">
              Você informa o tema. O BlogAI Pro monta o artigo para você revisar e publicar no Blogger ou no WordPress. Abaixo estão prints reais da ferramenta por dentro, o vídeo de demonstração e um exemplo gerado nela, com tema, estrutura e trecho reais.
            </p>
          </div>

          <ProvaRealContainer />

          <div className="mt-10 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[0.85fr_1.15fr]">
            <article className="flex h-full flex-col rounded-3xl border border-border bg-card p-6 shadow-sm">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-violet-700">
                Tema digitado
              </p>
              <h3 className="mt-3 font-display text-2xl font-extrabold leading-tight">
                “Como criar uma descrição de pesquisa que atrai clique no Blogger”
              </h3>
              <div className="mt-6 flex flex-wrap gap-2">
                {["Gerado na ferramenta", "1.300 palavras", "Pronto para revisar"].map((item) => (
                  <span
                    key={item}
                    className="rounded-full bg-violet-100 px-3 py-1.5 text-xs font-bold text-violet-800"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <div className="my-8 text-center text-3xl font-bold text-violet-600" aria-hidden="true">
                ↓
              </div>
              <p className="mt-auto text-sm leading-relaxed text-muted-foreground">
                A ferramenta organiza título, introdução, subtítulos e exemplos. Você continua no
                controle da revisão final antes de publicar.
              </p>
            </article>

            <article className="h-full rounded-3xl border border-border bg-card p-6 shadow-sm">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-violet-700">
                Artigo gerado
              </p>
              <h3 className="mt-3 font-display text-2xl font-extrabold leading-tight">
                Como Criar Descrição de Pesquisa no Blogger Que Atrai Clique
              </h3>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Você já se perguntou por que alguns posts no Google recebem muito mais cliques do que
                outros, mesmo estando em posições semelhantes? A resposta muitas vezes não está apenas
                no título, mas na descrição de pesquisa no Blogger.
              </p>

              <h4 className="mt-7 font-display text-lg font-extrabold">Estrutura criada</h4>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
                {[
                  "O que é a descrição de pesquisa e por que ela é vital",
                  "Como ativar nas configurações do Blogger",
                  "Passo a passo para adicionar em cada postagem",
                  "Fórmula para escrever descrições que geram cliques",
                  "Erros comuns e exemplos práticos",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <h4 className="mt-7 font-display text-lg font-extrabold">Trecho da fórmula</h4>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Palavra-chave principal, benefício claro, chamada para ação e limite de 140 a 160
                caracteres.
              </p>
            </article>
          </div>

          <div className="mt-10 text-center">
            <Button
              asChild
              size="xl"
              className="h-14 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-8 text-base font-bold text-white shadow-xl shadow-violet-500/25 transition-all hover:scale-105 active:scale-95 sm:px-10 sm:text-lg"
            >
              <Link to="/signup">
                Criar meu primeiro artigo grátis <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </section>

        {/* Planos */}
        <section className="mx-auto mt-32 max-w-6xl text-left" aria-labelledby="planos-title">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-700">
              Planos
            </div>
            <h2 id="planos-title" className="font-display text-3xl font-extrabold tracking-tight md:text-5xl">
              Escolha o plano ideal
            </h2>
            <p className="text-muted-foreground">Cancele quando quiser. Sem taxas escondidas.</p>
            <p className="text-sm text-muted-foreground">
              Sem letra miúda: veja exatamente quanto cada artigo consome em cada plano.
              Gerar páginas (Sobre, Contato, Privacidade etc.) não consome créditos em nenhum plano.
            </p>
            <div className="mx-auto mt-6 max-w-2xl overflow-x-auto rounded-2xl border border-border bg-card text-left">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="p-3 font-extrabold">Plano</th>
                    <th className="p-3 font-extrabold">Artigo sem imagens</th>
                    <th className="p-3 font-extrabold">Artigo com imagens</th>
                  </tr>
                </thead>
                <tbody className="text-muted-foreground">
                  <tr className="border-b border-border/60">
                    <td className="p-3 font-bold text-card-foreground">Gratuito</td>
                    <td className="p-3">1 crédito (10 de boas-vindas, uma única vez)</td>
                    <td className="p-3">Não incluído (imagens são Pro/Premium)</td>
                  </tr>
                  <tr className="border-b border-border/60">
                    <td className="p-3 font-bold text-card-foreground">Pro</td>
                    <td className="p-3">1 crédito</td>
                    <td className="p-3">3 créditos</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-card-foreground">Premium</td>
                    <td className="p-3">Ilimitado</td>
                    <td className="p-3">Incluído até 100/mês; depois gera sem imagens ou aguarda o próximo mês</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
            {PUBLIC_PLANS.map((plan) => (
              <article
                key={plan.name}
                className={`flex h-full flex-col rounded-3xl border p-6 text-left ${plan.cardClassName}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                    {plan.name}
                  </h3>
                  {plan.badge && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wide ${
                        plan.name === "Premium"
                          ? "bg-yellow-400 text-yellow-950"
                          : "bg-white text-violet-700"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                </div>
                <p className={`mt-2 min-h-10 text-sm ${plan.mutedClassName}`}>{plan.description}</p>
                <div className="mt-5 flex items-end gap-1">
                  <span className="font-display text-4xl font-extrabold tracking-tight">{plan.price}</span>
                  <span className={`mb-1 text-sm ${plan.mutedClassName}`}>{plan.period}</span>
                </div>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  variant={plan.buttonVariant}
                  className={`mt-8 h-12 w-full rounded-full font-bold ${plan.buttonClassName}`}
                >
                  <Link to={plan.to}>{plan.cta}</Link>
                </Button>
              </article>
            ))}
          </div>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Pagamento via Pix. Já tem conta?{" "}
            <Link to="/login" className="font-semibold text-violet-700 underline-offset-4 hover:underline">
              Entrar
            </Link>
          </p>
        </section>

        {/* Perguntas frequentes */}
        <section className="mx-auto mt-32 max-w-3xl text-left" aria-labelledby="faq-title">
          <div className="space-y-4 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-700">
              Sem letra miúda
            </div>
            <h2 id="faq-title" className="font-display text-3xl font-extrabold tracking-tight md:text-5xl">
              Perguntas frequentes
            </h2>
            <p className="text-muted-foreground">
              O que você precisa saber antes de começar — direto, sem promessa exagerada.
            </p>
          </div>

          <div className="mt-10 space-y-3">
            {[
              {
                q: "Preciso de cartão para usar o plano grátis?",
                a: "Não. Você cria a conta, ganha 10 créditos de boas-vindas — uma única vez, sem renovação mensal — e testa sem informar dados de pagamento.",
              },
              {
                q: "1 crédito vale quanto?",
                a: "Artigo sem imagens custa 1 crédito em qualquer modo (Inteligente, Automático ou Avançado). No grátis são 10 créditos de boas-vindas, uma única vez e sem renovação mensal, para artigos sem imagens. Artigo com imagens é recurso Pro/Premium: no Pro custa 3 créditos; no Premium está incluído até 100 artigos com imagens por mês e, depois disso, você continua gerando sem imagens ou aguarda o próximo mês. Gerar páginas (Sobre, Contato, Privacidade etc.) não consome créditos.",
              },
              {
                q: "Preciso conectar meu Blogger para começar?",
                a: "Não. Você gera e revisa o artigo primeiro. Conectar o Blogger é opcional, depois, quando quiser publicar pela ferramenta — você autoriza com sua própria conta Google.",
              },
              {
                q: "Funciona no WordPress?",
                a: "Sim. Depois de criar a conta, você baixa o plugin oficial do BlogAI Pro na página Conectar WordPress, instala no seu site (Plugins → Adicionar novo → Enviar plugin) e cola a chave de acesso gerada na sua conta. O plugin usa os mesmos créditos do seu plano, e a revisão do artigo continua sendo sua antes de publicar.",
              },
              {
                q: "Como funciona o pagamento?",
                a: "No Brasil é Pix, processado pela SyncPay. No checkout você escolhe: pagamento único pelo período de 30 dias ou renovação automática via Pix Automático, autorizada uma vez no app do seu banco, com cobrança a cada 30 dias até cancelar. O acesso é liberado após a confirmação do pagamento.",
              },
              {
                q: "Posso cancelar?",
                a: "Sim, a qualquer momento em Financeiro. No Pix Automático, cancelar encerra a autorização no banco e as próximas cobranças; no pagamento único, registra que você não quer renovar. O acesso continua até o fim do período já pago e depois a conta volta ao plano gratuito, sem reembolso proporcional, salvo exigência legal. No Brasil, o direito de arrependimento em até 7 dias corridos vale conforme o Código de Defesa do Consumidor: com até 3 créditos do plano usados (1 artigo simples = 1 crédito; no Pro, 1 artigo com imagens = 3 créditos), o reembolso é integral; acima de 3 créditos, o pedido é analisado caso a caso e pode haver desconto proporcional, sem garantia de reembolso integral.",
              },
              {
                q: "O artigo já sai pronto para publicar?",
                a: "Ele sai estruturado e pronto para revisar. A revisão final é sua: confira fatos, links e o tom do seu blog antes de publicar.",
              },
              {
                q: "Vocês garantem posição no Google ou aprovação no AdSense?",
                a: "Não. Ninguém pode garantir isso. A ferramenta ajuda a criar conteúdo organizado para SEO, mas posicionamento e monetização dependem do Google e do seu blog.",
              },
              {
                q: "Como falo com o suporte?",
                a: `Pela Central de Suporte dentro da ferramenta ou pelo e-mail ${APP_INFO.supportEmail}. Respondemos em até 48 horas úteis.`,
              },
            ].map((item, i) => (
              <details
                key={item.q}
                open={i === 0}
                className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm"
              >
                <summary className="cursor-pointer font-bold">{item.q}</summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 text-center text-sm font-bold sm:grid-cols-3">
            <div className="rounded-2xl bg-[#17122b] p-4 text-white">
              Pagamento via Pix
              <span className="block font-normal text-white/70">processado pela SyncPay</span>
            </div>
            <div className="rounded-2xl bg-[#17122b] p-4 text-white">
              Seu conteúdo é seu
              <span className="block font-normal text-white/70">titularidade garantida nos Termos</span>
            </div>
            <div className="rounded-2xl bg-[#17122b] p-4 text-white">
              Sem promessa milagrosa
              <span className="block font-normal text-white/70">SEO com revisão humana</span>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Button
              asChild
              size="xl"
              className="h-14 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-8 text-base font-bold text-white shadow-xl shadow-violet-500/25 transition-all hover:scale-105 active:scale-95 sm:px-10 sm:text-lg"
            >
              <Link to="/signup">
                Criar meu primeiro artigo grátis <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </section>

      </main>

      {/* Footer Profissional */}
      <footer className="border-t border-border/40 mt-12 bg-card/30 backdrop-blur-md">
        <div className="container mx-auto px-6 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-4 text-center md:text-left">
              <BrandLogo className="justify-center md:justify-start opacity-80" />
              <p className="text-sm text-muted-foreground max-w-xs">
                Potencializando blogueiros ao redor do mundo com o que há de mais moderno em IA generativa.
              </p>
            </div>
            
            <nav className="flex flex-wrap justify-center gap-x-8 gap-y-4">
              <Link to="/legal/privacidade" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Privacidade</Link>
              <Link to="/legal/termos" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Termos</Link>
              <Link to="/legal/cookies" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Cookies</Link>
              <Link to="/legal/sobre" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Sobre</Link>
              <Link to="/suporte" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Suporte</Link>
              <a href="https://www.monzart.com.br/" className="text-sm text-muted-foreground hover:text-emerald-600 transition-colors">Conheça o Júnnior MonZart</a>
            </nav>
          </div>
          
          <div className="mt-12 pt-8 border-t border-border/20 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-muted-foreground font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Pagamento via Pix • Cancele quando quiser</span>
            </div>
            <p>© {new Date().getFullYear()} BlogAI Pro. Criado por Júnnior Monzart.</p>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
