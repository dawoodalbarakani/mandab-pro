import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const workspace = process.cwd();
const configuredPath = process.env.SQLITE_DB_PATH?.trim() || "./data/mandab-dev.sqlite";
const databasePath = path.resolve(workspace, configuredPath);

if (!databasePath.startsWith(workspace + path.sep)) {
  throw new Error("Invalid SQLITE_DB_PATH: must stay within workspace directory.");
}
if (!fs.existsSync(databasePath)) {
  throw new Error(`SQLite database not found at ${databasePath}. Set SQLITE_DB_PATH to an existing database.`);
}

const db = new DatabaseSync(databasePath);
try {
  const rows = db.prepare(`
    SELECT
      ws.item_id AS item_id,
      ws.warehouse_id AS warehouse_id,
      ws.quantity AS warehouse_quantity,
      COALESCE(SUM(sl.quantity), 0) AS lot_quantity,
      COUNT(sl.id) AS lot_count
    FROM warehouse_stock ws
    LEFT JOIN supply_lots sl
      ON sl.item_id = ws.item_id AND sl.warehouse_id = ws.warehouse_id
    WHERE EXISTS (
      SELECT 1 FROM supply_lots tracked WHERE tracked.item_id = ws.item_id
    )
    GROUP BY ws.item_id, ws.warehouse_id, ws.quantity

    UNION ALL

    SELECT
      sl.item_id AS item_id,
      sl.warehouse_id AS warehouse_id,
      0 AS warehouse_quantity,
      SUM(sl.quantity) AS lot_quantity,
      COUNT(sl.id) AS lot_count
    FROM supply_lots sl
    LEFT JOIN warehouse_stock ws
      ON ws.item_id = sl.item_id AND ws.warehouse_id = sl.warehouse_id
    WHERE ws.item_id IS NULL
    GROUP BY sl.item_id, sl.warehouse_id
    ORDER BY item_id, warehouse_id
  `).all();

  const mismatches = rows
    .map((row) => ({
      itemId: String(row.item_id),
      warehouseId: String(row.warehouse_id),
      warehouseQuantity: Number(row.warehouse_quantity),
      lotQuantity: Number(row.lot_quantity),
      lotCount: Number(row.lot_count),
      difference: Number(row.warehouse_quantity) - Number(row.lot_quantity),
    }))
    .filter((row) => row.difference !== 0);

  const report = {
    checkedAt: new Date().toISOString(),
    checkedPairs: rows.length,
    mismatchCount: mismatches.length,
    mismatches,
    mode: process.argv.includes("--strict") ? "strict" : "report-only",
  };

  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--strict") && mismatches.length > 0) {
    process.exitCode = 2;
  }
} finally {
  db.close();
}
