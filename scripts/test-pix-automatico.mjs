// Teste sem cobrança: valida HMAC do webhook e regra de expiração.
// Uso: node scripts/test-pix-automatico.mjs
import { createHmac } from "node:crypto";
import assert from "node:assert";

const secret = "segredo-de-teste";
const body = JSON.stringify({
  subscription: { token: "sub_123" },
  charge: { reference_id: "chg_1", amount: "49.00", cycle_number: 1 },
});
const signature =
  "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

// Mesma verificação do servidor (HMAC-SHA256 do corpo bruto).
async function verify(raw, header, key) {
  const expected = header.replace(/^sha256=/, "").toLowerCase();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(raw),
  );
  const hex = [...new Uint8Array(mac)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex === expected;
}

assert.equal(await verify(body, signature, secret), true, "assinatura válida");
assert.equal(await verify(body, signature, "outro"), false, "segredo errado");
assert.equal(await verify(body + " ", signature, secret), false, "corpo adulterado");

// Expiração: automático ativo tem tolerância de 7 dias; cancelado expira
// no fim do período; inadimplente confirmado expira na hora.
function shouldExpire(sub, now) {
  if (!sub || sub.plan_id === "free" || !sub.current_period_end) return false;
  if (new Date(sub.current_period_end).getTime() > now.getTime()) return false;
  if (sub.billing_method === "pix_automatico" && sub.status === "active") {
    if (sub.provider_status === "delinquent") return true;
    return now.getTime() > new Date(sub.current_period_end).getTime() + 7 * 864e5;
  }
  return sub.status === "active" || sub.status === "canceled";
}
const end = "2026-12-01T00:00:00Z";
const auto = { plan_id: "pro", status: "active", billing_method: "pix_automatico", current_period_end: end };
assert.equal(shouldExpire(auto, new Date("2026-12-05T00:00:00Z")), false, "tolerância");
assert.equal(shouldExpire(auto, new Date("2026-12-09T00:00:00Z")), true, "fim tolerância");
assert.equal(
  shouldExpire({ ...auto, provider_status: "delinquent" }, new Date("2026-12-02T00:00:00Z")),
  true,
  "inadimplente",
);
assert.equal(
  shouldExpire({ ...auto, status: "canceled" }, new Date("2026-12-02T00:00:00Z")),
  true,
  "cancelado no fim do período",
);
assert.equal(
  shouldExpire({ plan_id: "pro", status: "active", billing_method: "one_time_pix", current_period_end: end }, new Date("2026-12-02T00:00:00Z")),
  true,
  "pagamento único expira",
);

console.log("pix-automatico: todos os testes passaram");
