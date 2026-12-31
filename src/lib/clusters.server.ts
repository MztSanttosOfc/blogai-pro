// Fonte única para tipos, geração via IA e persistência de clusters.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { GEMINI_CHAT_COMPLETIONS_URL, geminiTextModel, getGeminiApiKey } from "./gemini.server";

type SB = SupabaseClient<Database>;

export interface ClusterSatellite {
  title: string;
  angle: string;
  keyword: string;
  searchIntent: string;
}

export interface ClusterPillar {
  title: string;
  description: string;
  keyword: string;
}

export interface ClusterInternalLink {
  from: string;
  to: string;
  anchor: string;
}

export interface GeneratedCluster {
  topic: string;
  pillar: ClusterPillar;
  satellites: ClusterSatellite[];
  primaryKeywords: string[];
  secondaryKeywords: string[];
  internalLinks: ClusterInternalLink[];
  language: string;
}

export interface StoredCluster extends GeneratedCluster {
  id: string;
  created_at: string;
}

export type SaveClusterInput = GeneratedCluster;

type ClusterInsert = Database["public"]["Tables"]["content_clusters"]["Insert"];

export async function saveClusterFor(
  supabase: SB,
  userId: string,
  input: SaveClusterInput,
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("content_clusters")
    .insert({
      user_id: userId,
      topic: input.topic,
      language: input.language,
      pillar: input.pillar as unknown as ClusterInsert["pillar"],
      satellites: input.satellites as unknown as ClusterInsert["satellites"],
      primary_keywords: input.primaryKeywords,
      secondary_keywords: input.secondaryKeywords,
      internal_links: input.internalLinks as unknown as ClusterInsert["internal_links"],
    })
    .select("id")
    .single();
  if (error) throw new Error("Não foi possível salvar o cluster.");
  return { id: data.id };
}

export async function listClustersFor(supabase: SB, userId: string): Promise<StoredCluster[]> {
  const { data, error } = await supabase
    .from("content_clusters")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar os clusters.");
  return (data ?? []).map((r) => ({
    id: r.id,
    created_at: r.created_at,
    topic: r.topic,
    language: r.language,
    pillar: r.pillar as unknown as ClusterPillar,
    satellites: (r.satellites as unknown as ClusterSatellite[]) ?? [],
    primaryKeywords: r.primary_keywords ?? [],
    secondaryKeywords: r.secondary_keywords ?? [],
    internalLinks: (r.internal_links as unknown as ClusterInternalLink[]) ?? [],
  }));
}

export async function deleteClusterFor(supabase: SB, userId: string, id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("content_clusters")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) throw new Error("Não foi possível excluir o cluster.");
  return (data ?? []).length > 0;
}

export const GenerateClusterInput = z.object({
  topic: z.string().min(3).max(160),
  language: z.string().min(2).max(40).default("Português"),
  satelliteCount: z.number().int().min(3).max(10).default(6),
});

const asStr = (v: unknown, f = ""): string => (typeof v === "string" ? v.trim() : f);
const asArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => asStr(x)).filter(Boolean) : [];

function parseJsonObject(raw: string): Record<string, unknown> {
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("A IA não retornou um cluster válido. Tente novamente.");
  }
  return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
}

export type GenerateClusterData = z.infer<typeof GenerateClusterInput>;

/** Núcleo da geração de cluster (web + API v1). Sem crédito; IA só no servidor. */
export async function generateClusterForUser(data: GenerateClusterData): Promise<GeneratedCluster> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error("Serviço de IA indisponível no momento.");

  const systemPrompt =
    "Você é um estrategista de SEO especialista em topic clusters e autoridade de tópico. " +
    "Responda APENAS com um objeto JSON válido, sem texto extra nem blocos de código. " +
    "Escreva no idioma solicitado. " +
    `O ano atual é ${new Date().getFullYear()}; nunca cite anos passados como atuais.`;

  const userPrompt =
    `Tema central: "${data.topic}"\n` +
    `Idioma: ${data.language}\n` +
    `Quantidade de artigos satélites: ${data.satelliteCount}\n\n` +
    "Crie um cluster de conteúdo completo. Retorne EXATAMENTE este JSON:\n" +
    "{\n" +
    '  "pillar": { "title": "título da página pilar (abrangente)", "description": "descrição do que a página pilar cobre", "keyword": "palavra-chave principal do pilar" },\n' +
    `  "satellites": [ ${data.satelliteCount} objetos { "title": "título do artigo satélite", "angle": "ângulo/subtópico coberto", "keyword": "palavra-chave alvo", "searchIntent": "informacional|comercial|transacional|navegacional" } ],\n` +
    '  "primaryKeywords": ["3 a 5 palavras-chave principais do cluster"],\n' +
    '  "secondaryKeywords": ["6 a 10 palavras-chave secundárias/long-tail"],\n' +
    '  "internalLinks": [ objetos { "from": "título de origem", "to": "título de destino", "anchor": "texto âncora sugerido" } representando a malha de links internos entre o pilar e os satélites ]\n' +
    "}";

  let response: Response;
  try {
    response = await fetch(GEMINI_CHAT_COMPLETIONS_URL, {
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
        max_tokens: 5000,
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });
  } catch (err) {
    console.error("[cluster-ai:network-error]", err);
    throw new Error("Falha de conexão com o serviço de IA. Tente novamente.");
  }

  if (response.status === 429)
    throw new Error("Limite de requisições atingido. Tente novamente em instantes.");
  if (response.status === 402) throw new Error("Limite ou créditos da API do Gemini esgotados.");
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("[cluster-ai:gemini-error]", { status: response.status, errText });
    throw new Error("Não foi possível gerar o cluster. Tente novamente.");
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const raw = payload.choices?.[0]?.message?.content ?? "";
  const obj = parseJsonObject(raw);

  const pillarObj = (obj.pillar ?? {}) as Record<string, unknown>;
  const pillar: ClusterPillar = {
    title: asStr(pillarObj.title, data.topic),
    description: asStr(pillarObj.description),
    keyword: asStr(pillarObj.keyword, data.topic),
  };

  const satellites: ClusterSatellite[] = Array.isArray(obj.satellites)
    ? (obj.satellites as Record<string, unknown>[])
        .map((s) => ({
          title: asStr(s.title),
          angle: asStr(s.angle),
          keyword: asStr(s.keyword),
          searchIntent: asStr(s.searchIntent, "informacional"),
        }))
        .filter((s) => s.title)
        .slice(0, 10)
        .map((s) => ({
          title: s.title.slice(0, 200),
          angle: s.angle.slice(0, 300),
          keyword: s.keyword.slice(0, 120),
          searchIntent: s.searchIntent.slice(0, 40),
        }))
    : [];

  const internalLinks: ClusterInternalLink[] = Array.isArray(obj.internalLinks)
    ? (obj.internalLinks as Record<string, unknown>[])
        .map((l) => ({
          from: asStr(l.from),
          to: asStr(l.to),
          anchor: asStr(l.anchor),
        }))
        .filter((l) => l.from && l.to)
        .slice(0, 40)
        .map((l) => ({
          from: l.from.slice(0, 200),
          to: l.to.slice(0, 200),
          anchor: l.anchor.slice(0, 120),
        }))
    : [];

  if (satellites.length === 0) {
    throw new Error("A IA não retornou satélites válidos. Tente novamente.");
  }

  return {
    topic: data.topic,
    pillar,
    satellites,
    primaryKeywords: asArr(obj.primaryKeywords)
      .map((k) => k.slice(0, 120))
      .slice(0, 10),
    secondaryKeywords: asArr(obj.secondaryKeywords)
      .map((k) => k.slice(0, 120))
      .slice(0, 20),
    internalLinks,
    language: data.language,
  };
}
