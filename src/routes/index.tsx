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
          "Crie artigos com IA para Blogger e WordPress. Gere, revise, agende e publique. Teste com 10 artigos grátis, sem cartão.",
      },
      { property: "og:title", content: "BlogAI Pro — Artigos com IA para Blogger e WordPress" },
      {
        property: "og:description",
        content: "Gere, revise, agende e publique. Teste com 10 artigos grátis, sem cartão.",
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
