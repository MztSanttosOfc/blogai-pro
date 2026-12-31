// Testes do backend de conteúdo 1.2.0 — sem rede, sem segredos reais.
// Uso: node --test scripts/test-content-backend.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  signBloggerOAuthState,
  verifyBloggerOAuthState,
  isSignedBloggerState,
  bloggerDeepLink,
  newOAuthNonce,
} from "../src/lib/blogger-oauth-state.ts";
import { assertPublicHttpUrl } from "../src/lib/ssrf-guard.ts";
import {
  parseSeoPeriod,
  normalizeTemplateSlug,
  decideTemplateDownload,
  findOwnedBlog,
  clusterSaveLimit,
  aiFreeCallLimit,
  TEMPLATE_CATALOG,
} from "../src/lib/content-api.shared.ts";

const SECRET = "segredo-de-teste-nao-real";

test("state OAuth: assina e verifica (mobile)", async () => {
  const payload = {
    v: 1,
    uid: "user-123",
    rt: "mobile",
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: newOAuthNonce(),
  };
  const state = await signBloggerOAuthState(SECRET, payload);
  assert.ok(isSignedBloggerState(state));
  const result = await verifyBloggerOAuthState(SECRET, state);
  assert.equal(result.ok, true);
  assert.equal(result.payload.uid, "user-123");
  assert.equal(result.payload.rt, "mobile");
  assert.equal(result.payload.nonce, payload.nonce);
});

test("state OAuth: adulterado, segredo errado e expirado são recusados", async () => {
  const payload = {
    v: 1,
    uid: "user-123",
    rt: "mobile",
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: newOAuthNonce(),
  };
  const state = await signBloggerOAuthState(SECRET, payload);
  const tampered = state.slice(0, -2) + (state.endsWith("aa") ? "bb" : "aa");
  assert.equal((await verifyBloggerOAuthState(SECRET, tampered)).ok, false);
  assert.equal((await verifyBloggerOAuthState("outro-segredo", state)).ok, false);
  assert.equal((await verifyBloggerOAuthState(SECRET, "estado-legado-web")).ok, false);
  assert.equal((await verifyBloggerOAuthState(SECRET, "bap1.lixo.lixo")).ok, false);

  const expired = await signBloggerOAuthState(SECRET, {
    ...payload,
    exp: Math.floor(Date.now() / 1000) - 10,
  });
  const expiredResult = await verifyBloggerOAuthState(SECRET, expired);
  assert.equal(expiredResult.ok, false);
  assert.equal(expiredResult.reason, "expired");
});

test("deep link só carrega status", () => {
  assert.equal(bloggerDeepLink("connected"), "blogaipro://blogger/callback?status=connected");
  assert.equal(bloggerDeepLink("error"), "blogaipro://blogger/callback?status=error");
});

test("SSRF guard: bloqueia internos e aceita público", () => {
  const blocked = [
    "http://127.0.0.1/",
    "http://2130706433/", // 127.0.0.1 como inteiro
    "http://0x7f000001/",
    "http://10.0.0.5/",
    "http://172.16.0.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://[fe80::1]/",
    "https://localhost/",
    "https://metadata.google.internal/",
    "https://algo.local/",
    "https://usuario:senha@exemplo.com/",
    "https://exemplo.com:2379/",
    "ftp://exemplo.com/",
    "https://intranet/",
  ];
  for (const url of blocked) {
    assert.throws(() => assertPublicHttpUrl(url), undefined, url);
  }
  assert.equal(assertPublicHttpUrl("https://www.monzart.com.br/").hostname, "www.monzart.com.br");
  assert.equal(assertPublicHttpUrl("http://blog.exemplo.com.br:80/x").port, "");
  assert.equal(assertPublicHttpUrl("https://exemplo.com:443/x").hostname, "exemplo.com");
});

test("templates: slugs/aliases, Titãs bloqueado, autorização", () => {
  assert.equal(normalizeTemplateSlug("jm")?.slug, "jm");
  assert.equal(normalizeTemplateSlug("jm-templates-pro")?.slug, "jm");
  assert.equal(normalizeTemplateSlug("KAWAII")?.slug, "kawaii");
  assert.equal(normalizeTemplateSlug("cidade-hoje")?.slug, "cidadehoje");
  assert.equal(normalizeTemplateSlug("nao-existe"), null);
  assert.equal(Object.keys(TEMPLATE_CATALOG).length, 6);

  const titas = normalizeTemplateSlug("titas");
  // Titãs bloqueado mesmo para dono e mesmo com pedido pago.
  assert.deepEqual(
    decideTemplateDownload({ entry: titas, isOwnerOrAdmin: true, hasPaidOrder: true }),
    { allowed: false, code: "template_blocked" },
  );
  const jm = normalizeTemplateSlug("jm");
  assert.deepEqual(
    decideTemplateDownload({ entry: jm, isOwnerOrAdmin: true, hasPaidOrder: false }),
    { allowed: true, via: "owner" },
  );
  assert.deepEqual(
    decideTemplateDownload({ entry: jm, isOwnerOrAdmin: false, hasPaidOrder: true }),
    { allowed: true, via: "paid_order" },
  );
  assert.deepEqual(
    decideTemplateDownload({ entry: jm, isOwnerOrAdmin: false, hasPaidOrder: false }),
    { allowed: false, code: "template_not_owned" },
  );
});

test("blogger select: só blog da conta conectada", () => {
  const blogs = [
    { id: "111", name: "Meu Blog", url: "https://meu.blogspot.com/" },
    { id: "222", name: "Outro", url: "https://outro.blogspot.com/" },
  ];
  assert.equal(findOwnedBlog(blogs, "222")?.name, "Outro");
  assert.equal(findOwnedBlog(blogs, "999"), null);
});

test("SEO period e limites por plano", () => {
  assert.equal(parseSeoPeriod("28", null), 28);
  assert.equal(parseSeoPeriod("90d", null), 90);
  assert.equal(parseSeoPeriod(null, "7"), 7);
  assert.equal(parseSeoPeriod(null, null), 28);
  assert.equal(parseSeoPeriod("0", null), null);
  assert.equal(parseSeoPeriod("999", null), null);
  assert.equal(parseSeoPeriod("abc", null), null);
  assert.equal(clusterSaveLimit("free", false), 10);
  assert.equal(clusterSaveLimit("premium", false), 200);
  assert.equal(aiFreeCallLimit("free", false), 10);
  assert.ok(aiFreeCallLimit("pro", false) > aiFreeCallLimit("free", false));
});
