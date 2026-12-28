// Tipos/constantes de páginas institucionais (client + server).
export type SitePageType =
  | "sobre"
  | "contato"
  | "privacidade"
  | "termos"
  | "disclaimer"
  | "cookies";

export const PAGE_TYPES: SitePageType[] = [
  "sobre",
  "contato",
  "privacidade",
  "termos",
  "disclaimer",
  "cookies",
];

/** The 4 essential pages Google AdSense typically requires for approval. */
export const ADSENSE_KIT: SitePageType[] = ["sobre", "contato", "privacidade", "termos"];

export const PAGE_TITLES: Record<SitePageType, string> = {
  sobre: "Sobre Nós",
  contato: "Contato",
  privacidade: "Política de Privacidade",
  termos: "Termos de Uso",
  disclaimer: "Aviso Legal (Disclaimer)",
  cookies: "Política de Cookies",
};
