import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowRight, BookOpen, LayoutTemplate, Sparkles } from "lucide-react";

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
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@1,9..144,700;1,9..144,900&display=swap" },
    ],
  }),
  component: MonzartHomePage,
});

const ARTICLES = [
  { category: "Tutoriais", title: "Artigos relacionados no Blogger: segure o leitor", description: "Como mostrar textos do mesmo assunto no fim de cada post, com capa e título clicável, para o leitor continuar no blog.", url: `${BLOG_URL}/2026/12/artigos-relacionados-blogger.html` },
  { category: "Redes sociais", title: "Como ganhar dinheiro nas redes sociais sem cair em promessa fácil", description: "O caminho real para ganhar dinheiro nas redes sociais, sem botão mágico e sem cair em atalho vendido por anúncio.", url: `${BLOG_URL}/2026/12/dinheiro-redes-sociais.html` },
  { category: "Tutoriais", title: "Como criar postagem no Blogger e aparecer no Google", description: "Tema que as pessoas pesquisam, texto bem estruturado e os cuidados para a postagem ter chance real de aparecer no Google.", url: `${BLOG_URL}/2026/12/criar-postagem-blogger-aparecer-google.html` },
  { category: "Monetização", title: "Como ganhar dinheiro com blog no Blogger em 2026", description: "Quem paga não é a plataforma: é o tráfego qualificado. O que construir antes de pensar em monetização.", url: `${BLOG_URL}/2026/12/como-ganhar-dinheiro-com-blog-no-blogger.html` },
  { category: "Templates", title: "SaborCasa Template para Blogger: blog de receitas", description: "Template de receitas com cards, tempo e porções, feito para blog de comida caseira no Blogger.", url: `${BLOG_URL}/2026/12/saborcasa-template-para-blogger-blog-de.html` },
  { category: "Templates", title: "LojaViva Template para Blogger: loja com carrinho e WhatsApp", description: "Vitrine de vendas simples no Blogger, com carrinho e pedido pelo WhatsApp.", url: `${BLOG_URL}/2026/12/lojaviva-template-para-blogger-loja-com.html` },
];

function MonzartHomePage() {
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
              <p className="text-sm font-bold uppercase tracking-widest text-violet-600 mb-2">Do blog</p>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">Artigos recentes</h2>
            </div>
            <a className="font-semibold text-violet-600 hover:underline" href={BLOG_URL}>Ver todos os artigos</a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ARTICLES.map((article) => (
              <article key={article.url} className="p-7 rounded-2xl bg-card border border-border/60 flex flex-col">
                <p className="text-xs font-bold uppercase tracking-widest text-violet-600 mb-3">{article.category}</p>
                <h3 className="text-xl font-bold leading-snug mb-3"><a className="hover:text-violet-600" href={article.url}>{article.title}</a></h3>
                <p className="text-muted-foreground leading-relaxed flex-1">{article.description}</p>
                <a className="mt-6 font-semibold text-violet-600 hover:underline" href={article.url}>➤ VER CONTEÚDO</a>
              </article>
            ))}
          </div>
        </section>

        <section className="max-w-4xl mx-auto text-center pt-20 space-y-5">
          <h2 className="text-3xl font-extrabold tracking-tight">Sobre o autor</h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            Júnnior MonZart escreve sobre Blogger, SEO e monetização a partir da prática: blog pelo celular, template que quebra, conta trocada, reprovação e correção. Nada de promessa fácil, o caminho mostrado é o que ele mesmo está fazendo.
          </p>
          <p><a className="font-semibold text-violet-600 hover:underline" href={`${BLOG_URL}/p/sobre-nos.html`}>Conhecer a história completa</a></p>
        </section>
      </main>

      <footer className="border-t border-border/40 bg-card/30">
        <div className="container mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="text-center md:text-left space-y-2">
            <p className="font-extrabold">Júnnior <span className="text-violet-600">MonZart</span></p>
            <p className="text-sm text-muted-foreground">Blog, templates para Blogger e BlogAI Pro.</p>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-8 gap-y-4 text-sm">
            <a className="text-muted-foreground hover:text-violet-600" href={BLOG_URL}>Blog</a>
            <Link className="text-muted-foreground hover:text-violet-600" to="/blogai-pro">BlogAI Pro</Link>
            <Link className="text-muted-foreground hover:text-violet-600" to="/legal/privacidade">Privacidade</Link>
            <Link className="text-muted-foreground hover:text-violet-600" to="/legal/termos">Termos</Link>
            <Link className="text-muted-foreground hover:text-violet-600" to="/legal/cookies">Cookies</Link>
            <Link className="text-muted-foreground hover:text-violet-600" to="/legal/sobre">Sobre</Link>
            <a className="text-muted-foreground hover:text-violet-600" href={`${BLOG_URL}/p/contato.html`}>Contato</a>
            <Link className="text-muted-foreground hover:text-violet-600" to="/suporte">Suporte</Link>
          </nav>
        </div>
        <div className="container mx-auto px-6 pb-10 text-center md:text-left text-xs text-muted-foreground">© {new Date().getFullYear()} Júnnior MonZart. Todos os direitos reservados.</div>
      </footer>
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
