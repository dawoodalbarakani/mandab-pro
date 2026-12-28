import assert from "node:assert/strict";

const BASE = process.env.MANDAB_BASE_URL || "http://127.0.0.1:3000";
const SETUP_TOKEN = process.env.INITIAL_ADMIN_SETUP_TOKEN || "";

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  return { status: response.status, response };
}

function cookieFrom(response) {
  const value = response.headers.get("set-cookie") || "";
  const match = value.match(/mandab_session=([^;]+)/);
  assert.ok(match?.[1], "Expected the server to issue a mandab_session cookie");
  return `mandab_session=${match[1]}`;
}

async function main() {
  // Production mode: anonymous callers must not receive the database state.
  const state = await request("/api/state");
  assert.equal(state.status, 401, "Anonymous callers must not read the full application state");

  const setupWithoutToken = await request("/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "bootstrap-regression",
      password: "A-Strong-Test-Password-123!",
      displayNameEn: "Regression",
      displayNameAr: "اختبار",
    }),
  });
  assert.equal(
    setupWithoutToken.status,
    SETUP_TOKEN ? 403 : 503,
    "Production bootstrap must reject missing setup credentials"
  );

  const oversizedSetupToken = await request("/api/auth/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "oversized-setup-token",
      password: "A-Strong-Test-Password-123!",
      setupToken: "x".repeat(257),
    }),
  });
  assert.equal(oversizedSetupToken.status, 400, "Oversized bootstrap tokens must be rejected");

  const oversizedPassword = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "bounded-input-user", password: "x".repeat(257) }),
  });
  assert.equal(oversizedPassword.status, 400, "Oversized passwords must be rejected before password hashing");

  const oversizedUsername = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "u".repeat(129), password: "A-Strong-Test-Password-123!" }),
  });
  assert.equal(oversizedUsername.status, 400, "Oversized usernames must be rejected");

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

  // The CI environment supplies a disposable bootstrap token to exercise real session and scope checks.
  if (SETUP_TOKEN) {
    const setup = await request("/api/auth/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "ci-regression-admin",
        password: "A-Strong-Test-Password-123!",
        displayNameEn: "CI Admin",
        displayNameAr: "مدير الاختبار",
        setupToken: SETUP_TOKEN,
      }),
    });
    assert.equal(setup.status, 200, "A valid setup token should initialize the first administrator");
    const adminCookie = cookieFrom(setup.response);
    const setupPayload = await setup.response.json();
    assert.equal(setupPayload.token, undefined, "Session token must not be exposed in the setup JSON response");
    assert.match(setup.response.headers.get("set-cookie") || "", /httponly/i);
    assert.match(setup.response.headers.get("set-cookie") || "", /samesite=strict/i);

    const initialState = setupPayload.state;
    assert.ok(initialState?.departments?.length >= 2, "Scope regression test requires at least two seeded departments");
    assert.ok(initialState?.assets?.length > 0, "Scope regression test requires seeded assets");
    const ownDepartmentId = initialState.departments[0].id;
    const otherDepartment = initialState.departments.find((department) => department.id !== ownDepartmentId);
    const ownAsset = initialState.assets.find((asset) => asset.departmentId === ownDepartmentId);
    const otherAsset = initialState.assets.find((asset) => asset.departmentId === otherDepartment.id);
    assert.ok(ownAsset, "Expected at least one asset in the selected department");
    assert.ok(otherAsset, "Expected at least one asset outside the selected department");

    const createScopedUser = await request("/api/auth/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        username: "ci-biomedical-scope",
        password: "A-Strong-User-Password-123!",
        displayNameEn: "Scope Test",
        displayNameAr: "اختبار النطاق",
        role: "biomedical_staff",
        departmentId: ownDepartmentId,
      }),
    });
    assert.equal(createScopedUser.status, 200, "Administrator should create a department-scoped biomedical user");

    const createCustodianUser = await request("/api/auth/users", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        username: "ci-custodian-permissions",
        password: "A-Strong-User-Password-123!",
        displayNameEn: "Custodian Permission Test",
        displayNameAr: "اختبار صلاحيات أمين العهدة",
        role: "department_custodian",
        departmentId: ownDepartmentId,
      }),
    });
    assert.equal(createCustodianUser.status, 200, "Administrator should create a department-scoped custodian");

    const scopedLogin = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "ci-biomedical-scope",
        password: "A-Strong-User-Password-123!",
      }),
    });
    assert.equal(scopedLogin.status, 200, "Department-scoped user should be able to sign in");
    const scopedCookie = cookieFrom(scopedLogin.response);
    const loginPayload = await scopedLogin.response.json();
    assert.equal(loginPayload.token, undefined, "Session token must not be exposed in the login JSON response");
    assert.equal(loginPayload.user.role, "biomedical_staff", "Login must preserve the department-scoped role");
    assert.equal(loginPayload.user.departmentId, ownDepartmentId, "Login must preserve the assigned department");
    assert.notEqual(otherAsset.departmentId, ownDepartmentId, "Cross-department upload fixture must target a different department");

    const custodianLogin = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "ci-custodian-permissions",
        password: "A-Strong-User-Password-123!",
      }),
    });
    assert.equal(custodianLogin.status, 200, "Department custodian should be able to sign in");
    const custodianCookie = cookieFrom(custodianLogin.response);

    const scopedStateResponse = await request("/api/state", { headers: { Cookie: scopedCookie } });
    assert.equal(scopedStateResponse.status, 200, "Authenticated department user should read their scoped state");
    const scopedStatePayload = await scopedStateResponse.response.json();
    const scopedState = scopedStatePayload.state;
    assert.ok(scopedState.assets.length > 0, "Department user should retain access to their own assets");
    assert.ok(scopedState.assets.every((asset) => asset.departmentId === ownDepartmentId), "State must not include assets from other departments");
    assert.equal(scopedState.departments.length, 1, "State must expose exactly the user's department");
    assert.ok(scopedState.departments.every((department) => department.id === ownDepartmentId), "State must expose only the user's department");
    assert.equal(scopedState.users.length, 1, "Department user should only see their own user record");
    assert.ok(scopedState.users.every((user) => user.id === loginPayload.user.id), "State must not disclose other user accounts");
    assert.equal(scopedState.chartOfAccounts.length, 0, "Department users must not receive accounting chart data");
    assert.equal(scopedState.auditLogs.length, 0, "Department users must not receive global audit logs");

    const crossDepartmentAssetUpdate = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        role: "system_admin",
        action: "asset.update",
        payload: { id: otherAsset.id, patch: {} },
      }),
    });
    assert.equal(crossDepartmentAssetUpdate.status, 403, "A spoofed system_admin body must not permit cross-department asset updates");

    const crossDepartmentRequisition = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        role: "system_admin",
        action: "requisition.create",
        payload: { departmentId: otherDepartment.id },
      }),
    });
    assert.equal(crossDepartmentRequisition.status, 403, "Department users must not create requisitions for another department");

    const crossDepartmentScan = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        action: "asset.scan_ping",
        payload: { assetId: otherAsset.id },
      }),
    });
    assert.equal(crossDepartmentScan.status, 403, "Department users must not update scan metadata for another department's assets");

    const crossDepartmentIssue = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        action: "asset.report_issue",
        payload: { assetId: otherAsset.id, titleEn: "Scope regression", titleAr: "اختبار النطاق" },
      }),
    });
    assert.equal(crossDepartmentIssue.status, 403, "Department users must not report issues against another department's assets");

    const forbiddenOwnDepartmentScan = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custodianCookie },
      body: JSON.stringify({
        action: "asset.scan_ping",
        payload: { assetId: ownAsset.id, locationEn: "Unauthorized scan" },
      }),
    });
    assert.equal(forbiddenOwnDepartmentScan.status, 403, "Department custodians without asset:edit must not mutate asset scan metadata");

    const forbiddenOwnDepartmentIssue = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: custodianCookie },
      body: JSON.stringify({
        action: "asset.report_issue",
        payload: { assetId: ownAsset.id, titleEn: "Unauthorized issue", titleAr: "بلاغ غير مصرح" },
      }),
    });
    assert.equal(forbiddenOwnDepartmentIssue.status, 403, "Department custodians without maintenance:manage must not create maintenance orders");

    const crossDepartmentUpload = new FormData();
    crossDepartmentUpload.append("assetId", otherAsset.id);
    crossDepartmentUpload.append("file", new Blob(["%PDF-1.7\\n"], { type: "application/pdf" }), "other.pdf");
    const forbiddenUpload = await request("/api/documents", {
      method: "POST",
      headers: { Cookie: scopedCookie },
      body: crossDepartmentUpload,
    });
    if (forbiddenUpload.status !== 403) {
      const uploadBody = await forbiddenUpload.response.json().catch(() => null);
      const uploadState = uploadBody?.state;
      console.error("[document-upload-regression]", JSON.stringify({
        status: forbiddenUpload.status,
        actor: { role: loginPayload.user.role, departmentId: loginPayload.user.departmentId, userId: loginPayload.user.id },
        target: { id: otherAsset.id, departmentId: otherAsset.departmentId },
        responseError: uploadBody?.error ?? null,
        responseStateAssetCount: uploadState?.assets?.length ?? null,
        responseStateContainsTarget: uploadState?.assets?.some((asset) => asset.id === otherAsset.id) ?? null,
      }));
    }
    assert.equal(forbiddenUpload.status, 403, "Department users must not upload documents to other departments' assets");

    const openCustodyAssets = new Set((initialState.custodyRecords || [])
      .filter((record) => ["pending_ack", "acknowledged", "overdue"].includes(record.status))
      .map((record) => record.assetId));
    const custodyCandidates = initialState.assets.filter((asset) => asset.status === "active" && !openCustodyAssets.has(asset.id));
    assert.ok(custodyCandidates.length >= 2, "Custody lifecycle regression requires two active assets without open custody records");
    const custodyAction = (action, payload) => request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ action, payload }),
    });
    const custodyPayload = (assetId) => ({
      assetId, assigneeType: "department", assigneeId: ownDepartmentId,
      dueAckDate: new Date(Date.now() + 86400000).toISOString(),
      conditionAtHandover: "good", notes: "CI custody lifecycle regression",
    });
    const firstCustody = await custodyAction("custody.assign", custodyPayload(custodyCandidates[0].id));
    assert.equal(firstCustody.status, 200, "An active asset without open custody may be assigned");
    const duplicateCustody = await custodyAction("custody.assign", custodyPayload(custodyCandidates[0].id));
    assert.equal(duplicateCustody.status, 409, "An asset cannot receive a second open custody assignment");

    const inactiveAssetId = custodyCandidates[1].id;
    const deactivateForCustody = await custodyAction("asset.toggleDeactivate", { id: inactiveAssetId });
    assert.equal(deactivateForCustody.status, 200, "CI should be able to deactivate a test asset");
    const inactiveCustody = await custodyAction("custody.assign", custodyPayload(inactiveAssetId));
    assert.equal(inactiveCustody.status, 409, "Inactive assets must not be assigned into custody");
    const reactivateAfterCustody = await custodyAction("asset.toggleDeactivate", { id: inactiveAssetId });
    assert.equal(reactivateAfterCustody.status, 200, "CI should restore the test asset after the inactive-custody assertion");
    const forbiddenPeriodClose = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        action: "enterprise.period_close",
        payload: { bookId: initialState.accountingBooks.find((book) => book.active).id, periodCode: new Date().toISOString().slice(0, 7) },
      }),
    });
    assert.equal(forbiddenPeriodClose.status, 403, "Non-administrator department users must not close accounting periods");
    const forbiddenTransfer = await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: scopedCookie },
      body: JSON.stringify({
        action: "inventory.move",
        payload: { type: "transfer" },
      }),
    });
    assert.equal(forbiddenTransfer.status, 403, "Biomedical staff must not transfer or receive warehouse stock");

    const ownUpload = new FormData();
    ownUpload.append("assetId", ownAsset.id);
    ownUpload.append("file", new Blob(["this is not a PDF"], { type: "application/pdf" }), "fake.pdf");
    const spoofedPdf = await request("/api/documents", {
      method: "POST",
      headers: { Cookie: scopedCookie },
      body: ownUpload,
    });
    assert.equal(spoofedPdf.status, 400, "PDF MIME spoofing must fail content signature validation");

    const validOwnUpload = new FormData();
    validOwnUpload.append("assetId", ownAsset.id);
    validOwnUpload.append("file", new Blob(["%PDF-1.7\\n"], { type: "application/pdf" }), "own-asset.pdf");
    const acceptedUpload = await request("/api/documents", {
      method: "POST",
      headers: { Cookie: scopedCookie },
      body: validOwnUpload,
    });
    assert.equal(acceptedUpload.status, 200, "Department users should upload documents to assets in their assigned department");



    const logout = await request("/api/auth/logout", {
      method: "POST",
      headers: { Cookie: scopedCookie },
    });
    assert.equal(logout.status, 200, "Logout should revoke the current session");
    const afterLogout = await request("/api/state", { headers: { Cookie: scopedCookie } });
    assert.equal(afterLogout.status, 401, "A revoked session must no longer access application state");

    console.log("[PASS] HttpOnly sessions, department isolation, cross-department denial, and document signature checks");
  }

  console.log("[PASS] Authentication, bootstrap, rate-limit, and anonymous API access guards");
}

main().catch((error) => {
  console.error("[FAIL] Security regression checks", error);
  process.exitCode = 1;
});
