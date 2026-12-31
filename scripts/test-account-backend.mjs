// Testes do backend de conta 1.2.0 — sem rede, sem segredos, sem cobrança.
// Uso: node --test scripts/test-account-backend.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  publicQuizQuestions,
  gradeQuiz,
  validateStoredQuiz,
  validateAvatarBytes,
  decodeAvatarDataUrl,
  mapProviderPaymentStatus,
  decideCancelRenewal,
  evaluateDeleteGuard,
  normalizeLegalSlug,
} from "../src/lib/account-backend.shared.ts";
import { localizedApiMessage } from "../src/lib/pro-1-3.shared.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

// --- Quiz sem gabarito ------------------------------------------------------
const stored = [
  { question: "Q1?", options: ["a", "b", "c", "d"], correct: 2 },
  { question: "Q2?", options: ["w", "x", "y", "z"], correct: 0 },
];

test("quiz público nunca expõe gabarito", () => {
  const pub = publicQuizQuestions(stored, () => 0.5);
  assert.equal(pub.length, 2);
  for (const q of pub) {
    assert.deepEqual(Object.keys(q).sort(), ["id", "options", "question"]);
    assert.equal("correct" in q, false);
  }
  assert.equal(JSON.stringify(pub).includes("correct"), false);
});

test("correção no servidor: acertos, duplicadas e ids inválidos", () => {
  assert.deepEqual(
    gradeQuiz(stored, [
      { id: 0, answer: "c" },
      { id: 1, answer: "x" },
    ]),
    { correct: 1, total: 2, score: 50 },
  );
  // Duplicar a resposta certa não infla a nota.
  assert.equal(
    gradeQuiz(stored, [
      { id: 0, answer: "c" },
      { id: 0, answer: "c" },
      { id: 99, answer: "c" },
    ]).correct,
    1,
  );
});

test("quiz armazenado inválido é rejeitado", () => {
  assert.equal(validateStoredQuiz(null), null);
  assert.equal(validateStoredQuiz([{ question: "q", options: ["a"], correct: 0 }]), null);
  assert.equal(validateStoredQuiz([{ question: "q", options: ["a", "a"], correct: 0 }]), null);
  assert.equal(validateStoredQuiz([{ question: "q", options: ["a", "b"], correct: 5 }]), null);
  assert.ok(validateStoredQuiz(stored));
});

// --- Avatar -----------------------------------------------------------------
function pngHeader(width, height) {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  b.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  const view = new DataView(b.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return b;
}

test("avatar: tipo/dimensões validados por conteúdo", () => {
  const ok = validateAvatarBytes(pngHeader(512, 512));
  assert.equal(ok.ok, true);
  assert.equal(ok.image.mime, "image/png");
  assert.equal(validateAvatarBytes(new TextEncoder().encode("<html>oi</html>")).ok, false);
  assert.equal(validateAvatarBytes(pngHeader(8, 8)).reason, "bad_dimensions");
  assert.equal(validateAvatarBytes(pngHeader(8000, 100)).reason, "bad_dimensions");
  assert.equal(validateAvatarBytes(new Uint8Array(0)).reason, "empty");
  assert.equal(validateAvatarBytes(new Uint8Array(2 * 1024 * 1024 + 1)).reason, "too_large");
});

test("avatar: dataUrl decodifica e rejeita formato errado", () => {
  const bytes = pngHeader(64, 64);
  const b64 = Buffer.from(bytes).toString("base64");
  assert.deepEqual(decodeAvatarDataUrl(`data:image/png;base64,${b64}`), bytes);
  assert.equal(decodeAvatarDataUrl("data:text/html;base64,PGI+"), null);
  assert.equal(decodeAvatarDataUrl("https://exemplo.com/foto.png"), null);
});

// --- Pagamentos / cancelamento ---------------------------------------------
test("status do provedor normalizado", () => {
  assert.equal(mapProviderPaymentStatus("completed"), "paid");
  assert.equal(mapProviderPaymentStatus("med"), "refunded");
  assert.equal(mapProviderPaymentStatus("failed"), "failed");
  assert.equal(mapProviderPaymentStatus("pending"), "pending");
  assert.equal(mapProviderPaymentStatus("desconhecido"), null);
});

test("cancelamento mantém acesso pago e é idempotente", () => {
  const now = new Date("2026-12-31T00:00:00Z");
  const auto = {
    plan_id: "pro",
    status: "active",
    current_period_end: "2027-01-15T00:00:00Z",
    billing_method: "pix_automatico",
    syncpay_subscription_id: "tok",
  };
  const d = decideCancelRenewal(auto, now);
  assert.equal(d.kind, "cancel");
  assert.equal(d.provider, "syncpay_pix_automatico");
  assert.equal(d.downgradeNow, false);
  assert.equal(d.accessUntil, "2027-01-15T00:00:00Z");

  const ended = decideCancelRenewal({ ...auto, current_period_end: "2026-12-01T00:00:00Z" }, now);
  assert.equal(ended.downgradeNow, true);
  assert.equal(ended.accessUntil, null);

  assert.equal(decideCancelRenewal({ ...auto, status: "canceled" }, now).kind, "already_canceled");
  assert.equal(
    decideCancelRenewal({ plan_id: "free", status: "active", current_period_end: null }, now).kind,
    "no_paid_plan",
  );
  // Adesão pendente no free: cancelar encerra a autorização.
  assert.equal(
    decideCancelRenewal(
      {
        plan_id: "free",
        status: "active",
        current_period_end: null,
        pending_subscription_token: "tok",
      },
      now,
    ).kind,
    "cancel",
  );
  // Pix único: sem provedor de renovação, só registra intenção.
  assert.equal(
    decideCancelRenewal(
      {
        plan_id: "pro",
        status: "active",
        current_period_end: "2027-01-15T00:00:00Z",
        billing_method: "one_time_pix",
      },
      now,
    ).provider,
    "syncpay_pix_one_time",
  );
});

// --- Exclusão de conta -------------------------------------------------------
test("delete guard: palavra + senha ou login recente", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  assert.equal(evaluateDeleteGuard({ confirmation: "excluir" }, {}, now).ok, false);
  assert.equal(
    evaluateDeleteGuard({ confirmation: "EXCLUIR", password: "segredo" }, {}, now).method,
    "password",
  );
  const recent = { amr: [{ method: "oauth", timestamp: Math.floor(now / 1000) - 60 }] };
  assert.equal(evaluateDeleteGuard({ confirmation: "EXCLUIR" }, recent, now).method, "recent_auth");
  const old = { amr: [{ method: "password", timestamp: Math.floor(now / 1000) - 3600 }] };
  const denied = evaluateDeleteGuard({ confirmation: "EXCLUIR" }, old, now);
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "reauth_required");
});

// --- Legal -------------------------------------------------------------------
test("legal: slugs e aliases, desconhecido é null", () => {
  assert.equal(normalizeLegalSlug("termos"), "termos");
  assert.equal(normalizeLegalSlug("privacy"), "privacidade");
  assert.equal(normalizeLegalSlug("cookies"), "cookies");
  assert.equal(normalizeLegalSlug("sobre"), null);
  assert.equal(normalizeLegalSlug("../../etc/passwd"), null);
});

// --- Contratos estáticos (rotas/migration/openapi) ---------------------------
test("rotas de conta são jwtOnly; legal é pública", () => {
  const jwtRoutes = [
    "src/routes/api/v1/rewards/missions/$id.open.ts",
    "src/routes/api/v1/rewards/missions/$id.reader.ts",
    "src/routes/api/v1/rewards/missions/$id.submit.ts",
    "src/routes/api/v1/payments/$id.status.ts",
    "src/routes/api/v1/subscriptions/pix-automatico.ts",
    "src/routes/api/v1/subscriptions/cancel-renewal.ts",
    "src/routes/api/v1/profile/avatar.ts",
    "src/routes/api/v1/account.ts",
    "src/routes/api/v1/admin/feedback/index.ts",
    "src/routes/api/v1/admin/feedback/$id.ts",
  ];
  for (const route of jwtRoutes) {
    assert.match(read(route), /jwtOnly: true/, route);
  }
  assert.match(read("src/routes/api/v1/legal/$slug.ts"), /withPublic/);
});

test("admin feedback exige admin no servidor e na RPC", () => {
  const service = read("src/lib/account-backend.server.ts");
  assert.match(service, /listAdminFeedback[\s\S]*?assertAdminUser/);
  assert.match(service, /deleteAdminFeedback[\s\S]*?assertAdminUser/);
  const migration = read("supabase/migrations/20261231120000_backend_conta_1_2_0.sql");
  assert.match(migration, /admin_delete_feedback[\s\S]*?is_admin\(p_admin_id\)/);
  assert.match(
    migration,
    /REVOKE ALL ON FUNCTION public\.admin_delete_feedback\(uuid, uuid\) FROM PUBLIC, anon, authenticated/,
  );
});

test("migration fecha gabarito, crédito fabricado e escalada de perfil", () => {
  const m = read("supabase/migrations/20261231120000_backend_conta_1_2_0.sql");
  assert.match(
    m,
    /REVOKE ALL ON FUNCTION public\.reward_claim\(uuid, int, int, int, int\) FROM PUBLIC, anon, authenticated/,
  );
  assert.match(
    m,
    /REVOKE ALL ON FUNCTION public\.reward_get_mission\(uuid\) FROM PUBLIC, anon, authenticated/,
  );
  assert.match(m, /REVOKE SELECT ON public\.reward_missions FROM PUBLIC, anon, authenticated/);
  assert.match(m, /GRANT UPDATE \(\s*full_name, display_name, avatar_url/);
  assert.doesNotMatch(m, /GRANT UPDATE \([^)]*credits/);
  assert.match(m, /reward_claim_for_user[\s\S]*?pg_advisory_xact_lock/);
  assert.match(
    m,
    /GRANT EXECUTE ON FUNCTION public\.reward_claim_for_user\(uuid, uuid, uuid, text, int, int, int, int\)\s*TO service_role/,
  );
});

test("submit usa attempt_key/idempotência e open não retorna correct", () => {
  const submit = read("src/routes/api/v1/rewards/missions/$id.submit.ts");
  assert.match(submit, /idempotency-key/);
  const service = read("src/lib/account-backend.server.ts");
  assert.match(service, /questions: publicQuizQuestions\(quiz\)/);
  // Resultado do submit traz a CONTAGEM de acertos, nunca o gabarito.
  assert.doesNotMatch(service, /options\[q\.correct\]/);
});

test("openapi documenta os novos endpoints", () => {
  const openapi = read("src/lib/api/v1/openapi.ts");
  for (const path of [
    "/rewards/missions/{id}/open",
    "/rewards/missions/{id}/submit",
    "/payments/{id}/status",
    "/subscriptions/pix-automatico",
    "/subscriptions/cancel-renewal",
    "/profile/avatar",
    "/account",
    "/admin/feedback",
    "/legal/{slug}",
  ]) {
    assert.ok(openapi.includes(`"${path}"`), path);
  }
});

test("avatar: migration cria bucket privado e policies do dono", () => {
  const m = read("supabase/migrations/20261231190000_avatars_bucket.sql");
  assert.match(m, /INSERT INTO storage\.buckets[\s\S]*?'avatars'[\s\S]*?false[\s\S]*?2097152/);
  assert.match(m, /ARRAY\['image\/jpeg', 'image\/png', 'image\/webp'\]/);
  for (const action of ["read", "upload", "update", "delete"]) {
    assert.match(m, new RegExp(`Users can ${action} their own avatar`));
  }
  assert.match(m, /storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
});

test("avatar: erro específico não vira mensagem genérica", () => {
  assert.equal(
    localizedApiMessage("validation_error", "A foto deve ter no máximo 2 MB.", "pt-BR"),
    "A foto deve ter no máximo 2 MB. Escolha uma imagem menor.",
  );
  assert.equal(
    localizedApiMessage(
      "internal_error",
      "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
      "pt-BR",
    ),
    "Não conseguimos salvar sua foto agora. Tente novamente; se repetir, fale com o suporte.",
  );
  assert.equal(
    localizedApiMessage("internal_error", "Configuração ausente (SEGREDO).", "pt-BR"),
    "Algo deu errado no servidor. Tente novamente em instantes.",
  );
});
