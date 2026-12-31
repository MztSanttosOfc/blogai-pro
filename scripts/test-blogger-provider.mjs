import assert from "node:assert/strict";
import test from "node:test";

import {
  BLOGGER_REQUIRED_SCOPES,
  bloggerReconnectMessage,
  validateProviderTokenInfo,
} from "../src/lib/blogger-provider.shared.ts";

const clientId = "123-example.apps.googleusercontent.com";
const fullScope = `${BLOGGER_REQUIRED_SCOPES.join(" ")} https://www.googleapis.com/auth/userinfo.email`;

test("provider token válido do cliente BlogAI Pro é aceito", () => {
  const result = validateProviderTokenInfo(
    { azp: clientId, scope: fullScope, expires_in: "3599", email: "dono@example.com" },
    clientId,
  );
  assert.equal(result.email, "dono@example.com");
  assert.equal(result.expiresInSeconds, 3599);
  assert.equal(result.clientId, clientId);
});

test("provider token sem escopo Blogger/Search Console é recusado", () => {
  assert.throws(
    () =>
      validateProviderTokenInfo(
        { azp: clientId, scope: "openid email", expires_in: 3600 },
        clientId,
      ),
    /não liberou todas as permissões/,
  );
});

test("provider token de outro aplicativo é recusado", () => {
  assert.throws(
    () =>
      validateProviderTokenInfo(
        { azp: "outro.apps.googleusercontent.com", scope: fullScope, expires_in: 3600 },
        clientId,
      ),
    /outro aplicativo/,
  );
});

test("provider token expirado pede reconexão, não configuração do servidor", () => {
  assert.throws(
    () => validateProviderTokenInfo({ azp: clientId, scope: fullScope, expires_in: 0 }, clientId),
    /Reconectar conta Google/,
  );
  assert.doesNotMatch(bloggerReconnectMessage(), /não configurada/);
});
