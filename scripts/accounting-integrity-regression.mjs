import assert from "node:assert/strict";

const BASE = process.env.MANDAB_BASE_URL || "http://127.0.0.1:3000";
const ADMIN_USERNAME = "ci-regression-admin";
const ADMIN_PASSWORD = "A-Strong-Test-Password-123!";

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  return { status: response.status, response };
}

function sessionCookie(response) {
  const value = response.headers.get("set-cookie") || "";
  const match = value.match(/mandab_session=([^;]+)/);
  assert.ok(match?.[1], "Expected an HttpOnly session cookie");
  assert.match(value, /httponly/i);
  return `mandab_session=${match[1]}`;
}

async function main() {
  const login = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: ADMIN_USERNAME, password: ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200, "CI administrator must sign in");
  const cookie = sessionCookie(login.response);
  const loginBody = await login.response.json();
  assert.equal(loginBody.token, undefined, "Session token must not be exposed in JSON");

  const stateResponse = await request("/api/state", { headers: { Cookie: cookie } });
  assert.equal(stateResponse.status, 200);
  const state = (await stateResponse.response.json()).state;
  const book = state.accountingBooks.find((candidate) => candidate.active);
  assert.ok(book, "Seeded active accounting book is required");
  const expense = state.chartOfAccounts.find((account) => account.type === "expense" && account.isActive);
  const asset = state.chartOfAccounts.find((account) => account.type === "asset" && account.isActive);
  assert.ok(expense && asset, "Active expense and asset accounts are required");

  const journalAction = async (payload) => request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.journal_entry_create", payload }),
  });

  const invalidExchangeCurrency = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      action: "enterprise.exchange_rate_add",
      payload: { fromCurrency: "CI-UNKNOWN", toCurrency: book.functionalCurrency, rate: 1.25 },
    }),
  });
  assert.equal(invalidExchangeCurrency.status, 400, "Exchange rates must reference active currencies");

  const sameCurrencyRate = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      action: "enterprise.exchange_rate_add",
      payload: { fromCurrency: book.functionalCurrency, toCurrency: book.functionalCurrency, rate: 1 },
    }),
  });
  assert.equal(sameCurrencyRate.status, 400, "Exchange rates cannot map a currency to itself");

  const entryNumber = `CI-JE-${Date.now()}`;
  const validJournal = {
    bookId: book.id,
    entryNumber,
    accountingDate: new Date().toISOString().slice(0, 10),
    description: { en: "CI balanced journal regression", ar: "اختبار القيد المتوازن" },
    lines: [
      { accountId: expense.id, debit: 125.25, credit: 0, currencyCode: book.functionalCurrency },
      { accountId: asset.id, debit: 0, credit: 125.25, currencyCode: book.functionalCurrency },
    ],
  };

  const unbalanced = await journalAction({
    ...validJournal,
    entryNumber: `${entryNumber}-UNBALANCED`,
    lines: [
      { accountId: expense.id, debit: 100, credit: 0, currencyCode: book.functionalCurrency },
      { accountId: asset.id, debit: 0, credit: 99, currencyCode: book.functionalCurrency },
    ],
  });
  assert.equal(unbalanced.status, 400, "Unbalanced journals must be rejected");

  const invalidAccount = await journalAction({
    ...validJournal,
    entryNumber: `${entryNumber}-INVALID-ACCOUNT`,
    lines: [
      { accountId: "CI-NO-SUCH-ACCOUNT", debit: 100, credit: 0, currencyCode: book.functionalCurrency },
      { accountId: asset.id, debit: 0, credit: 100, currencyCode: book.functionalCurrency },
    ],
  });
  assert.equal(invalidAccount.status, 400, "Unknown chart-of-account references must be rejected");

  const invalidDate = await journalAction({ ...validJournal, entryNumber: `${entryNumber}-INVALID-DATE`, accountingDate: "2026-02-31" });
  assert.equal(invalidDate.status, 400, "Invalid calendar dates must be rejected");

  const posted = await journalAction(validJournal);
  assert.equal(posted.status, 200, "Balanced manual journal should post successfully");

  const duplicate = await journalAction(validJournal);
  assert.equal(duplicate.status, 409, "Duplicate journal entry numbers must be rejected");

  const now = new Date();
  const priorMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const periodCode = `${priorMonth.getUTCFullYear()}-${String(priorMonth.getUTCMonth() + 1).padStart(2, "0")}`;
  const depreciation = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      action: "enterprise.depreciation_run",
      payload: { bookId: book.id, periodCode },
    }),
  });
  assert.equal(depreciation.status, 200, "Eligible assets should produce a balanced depreciation run");
  const postDepreciationStateResponse = await request("/api/state", { headers: { Cookie: cookie } });
  assert.equal(postDepreciationStateResponse.status, 200);
  const postDepreciationState = (await postDepreciationStateResponse.response.json()).state;
  const postedRun = postDepreciationState.depreciationRuns.find(
    (run) => run.bookId === book.id && run.periodCode === periodCode && run.status === "posted"
  );
  assert.ok(postedRun, "Posted depreciation run must be persisted");
  const depreciationEntry = postDepreciationState.journalEntries.find(
    (entry) => entry.id === postedRun.journalEntryId
  );
  assert.ok(depreciationEntry, "Depreciation run must link to its journal entry");
  assert.equal(depreciationEntry.totalDebit, depreciationEntry.totalCredit, "Depreciation journal header must balance");
  assert.ok(depreciationEntry.lines.length >= 2, "Depreciation journal must contain debit and credit lines");
  const allowedDepreciationAccounts = new Set(["acc-6500", "acc-1590", "acc-6510", "acc-1591"]);
  assert.ok(
    depreciationEntry.lines.every((line) => allowedDepreciationAccounts.has(line.accountId)),
    "Depreciation must use category-specific configured ledger accounts"
  );

  const duplicateDepreciation = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      action: "enterprise.depreciation_run",
      payload: { bookId: book.id, periodCode },
    }),
  });
  assert.equal(duplicateDepreciation.status, 409, "A depreciation period must not be posted twice");

  const futurePeriod = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
  const futureCode = `${futurePeriod.getUTCFullYear()}-${String(futurePeriod.getUTCMonth() + 1).padStart(2, "0")}`;
  const futureDepreciation = await request("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      action: "enterprise.depreciation_run",
      payload: { bookId: book.id, periodCode: futureCode },
    }),
  });
  assert.equal(futureDepreciation.status, 400, "Future depreciation periods must not be posted");

  const futurePeriodClose = await request("/api/actions", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.period_close", payload: { bookId: book.id, periodCode: futureCode } }),
  });
  assert.equal(futurePeriodClose.status, 400, "Future accounting periods must not be closed");


  const closePeriod = await request("/api/actions", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.period_close", payload: { bookId: book.id, periodCode } }),
  });
  assert.equal(closePeriod.status, 200, "System administrator should close an accounting period");

  const blockedJournal = await request("/api/actions", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.journal_entry_create", payload: {
      bookId: book.id, entryNumber: "JE-CLOSED-" + Date.now(), accountingDate: periodCode + "-15",
      description: { en: "Closed-period regression", ar: "اختبار فترة مقفلة" },
      lines: [
        { accountId: expense.id, debit: 1, credit: 0, currencyCode: book.functionalCurrency },
        { accountId: asset.id, debit: 0, credit: 1, currencyCode: book.functionalCurrency },
      ],
    } }),
  });
  assert.equal(blockedJournal.status, 409, "Manual journal posting must be blocked in a closed period");

  const blockedDepreciation = await request("/api/actions", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.depreciation_run", payload: { bookId: book.id, periodCode } }),
  });
  assert.equal(blockedDepreciation.status, 409, "Depreciation posting must be blocked in a closed period");

  const reopenPeriod = await request("/api/actions", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "enterprise.period_reopen", payload: { bookId: book.id, periodCode } }),
  });
  assert.equal(reopenPeriod.status, 200, "System administrator should reopen a closed period with an audit trail");

  const reopenedJournal = await journalAction({
    ...validJournal,
    entryNumber: `JE-REOPENED-${Date.now()}`,
    accountingDate: periodCode + "-16",
  });
  assert.equal(reopenedJournal.status, 200, "Manual journal posting should resume after an administrator reopens the period");

  console.log("[PASS] Journal balancing, account/date validation, duplicate protection, and depreciation posting/idempotency");
}

main().catch((error) => {
  console.error("[FAIL] Accounting regression checks", error);
  process.exitCode = 1;
});
