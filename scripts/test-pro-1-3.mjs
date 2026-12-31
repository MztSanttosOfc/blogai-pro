import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const shared=readFileSync(new URL("../src/lib/pro-1-3.shared.ts",import.meta.url),"utf8");
assert.match(shared,/sanitizeDiagnostic/); assert.match(shared,/localizedApiMessage/);
assert.doesNotMatch(shared,/service_role|GOOGLE_CLIENT_SECRET\s*=/);
const migration=readFileSync(new URL("../supabase/migrations/20261231160000_pro_1_3_0.sql",import.meta.url),"utf8");
for(const t of ["app_error_reports","user_notifications","notification_devices","support_tickets","user_onboarding"]) assert.match(migration,new RegExp(t));
assert.match(migration,/REVOKE ALL/);
console.log("pro 1.3 backend contract tests passed");
