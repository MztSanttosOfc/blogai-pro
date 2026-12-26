import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";

const LINKS = [
  { to: "/legal/sobre", title: "Sobre", desc: "Quem é Júnnior MonZart e o que você encontra aqui." },
  { to: "/legal/privacidade", title: "Privacidade", desc: "Como seus dados são tratados." },
  { to: "/legal/termos", title: "Termos de Uso", desc: "Regras de uso do site e da ferramenta." },
  { to: "/legal/cookies", title: "Cookies", desc: "Como usamos cookies." },
] as const;

export const Route = createFileRoute("/legal")({
  component: LegalLayout,
});

function LegalLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isIndex = pathname === "/legal" || pathname === "/legal/";
  return (
    <div className="container mx-auto px-6 py-24 min-h-screen max-w-4xl">
      {isIndex ? (
        <div className="space-y-6">
          <h1 className="text-3xl font-bold">Páginas legais</h1>
          <div className="grid gap-4 sm:grid-cols-2">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to}>
                <Card className="p-5 hover:border-primary transition-colors">
                  <h2 className="font-semibold">{l.title}</h2>
                  <p className="text-sm text-muted-foreground">{l.desc}</p>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <Outlet />
      )}
    </div>
  );
}
