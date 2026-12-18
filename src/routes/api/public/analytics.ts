import { createFileRoute } from "@tanstack/react-router";

// Public gadget data: GA4 totals + realtime cities for blog.monzart.com.br
// Secret: GA_SERVICE_ACCOUNT_JSON (service account with Viewer on property)
const PROPERTY = "516811420";
let cached: { token: string; exp: number } | null = null;

function b64url(data: ArrayBuffer | string) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function getToken(env: any) {
  if (cached && cached.exp > Date.now() + 60000) return cached.token;
  const sa = JSON.parse(env.GA_SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claim}`));
  const jwt = `${header}.${claim}.${b64url(sig)}`;
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}` });
  const j: any = await r.json();
  cached = { token: j.access_token, exp: Date.now() + 3500000 };
  return cached.token;
}
async function ga(token: string, method: string, body: any): Promise<any> {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY}:${method}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}
export const Route = createFileRoute("/api/public/analytics")({
  server: { handlers: { GET: async ({ context }: any) => {
    try {
      const env = process.env;
      const token = await getToken(env);
      const [totals, realtime, pages] = await Promise.all([
        ga(token, "runReport", { dateRanges: [{ startDate: "2020-01-01", endDate: "today" }], metrics: [{ name: "totalUsers" }, { name: "screenPageViews" }, { name: "sessions" }] }),
        ga(token, "runRealtimeReport", { dimensions: [{ name: "city" }, { name: "region" }], metrics: [{ name: "activeUsers" }] }),
        ga(token, "runReport", { dateRanges: [{ startDate: "2020-01-01", endDate: "today" }], dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }], limit: 100 }),
      ]);
      const t = totals.rows?.[0]?.metricValues?.map((m: any) => Number(m.value)) ?? [0, 0, 0];
      const cities = (realtime.rows ?? []).map((r: any) => ({ city: r.dimensionValues[0].value, region: r.dimensionValues[1].value, users: Number(r.metricValues[0].value) })).filter((c: any) => c.city && c.city !== "(not set)").sort((a: any, b: any) => b.users - a.users).slice(0, 5);
      const online = (realtime.rows ?? []).reduce((s: number, r: any) => s + Number(r.metricValues[0].value), 0);
      const posts:any={}; (pages.rows??[]).forEach((r:any)=>{posts[r.dimensionValues[0].value]=Number(r.metricValues[0].value)}); return Response.json({ online, visitors: t[0], views: t[1], sessions: t[2], cities, posts }, { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } });
    } catch (e: any) {
      return Response.json({ error: "analytics unavailable" }, { status: 500, headers: { "access-control-allow-origin": "*" } });
    }
  } } },
});
