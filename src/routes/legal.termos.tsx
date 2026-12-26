import { createFileRoute } from "@tanstack/react-router";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { getLegalDoc } from "@/lib/legal-content";

export const Route = createFileRoute("/legal/termos")({
  component: TermsPage,
});

function TermsPage() {
  return <LegalDocument doc={getLegalDoc("pt-BR", "termos")} />;
}
