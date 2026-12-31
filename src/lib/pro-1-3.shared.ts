export type ApiLocale = "pt-BR" | "en-US";
export function localeFromHeaders(headers: Headers): ApiLocale {
  const raw = `${headers.get("x-locale") ?? ""} ${headers.get("accept-language") ?? ""}`.toLowerCase();
  return raw.includes("en") && !raw.startsWith("pt") ? "en-US" : "pt-BR";
}
const messages: Record<string, {pt:string;en:string}> = {
  unauthorized:{pt:"Entre novamente para continuar.",en:"Sign in again to continue."},
  invalid_token:{pt:"Sua sessão expirou. Entre novamente.",en:"Your session expired. Sign in again."},
  forbidden:{pt:"Você não tem permissão para esta ação.",en:"You do not have permission for this action."},
  not_admin:{pt:"Esta área é só para administradores.",en:"This area is for administrators only."},
  validation_error:{pt:"Confira os dados informados e tente novamente.",en:"Check the information provided and try again."},
  invalid_body:{pt:"Não conseguimos ler os dados enviados. Tente novamente.",en:"We could not read the submitted data. Try again."},
  not_found:{pt:"Não encontramos o item solicitado.",en:"We could not find the requested item."},
  conflict:{pt:"Esta ação já foi registrada. Atualize a tela antes de tentar de novo.",en:"This action was already recorded. Refresh before trying again."},
  rate_limited:{pt:"Muitas tentativas em pouco tempo. Aguarde um pouco e tente novamente.",en:"Too many attempts in a short time. Wait a moment and try again."},
  insufficient_credits:{pt:"Você não tem créditos suficientes. Veja os planos ou ganhe créditos nas recompensas.",en:"You do not have enough credits. View plans or earn credits in Rewards."},
  plan_required:{pt:"Este recurso não está liberado no seu plano atual.",en:"This feature is not available on your current plan."},
  not_premium:{pt:"Este recurso exige um plano superior.",en:"This feature requires a higher plan."},
  blogger_not_connected:{pt:"Conecte sua conta Google em Menu > Blogger e tente novamente.",en:"Connect your Google account in Menu > Blogger and try again."},
  blogger_unauthorized:{pt:"Reconecte sua conta Google em Menu > Blogger.",en:"Reconnect your Google account in Menu > Blogger."},
  blogger_publish_failed:{pt:"Não foi possível publicar no Blogger. Confira a conexão e tente novamente.",en:"Publishing to Blogger failed. Check the connection and try again."},
  ai_unavailable:{pt:"A IA está indisponível agora. Tente novamente em instantes.",en:"AI is unavailable right now. Try again shortly."},
  payment_failed:{pt:"O pagamento não foi concluído. Confira os dados ou tente outro método.",en:"Payment was not completed. Check the details or try another method."},
  internal_error:{pt:"Algo deu errado no servidor. Tente novamente em instantes.",en:"Something went wrong on the server. Try again shortly."},
  method_not_allowed:{pt:"Esta ação não é suportada aqui.",en:"This action is not supported here."},
};
export function localizedApiMessage(code:string, fallback:string, locale:ApiLocale):string {
  // Mensagens específicas e seguras do avatar não podem ser apagadas pela
  // tradução genérica do código: o usuário precisa saber o que corrigir.
  const avatarMessages: Array<[RegExp, string, string]> = [
    [/^Arquivo vazio\./, "Escolha uma foto válida e tente novamente.", "Choose a valid photo and try again."],
    [/^A foto deve ter no máximo 2 MB\./, "A foto deve ter no máximo 2 MB. Escolha uma imagem menor.", "The photo must be at most 2 MB. Choose a smaller image."],
    [/^Envie uma imagem JPEG, PNG ou WebP válida\./, "Envie uma imagem JPEG, PNG ou WebP válida.", "Upload a valid JPEG, PNG or WebP image."],
    [/^A foto deve ter entre 16×16 e 4096×4096 pixels\./, "A foto deve ter entre 16×16 e 4096×4096 pixels.", "The photo must be between 16×16 and 4096×4096 pixels."],
    [/^dataUrl inválida ou maior que 2 MB/, "Não conseguimos ler essa foto. Escolha uma imagem JPEG, PNG ou WebP de até 2 MB.", "We could not read that photo. Choose a JPEG, PNG or WebP image up to 2 MB."],
    [/^Não conseguimos salvar sua foto agora\./, "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.", "We could not save your photo right now. Try again; if it repeats, contact support."],
  ];
  for (const [pattern, pt, en] of avatarMessages) {
    if (pattern.test(fallback)) return locale === "en-US" ? en : pt;
  }
  const item=messages[code]; if(!item) return fallback;
  return locale==="en-US"?item.en:item.pt;
}
export function sanitizeDiagnostic(value: unknown, max=1200): string {
  let text = typeof value === "string" ? value : "";
  text = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,"[email]")
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi,"Bearer [redacted]")
    .replace(/\b(?:access_token|refresh_token|provider_token|password|senha|secret|api[_-]?key|authorization)\b\s*[:=]\s*[^\s,;]+/gi,"$1=[redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,"[jwt]")
    .replace(/\b(?:bap_live_|sk-|AIza)[A-Za-z0-9_-]{8,}\b/g,"[key]")
    .replace(/https?:\/\/[^\s?#]+(?:\?[^\s#]*)?/gi,(url)=>{try{const u=new URL(url);return `${u.origin}${u.pathname}`;}catch{return "[url]";}})
    .replace(/\s+/g," ").trim();
  return text.slice(0,max);
}
export function diagnosticFingerprint(parts: string[]): string {
  const source=parts.map((p)=>sanitizeDiagnostic(p,300).toLowerCase()).join("|");
  let h1=0x811c9dc5,h2=0x01000193;
  for(let i=0;i<source.length;i++){h1=Math.imul(h1^source.charCodeAt(i),0x01000193);h2=Math.imul(h2+source.charCodeAt(i),31);}
  return `${(h1>>>0).toString(16).padStart(8,"0")}${(h2>>>0).toString(16).padStart(8,"0")}`;
}
export function supportProtocol(id:string):string { return `BAP-${id.replace(/-/g,"").slice(0,8).toUpperCase()}`; }
