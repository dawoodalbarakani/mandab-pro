import assert from "node:assert/strict";

const BASE = process.env.MANDAB_BASE_URL || "http://127.0.0.1:3000";

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  return { status: response.status, response };
}

async function main() {
  // Run the server with ALLOW_DEMO_MODE=false. No request below carries a session token.
  const state = await request("/api/state");
  assert.equal(state.status, 401, "Anonymous callers must not read the full application state");

  const setup = await request("/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "bootstrap-regression",
      password: "A-Strong-Test-Password-123!",
      displayNameEn: "Regression",
      displayNameAr: "اختبار",
    }),
  });
  assert.equal(setup.status, 503, "Production bootstrap must remain disabled without a setup token");

  const throttleUsername = "rate-limit-regression-user";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const failedLogin = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: throttleUsername, password: "Wrong-Password-123!" }),
    });
    assert.equal(failedLogin.status, 401, "Failed login attempts should be rejected before the threshold");
  }
  const throttledLogin = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: throttleUsername, password: "Wrong-Password-123!" }),
  });
  assert.equal(throttledLogin.status, 429, "Repeated failed login attempts must be throttled");

  const document = await request("/api/documents/SECURITY-REGRESSION-NONEXISTENT");
  assert.equal(document.status, 401, "Anonymous callers must not probe or download documents");

  const backup = await request("/api/backup?role=system_admin");
  assert.equal(backup.status, 401, "Anonymous callers must not export backups");

  const users = await request("/api/auth/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      demoRole: "system_admin",
      username: "unauthorized-regression-user",
      password: "NotARealPassword123!",
      role: "system_admin",
    }),
  });
  assert.equal(users.status, 401, "A body-supplied demoRole must not create privileged users");

  const upload = new FormData();
  upload.append("assetId", "SECURITY-REGRESSION-NONEXISTENT");
  upload.append("role", "system_admin");
  upload.append("file", new Blob(["not a real PDF"], { type: "application/pdf" }), "spoof.pdf");
  const documentUpload = await request("/api/documents", { method: "POST", body: upload });
  assert.equal(documentUpload.status, 401, "Anonymous callers must not upload documents");

  const spoofedAdmin = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "system_admin",
      action: "asset.create",
      payload: {},
    }),
  });
  assert.equal(spoofedAdmin.status, 401, "A body-supplied system_admin role must not authenticate a caller");

  console.log("[PASS] Authentication, bootstrap, rate-limit, and anonymous API access guards");
}

main().catch((error) => {
  console.error("[FAIL] Security regression checks", error);
  process.exitCode = 1;
});
