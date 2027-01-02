import assert from "node:assert/strict";
import { classifyAuthRefreshError } from "../src/lib/api/v1/auth-refresh.shared.ts";

assert.deepEqual(classifyAuthRefreshError({ status: 400, code: "refresh_token_not_found" }), { kind: "definitive", code: "invalid_token", status: 401 });
assert.deepEqual(classifyAuthRefreshError({ status: 401, message: "Invalid Refresh Token: Refresh Token Not Found" }), { kind: "definitive", code: "invalid_token", status: 401 });
assert.deepEqual(classifyAuthRefreshError({ status: 503, message: "upstream unavailable" }), { kind: "temporary", code: "auth_unavailable", status: 503 });
assert.deepEqual(classifyAuthRefreshError({ status: 0, name: "AuthRetryableFetchError", message: "fetch failed" }), { kind: "temporary", code: "auth_unavailable", status: 503 });
assert.deepEqual(classifyAuthRefreshError({ status: 429, code: "over_request_rate_limit" }), { kind: "temporary", code: "rate_limited", status: 429 });
assert.deepEqual(classifyAuthRefreshError(null), { kind: "temporary", code: "auth_unavailable", status: 503 });
console.log("auth refresh classification tests passed");
