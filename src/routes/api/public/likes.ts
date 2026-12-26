import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Public like counts for the home article cards.
// Stored server-side in a private Supabase Storage bucket (home-likes/likes.json)
// as { [slug]: [sha256(deviceId), ...] } — one like per device, no invented
// numbers, counts start at 0. Only the service role (this route) can read/write.

const BUCKET = "home-likes";
const OBJECT = "likes.json";
const ALLOWED_SLUGS = new Set([
  "artigos-relacionados-blogger",
  "dinheiro-redes-sociais",
  "criar-postagem-blogger-aparecer-google",
  "como-ganhar-dinheiro-com-blog-no-blogger",
  "saborcasa-template-para-blogger-blog-de",
  "lojaviva-template-para-blogger-loja-com",
]);

type LikesData = Record<string, string[]>;

const hits = new Map<string, { count: number; resetAt: number }>();
function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 60;
}

async function hashDevice(device: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(device));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function ensureBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

async function readLikes(): Promise<LikesData> {
  await ensureBucket();
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(OBJECT);
  if (error || !data) return {};
  try {
    const parsed = JSON.parse(await data.text());
    return parsed && typeof parsed === "object" ? (parsed as LikesData) : {};
  } catch {
    return {};
  }
}

async function writeLikes(likes: LikesData) {
  const blob = new Blob([JSON.stringify(likes)], { type: "application/json" });
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(OBJECT, blob, { upsert: true, contentType: "application/json" });
  if (error) throw error;
}

function summarize(likes: LikesData, deviceHash: string | null) {
  const counts: Record<string, number> = {};
  const liked: string[] = [];
  for (const slug of ALLOWED_SLUGS) {
    const list = Array.isArray(likes[slug]) ? likes[slug] : [];
    counts[slug] = list.length;
    if (deviceHash && list.includes(deviceHash)) liked.push(slug);
  }
  return { counts, liked };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/likes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const device = new URL(request.url).searchParams.get("device") ?? "";
          const deviceHash = device ? await hashDevice(device.slice(0, 128)) : null;
          return json(summarize(await readLikes(), deviceHash));
        } catch {
          return json({ error: "likes unavailable" }, 500);
        }
      },
      POST: async ({ request }) => {
        const ip =
          request.headers.get("cf-connecting-ip") ||
          request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
          "unknown";
        if (isRateLimited(ip)) return json({ error: "rate limited" }, 429);
        try {
          const body = (await request.json()) as { slug?: string; device?: string; liked?: boolean };
          const slug = String(body.slug ?? "");
          const device = String(body.device ?? "").slice(0, 128);
          if (!ALLOWED_SLUGS.has(slug) || device.length < 8 || typeof body.liked !== "boolean") {
            return json({ error: "invalid request" }, 400);
          }
          const deviceHash = await hashDevice(device);
          const likes = await readLikes();
          const list = new Set(Array.isArray(likes[slug]) ? likes[slug] : []);
          if (body.liked) list.add(deviceHash);
          else list.delete(deviceHash);
          likes[slug] = Array.from(list);
          await writeLikes(likes);
          return json({ slug, count: likes[slug].length, liked: body.liked });
        } catch {
          return json({ error: "likes unavailable" }, 500);
        }
      },
    },
  },
});
