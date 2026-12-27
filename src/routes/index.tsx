import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { ProfessionalLandingPage } from "./blogai-pro";

const SITE_URL = "https://app.monzart.com.br";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BlogAI Pro — IA Premium para Blogueiros Profissionais" },
      {
        name: "description",
        content:
          "A maneira mais inteligente de criar conteúdo para Blogger com Inteligência Artificial e SEO automático.",
      },
      { property: "og:title", content: "BlogAI Pro — Inteligência Artificial para Blogger" },
      {
        property: "og:description",
        content: "Gere artigos otimizados para SEO e publique em segundos no seu blog.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:image", content: `${SITE_URL}/og-image.jpg` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
  }),
  component: AppHomePage,
});

function AppHomePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [loading, user, navigate]);

  return <ProfessionalLandingPage />;
}
