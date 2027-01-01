// Núcleo da análise automática de tema (Inteligente/Automático).
// Fonte única para a web (articles.functions.ts) e a API v1 do app.
import { z } from "zod";
import { GEMINI_CHAT_COMPLETIONS_URL, geminiTextModel, getGeminiApiKey } from "./gemini.server";

export const AnalyzeInput = z.object({
  topic: z.string().trim().min(2).max(120),
  language: z.string().trim().min(2).max(40).default("Português"),
  country: z.string().trim().max(60).optional().default("Brasil"),
});

export interface TopicAnalysis {
  mainKeyword: string;
  secondaryKeywords: string[];
  searchIntent: string;
  audience: string;
  tone: string;
  structure: string[];
  recommendedWordCount: number;
  metaDescription: string;
  tags: string[];
  faq: string[];
  category: string;
  slug: string;
  titleSuggestion: string;
  competition: string;
  trafficPotential: string;
  strategy: string;
}

/** Robustly extract a JSON object from a model response (handles code fences). */
function parseJsonObject(raw: string): Record<string, unknown> {
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("A IA não retornou uma análise válida. Tente novamente.");
  }
  return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
}

const asStr = (v: unknown, fallback = ""): string => (typeof v === "string" ? v.trim() : fallback);
const asStrArr = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => (typeof x === "string" ? x.trim() : String(x))).filter(Boolean)
    : [];

/**
 * Smart-mode SEO analysis: given just a topic, the AI proposes a full content
 * strategy (keywords, intent, audience, structure, FAQ, slug, etc.).
 */
export type AnalyzeTopicInput = z.infer<typeof AnalyzeInput>;

/** Núcleo da análise (web + API v1). Sem crédito; chave de IA só no servidor. */
export async function analyzeTopicForUser(data: AnalyzeTopicInput): Promise<TopicAnalysis> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error("Serviço de IA indisponível no momento.");

  const systemPrompt =
    `Você é um estrategista de SEO e conteúdo para blogs (Blogger/AdSense). ` +
    `Analise o tema e responda APENAS com um objeto JSON válido, sem texto extra ` +
    `e sem blocos de código. Escreva os valores no idioma solicitado.`;

  const userPrompt =
    `Tema: "${data.topic}"\n` +
    `Idioma: ${data.language}\n` +
    `País/Região: ${data.country || "Brasil"}\n\n` +
    `Retorne EXATAMENTE este JSON:\n` +
    `{\n` +
    `  "mainKeyword": "palavra-chave principal ideal",\n` +
    `  "secondaryKeywords": ["exatamente 5 palavras-chave secundárias"],\n` +
    `  "searchIntent": "tipo (informacional|comercial|transacional|navegacional) + explicação muito curta, no máximo 150 caracteres",\n` +
    `  "audience": "público-alvo em até 80 caracteres",\n` +
    `  "tone": "um tom recomendado",\n` +
    `  "structure": ["exatamente 6 títulos H2 curtos"],\n` +
    `  "recommendedWordCount": 1200,\n` +
    `  "metaDescription": "meta descrição persuasiva (máx 155 caracteres)",\n` +
    `  "tags": ["exatamente 5 tags"],\n` +
    `  "faq": ["exatamente 4 perguntas frequentes curtas"],\n` +
    `  "category": "categoria recomendada",\n` +
    `  "slug": "slug-sugerido-em-minusculas",\n` +
    `  "titleSuggestion": "título otimizado (máx 60 caracteres)",\n` +
    `  "competition": "Baixa|Média|Alta",\n` +
    `  "trafficPotential": "Baixo|Médio|Alto",\n` +
    `  "strategy": "estratégia em 1 frase curta"\n` +
    `}`;

  // Análise rápida e consistente: saída enxuta (max_tokens baixo) e
  // requisições em paralelo com hedge — se a primeira não responder em
  // 18s, uma segunda sai e vale a que terminar primeiro. Prazo total de
  // 55s, bem abaixo do timeout de 120s do app, para o usuário nunca
  // esperar mais de 1 minuto por um erro. Retry sequencial após timeout
  // só somava espera (foi o defeito visto em 01/01/2027).
  const deadline = Date.now() + 55_000;
  const runAttempt = async (label: string): Promise<Record<string, unknown>> => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("Falha ao analisar o tema. Tente novamente.");
    const response = await fetch(GEMINI_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: geminiTextModel(),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 1800,
        reasoning_effort: "low",
        temperature: 0.4,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(remaining),
    });
    if (response.status === 402) {
      throw new Error(
        "Limite ou créditos da API do Gemini esgotados. Verifique a conta do Google AI Studio.",
      );
    }
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error("[topic-ai:gemini-error]", { status: response.status, errText, label });
      throw new Error(
        response.status === 429
          ? "Limite de requisições atingido. Tente novamente em instantes."
          : "Falha ao analisar o tema. Tente novamente.",
      );
    }
    const completion = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw: string = completion?.choices?.[0]?.message?.content ?? "";
    if (!raw.trim()) throw new Error("A IA não retornou a análise. Tente novamente.");
    return parseJsonObject(raw);
  };

  let obj: Record<string, unknown> | null = null;
  let lastError: Error | null = null;
  const first = runAttempt("primeira");
  const hedged = new Promise<Record<string, unknown>>((resolve, reject) => {
    let settled = false;
    first.then(
      (v) => { settled = true; resolve(v); },
      (err) => {
        if (settled) return;
        // Erro rápido (não timeout): tenta de novo já, dentro do prazo.
        if (Date.now() < deadline - 5_000) runAttempt("retry").then(resolve, reject);
        else reject(err);
      },
    );
    setTimeout(() => {
      if (!settled && Date.now() < deadline - 5_000) {
        runAttempt("hedge").then(resolve, () => {});
      }
    }, 18_000);
    setTimeout(() => {
      if (!settled) reject(new Error("Falha ao analisar o tema. Tente novamente."));
    }, 55_000);
  });
  try {
    obj = await hedged;
  } catch (err) {
    lastError = err instanceof Error ? err : new Error("Falha ao analisar o tema. Tente novamente.");
    console.error("[topic-ai:failed]", { message: lastError.message });
    if (lastError.message.includes("créditos da API do Gemini")) throw lastError;
  }
  if (!obj) throw lastError ?? new Error("Falha ao analisar o tema. Tente novamente.");

  const wc = Number(obj.recommendedWordCount);
  const analysis: TopicAnalysis = {
    mainKeyword: asStr(obj.mainKeyword, data.topic).slice(0, 120),
    secondaryKeywords: asStrArr(obj.secondaryKeywords)
      .map((s) => s.slice(0, 80))
      .slice(0, 10),
    searchIntent: asStr(obj.searchIntent).slice(0, 160),
    audience: asStr(obj.audience).slice(0, 200),

    tone: asStr(obj.tone, "Profissional").slice(0, 40),
    structure: asStrArr(obj.structure)
      .map((s) => s.slice(0, 160))
      .slice(0, 12),
    recommendedWordCount: Number.isFinite(wc) ? Math.min(3000, Math.max(500, wc)) : 1200,
    metaDescription: asStr(obj.metaDescription).slice(0, 260),
    tags: asStrArr(obj.tags).slice(0, 12),
    faq: asStrArr(obj.faq).slice(0, 8),
    category: asStr(obj.category).slice(0, 80),

    slug: asStr(obj.slug)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 120),
    titleSuggestion: asStr(obj.titleSuggestion, data.topic).slice(0, 120),
    competition: asStr(obj.competition, "Média"),
    trafficPotential: asStr(obj.trafficPotential, "Médio"),
    strategy: asStr(obj.strategy),
  };

  return analysis;
}
