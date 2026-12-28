import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

const schema = fs.readFileSync(new URL("../lib/sqlite.ts", import.meta.url), "utf8");
const match = schema.match(/^\s*period_code TEXT NOT NULL (CHECK \(.*\)),\s*$/m);
assert.ok(match, "accounting_period_controls must declare a database-level period_code CHECK constraint");

const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE period_code_schema_test (period_code TEXT NOT NULL ${match[1]});`);

for (let month = 1; month <= 12; month += 1) {
  const period = `2026-${String(month).padStart(2, "0")}`;
  assert.doesNotThrow(() => db.prepare("INSERT INTO period_code_schema_test (period_code) VALUES (?)").run(period), period);
}

for (const period of ["2026-00", "2026-13", "2026-19", "2026-1a", "26-01", "2026-1", "2026-001"]) {
  assert.throws(
    () => db.prepare("INSERT INTO period_code_schema_test (period_code) VALUES (?)").run(period),
    undefined,
    `Database schema must reject invalid accounting period: ${period}`
  );
}

db.close();
console.log("[PASS] Accounting period schema accepts months 01-12 and rejects malformed/out-of-range months");
