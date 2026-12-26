import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSeedState } from "./seed";
import { getRoleDefinition } from "./rbac";
import {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetStatus,
  AuditItemFinding,
  AuditLogEntry,
  AuditSession,
  AuditSessionStatus,
  CustodyRecord,
  CustodyStatus,
  Department,
  MandabState,
  StaffMember,
  StockMovement,
  StockMovementType,
  SupplyItem,
  UserRole,
  Warehouse,
} from "./types";
import { generateId } from "./utils";

const globalForSqlite = globalThis as unknown as {
  __mandabSqliteDb?: DatabaseSync;
};

function resolveDbPath(): string {
  const baseDir = process.cwd();
  const configured = process.env.SQLITE_DB_PATH?.trim() || "./data/mandab-dev.sqlite";
  const resolved = path.resolve(baseDir, configured);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error("Invalid SQLITE_DB_PATH: must stay within workspace directory.");
  }
  return resolved;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS departments (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  building_en  TEXT NOT NULL,
  building_ar  TEXT NOT NULL,
  floor        TEXT NOT NULL,
  room_count   INTEGER NOT NULL CHECK (room_count >= 1),
  head_name_en TEXT NOT NULL,
  head_name_ar TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS warehouses (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,
  name_en         TEXT NOT NULL,
  name_ar         TEXT NOT NULL,
  building_en     TEXT NOT NULL,
  building_ar     TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('medical', 'consumables', 'surgical', 'pharmacy')),
  manager_name_en TEXT NOT NULL,
  manager_name_ar TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS staff (
  id            TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  title_en      TEXT NOT NULL,
  title_ar      TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id),
  role          TEXT NOT NULL CHECK (role IN (
    'system_admin',
    'executive_readonly',
    'asset_manager',
    'warehouse_manager',
    'department_custodian',
    'biomedical_staff',
    'auditor'
  ))
);

CREATE TABLE IF NOT EXISTS assets (
  id                    TEXT PRIMARY KEY,
  category              TEXT NOT NULL CHECK (category IN ('medical', 'non_medical', 'it_equipment', 'furniture')),
  name_en               TEXT NOT NULL,
  name_ar               TEXT NOT NULL,
  description_en        TEXT NOT NULL DEFAULT '',
  description_ar        TEXT NOT NULL DEFAULT '',
  manufacturer          TEXT NOT NULL,
  model                 TEXT NOT NULL,
  serial_number         TEXT NOT NULL UNIQUE,
  acquisition_date      TEXT NOT NULL,
  acquisition_cost      REAL NOT NULL CHECK (acquisition_cost >= 0),
  warranty_until        TEXT NOT NULL,
  condition             TEXT NOT NULL CHECK (condition IN ('excellent', 'good', 'fair', 'poor')),
  status                TEXT NOT NULL CHECK (status IN ('active', 'in_maintenance', 'retired', 'deactivated')),
  department_id         TEXT NOT NULL REFERENCES departments(id),
  building_en           TEXT NOT NULL,
  building_ar           TEXT NOT NULL,
  floor                 TEXT NOT NULL,
  room                  TEXT NOT NULL,
  custodian_id          TEXT,
  custodian_name_en     TEXT,
  custodian_name_ar     TEXT,
  last_maintenance_date TEXT NOT NULL,
  notes                 TEXT
);

CREATE TABLE IF NOT EXISTS custody_records (
  id                    TEXT PRIMARY KEY,
  asset_id              TEXT NOT NULL REFERENCES assets(id),
  assignee_type         TEXT NOT NULL CHECK (assignee_type IN ('employee', 'department')),
  assignee_id           TEXT NOT NULL,
  assignee_name_en      TEXT NOT NULL,
  assignee_name_ar      TEXT NOT NULL,
  department_id         TEXT NOT NULL REFERENCES departments(id),
  handed_over_by_en     TEXT NOT NULL,
  handed_over_by_ar     TEXT NOT NULL,
  handover_date         TEXT NOT NULL,
  due_ack_date          TEXT NOT NULL,
  acknowledged_date     TEXT,
  return_date           TEXT,
  status                TEXT NOT NULL CHECK (status IN ('pending_ack', 'acknowledged', 'returned', 'overdue')),
  condition_at_handover TEXT NOT NULL CHECK (condition_at_handover IN ('excellent', 'good', 'fair', 'poor')),
  condition_at_return   TEXT CHECK (condition_at_return IN ('excellent', 'good', 'fair', 'poor')),
  notes                 TEXT
);

CREATE TABLE IF NOT EXISTS supply_items (
  id           TEXT PRIMARY KEY,
  sku          TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('consumables', 'surgical', 'diagnostic', 'ppe', 'biomedical_parts')),
  unit_en      TEXT NOT NULL,
  unit_ar      TEXT NOT NULL,
  min_stock    INTEGER NOT NULL CHECK (min_stock >= 0),
  batch_number TEXT NOT NULL,
  expiry_date  TEXT,
  unit_cost    REAL NOT NULL CHECK (unit_cost >= 0)
);

CREATE TABLE IF NOT EXISTS warehouse_stock (
  item_id      TEXT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  quantity     INTEGER NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (item_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id                TEXT PRIMARY KEY,
  item_id           TEXT NOT NULL REFERENCES supply_items(id),
  type              TEXT NOT NULL CHECK (type IN ('receipt', 'issue', 'return', 'transfer', 'adjustment')),
  quantity          INTEGER NOT NULL CHECK (quantity >= 0),
  delta             INTEGER,
  from_warehouse_id TEXT REFERENCES warehouses(id),
  to_warehouse_id   TEXT REFERENCES warehouses(id),
  department_id     TEXT REFERENCES departments(id),
  reference         TEXT NOT NULL,
  performed_by_en   TEXT NOT NULL,
  performed_by_ar   TEXT NOT NULL,
  performed_role    TEXT NOT NULL,
  timestamp         TEXT NOT NULL,
  notes             TEXT
);

CREATE TABLE IF NOT EXISTS audit_sessions (
  id            TEXT PRIMARY KEY,
  title_en      TEXT NOT NULL,
  title_ar      TEXT NOT NULL,
  scope_type    TEXT NOT NULL CHECK (scope_type IN ('department', 'warehouse')),
  scope_id      TEXT NOT NULL,
  scope_name_en TEXT NOT NULL,
  scope_name_ar TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('in_progress', 'pending_approval', 'approved', 'rejected')),
  started_by_en TEXT NOT NULL,
  started_by_ar TEXT NOT NULL,
  started_at    TEXT NOT NULL,
  submitted_at  TEXT,
  approved_by_en TEXT,
  approved_by_ar TEXT,
  approved_at   TEXT,
  approval_note TEXT
);

CREATE TABLE IF NOT EXISTS audit_items (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL REFERENCES audit_sessions(id) ON DELETE CASCADE,
  code                 TEXT NOT NULL,
  entity_type          TEXT NOT NULL CHECK (entity_type IN ('asset', 'supply', 'unknown')),
  name_en              TEXT NOT NULL,
  name_ar              TEXT NOT NULL,
  expected_location_en TEXT NOT NULL,
  expected_location_ar TEXT NOT NULL,
  actual_location_en   TEXT NOT NULL,
  actual_location_ar   TEXT NOT NULL,
  finding              TEXT NOT NULL CHECK (finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered')),
  counted_by_en        TEXT NOT NULL,
  counted_by_ar        TEXT NOT NULL,
  timestamp            TEXT NOT NULL,
  notes                TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id            TEXT PRIMARY KEY,
  timestamp     TEXT NOT NULL,
  actor_name_en TEXT NOT NULL,
  actor_name_ar TEXT NOT NULL,
  actor_role    TEXT NOT NULL,
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  summary_en    TEXT NOT NULL,
  summary_ar    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_dept ON assets(department_id);
CREATE INDEX IF NOT EXISTS idx_custody_asset ON custody_records(asset_id);
CREATE INDEX IF NOT EXISTS idx_movements_item ON stock_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_audit_items_session ON audit_items(session_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(timestamp DESC);
`;

function seedDatabase(db: DatabaseSync, seed: MandabState): void {
  const insDept = db.prepare(`
    INSERT INTO departments (id, code, name_en, name_ar, building_en, building_ar, floor, room_count, head_name_en, head_name_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const d of seed.departments) {
    insDept.run(d.id, d.code, d.name.en, d.name.ar, d.building.en, d.building.ar, d.floor, d.roomCount, d.headName.en, d.headName.ar);
  }

  const insWh = db.prepare(`
    INSERT INTO warehouses (id, code, name_en, name_ar, building_en, building_ar, type, manager_name_en, manager_name_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const w of seed.warehouses) {
    insWh.run(w.id, w.code, w.name.en, w.name.ar, w.building.en, w.building.ar, w.type, w.managerName.en, w.managerName.ar);
  }

  const insStaff = db.prepare(`
    INSERT INTO staff (id, employee_code, name_en, name_ar, title_en, title_ar, department_id, role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of seed.staff) {
    insStaff.run(s.id, s.employeeCode, s.name.en, s.name.ar, s.title.en, s.title.ar, s.departmentId, s.role);
  }

  const insAsset = db.prepare(`
    INSERT INTO assets (
      id, category, name_en, name_ar, description_en, description_ar,
      manufacturer, model, serial_number, acquisition_date, acquisition_cost,
      warranty_until, condition, status, department_id, building_en, building_ar,
      floor, room, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of seed.assets) {
    insAsset.run(
      a.id,
      a.category,
      a.name.en,
      a.name.ar,
      a.description.en,
      a.description.ar,
      a.manufacturer,
      a.model,
      a.serialNumber,
      a.acquisitionDate,
      a.acquisitionCost,
      a.warrantyUntil,
      a.condition,
      a.status,
      a.departmentId,
      a.building.en,
      a.building.ar,
      a.floor,
      a.room,
      a.custodianId,
      a.custodianName?.en ?? null,
      a.custodianName?.ar ?? null,
      a.lastMaintenanceDate,
      a.notes ?? null
    );
  }

  const insCustody = db.prepare(`
    INSERT INTO custody_records (
      id, asset_id, assignee_type, assignee_id, assignee_name_en, assignee_name_ar,
      department_id, handed_over_by_en, handed_over_by_ar, handover_date, due_ack_date,
      acknowledged_date, return_date, status, condition_at_handover, condition_at_return, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of seed.custodyRecords) {
    insCustody.run(
      c.id,
      c.assetId,
      c.assigneeType,
      c.assigneeId,
      c.assigneeName.en,
      c.assigneeName.ar,
      c.departmentId,
      c.handedOverBy.en,
      c.handedOverBy.ar,
      c.handoverDate,
      c.dueAckDate,
      c.acknowledgedDate ?? null,
      c.returnDate ?? null,
      c.status,
      c.conditionAtHandover,
      c.conditionAtReturn ?? null,
      c.notes ?? null
    );
  }

  const insSupply = db.prepare(`
    INSERT INTO supply_items (id, sku, name_en, name_ar, category, unit_en, unit_ar, min_stock, batch_number, expiry_date, unit_cost)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insStock = db.prepare(`
    INSERT INTO warehouse_stock (item_id, warehouse_id, quantity) VALUES (?, ?, ?)
  `);
  for (const item of seed.supplies) {
    insSupply.run(
      item.id,
      item.sku,
      item.name.en,
      item.name.ar,
      item.category,
      item.unit.en,
      item.unit.ar,
      item.minStock,
      item.batchNumber,
      item.expiryDate ?? null,
      item.unitCost
    );
    for (const [whId, qty] of Object.entries(item.stockByWarehouse)) {
      insStock.run(item.id, whId, qty);
    }
  }

  const insMove = db.prepare(`
    INSERT INTO stock_movements (
      id, item_id, type, quantity, delta, from_warehouse_id, to_warehouse_id,
      department_id, reference, performed_by_en, performed_by_ar, performed_role, timestamp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const m of seed.movements) {
    insMove.run(
      m.id,
      m.itemId,
      m.type,
      m.quantity,
      m.delta ?? null,
      m.fromWarehouseId ?? null,
      m.toWarehouseId ?? null,
      m.departmentId ?? null,
      m.reference,
      m.performedBy.en,
      m.performedBy.ar,
      m.performedRole,
      m.timestamp,
      m.notes ?? null
    );
  }

  const insSession = db.prepare(`
    INSERT INTO audit_sessions (
      id, title_en, title_ar, scope_type, scope_id, scope_name_en, scope_name_ar,
      status, started_by_en, started_by_ar, started_at, submitted_at, approved_by_en,
      approved_by_ar, approved_at, approval_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insAuditItem = db.prepare(`
    INSERT INTO audit_items (
      id, session_id, code, entity_type, name_en, name_ar, expected_location_en, expected_location_ar,
      actual_location_en, actual_location_ar, finding, counted_by_en, counted_by_ar, timestamp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of seed.auditSessions) {
    insSession.run(
      s.id,
      s.title.en,
      s.title.ar,
      s.scopeType,
      s.scopeId,
      s.scopeName.en,
      s.scopeName.ar,
      s.status,
      s.startedBy.en,
      s.startedBy.ar,
      s.startedAt,
      s.submittedAt ?? null,
      s.approvedBy?.en ?? null,
      s.approvedBy?.ar ?? null,
      s.approvedAt ?? null,
      s.approvalNote ?? null
    );
    for (const ai of s.items) {
      insAuditItem.run(
        ai.id,
        s.id,
        ai.code,
        ai.entityType,
        ai.name.en,
        ai.name.ar,
        ai.expectedLocation.en,
        ai.expectedLocation.ar,
        ai.actualLocation.en,
        ai.actualLocation.ar,
        ai.finding,
        ai.countedBy.en,
        ai.countedBy.ar,
        ai.timestamp,
        ai.notes ?? null
      );
    }
  }

  const insLog = db.prepare(`
    INSERT INTO audit_logs (id, timestamp, actor_name_en, actor_name_ar, actor_role, action, entity_type, entity_id, summary_en, summary_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const l of seed.auditLogs) {
    insLog.run(
      l.id,
      l.timestamp,
      l.actorName.en,
      l.actorName.ar,
      l.actorRole,
      l.action,
      l.entityType,
      l.entityId,
      l.summary.en,
      l.summary.ar
    );
  }
}

export function getDb(): DatabaseSync {
  if (globalForSqlite.__mandabSqliteDb) {
    return globalForSqlite.__mandabSqliteDb;
  }
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);

  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM departments").get() as { cnt: number };
  if (countRow.cnt === 0) {
    db.exec("BEGIN IMMEDIATE");
    try {
      seedDatabase(db, createSeedState());
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  globalForSqlite.__mandabSqliteDb = db;
  return db;
}

export function runTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

type Row = Record<string, unknown>;

function str(val: unknown): string {
  return typeof val === "string" ? val : String(val ?? "");
}

function optStr(val: unknown): string | undefined {
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

function num(val: unknown): number {
  return typeof val === "number" ? val : Number(val ?? 0);
}

export function readFullState(db: DatabaseSync): MandabState {
  const deptRows = db.prepare("SELECT * FROM departments ORDER BY code ASC").all() as Row[];
  const departments: Department[] = deptRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    building: { en: str(r.building_en), ar: str(r.building_ar) },
    floor: str(r.floor),
    roomCount: num(r.room_count),
    headName: { en: str(r.head_name_en), ar: str(r.head_name_ar) },
  }));

  const whRows = db.prepare("SELECT * FROM warehouses ORDER BY code ASC").all() as Row[];
  const warehouses: Warehouse[] = whRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    building: { en: str(r.building_en), ar: str(r.building_ar) },
    type: str(r.type) as Warehouse["type"],
    managerName: { en: str(r.manager_name_en), ar: str(r.manager_name_ar) },
  }));

  const staffRows = db.prepare("SELECT * FROM staff ORDER BY employee_code ASC").all() as Row[];
  const staff: StaffMember[] = staffRows.map((r) => ({
    id: str(r.id),
    employeeCode: str(r.employee_code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    departmentId: str(r.department_id),
    role: str(r.role) as UserRole,
  }));

  const assetRows = db.prepare("SELECT * FROM assets ORDER BY id ASC").all() as Row[];
  const assets: Asset[] = assetRows.map((r) => ({
    id: str(r.id),
    category: str(r.category) as AssetCategory,
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    description: { en: str(r.description_en), ar: str(r.description_ar) },
    manufacturer: str(r.manufacturer),
    model: str(r.model),
    serialNumber: str(r.serial_number),
    acquisitionDate: str(r.acquisition_date),
    acquisitionCost: num(r.acquisition_cost),
    warrantyUntil: str(r.warranty_until),
    condition: str(r.condition) as AssetCondition,
    status: str(r.status) as AssetStatus,
    departmentId: str(r.department_id),
    building: { en: str(r.building_en), ar: str(r.building_ar) },
    floor: str(r.floor),
    room: str(r.room),
    custodianId: optStr(r.custodian_id) ?? null,
    custodianName:
      typeof r.custodian_name_en === "string"
        ? { en: str(r.custodian_name_en), ar: str(r.custodian_name_ar ?? r.custodian_name_en) }
        : null,
    lastMaintenanceDate: str(r.last_maintenance_date),
    notes: optStr(r.notes),
  }));

  const custodyRows = db
    .prepare("SELECT * FROM custody_records ORDER BY handover_date DESC")
    .all() as Row[];
  const custodyRecords: CustodyRecord[] = custodyRows.map((r) => ({
    id: str(r.id),
    assetId: str(r.asset_id),
    assigneeType: str(r.assignee_type) as "employee" | "department",
    assigneeId: str(r.assignee_id),
    assigneeName: { en: str(r.assignee_name_en), ar: str(r.assignee_name_ar) },
    departmentId: str(r.department_id),
    handedOverBy: { en: str(r.handed_over_by_en), ar: str(r.handed_over_by_ar) },
    handoverDate: str(r.handover_date),
    dueAckDate: str(r.due_ack_date),
    acknowledgedDate: optStr(r.acknowledged_date),
    returnDate: optStr(r.return_date),
    status: str(r.status) as CustodyStatus,
    conditionAtHandover: str(r.condition_at_handover) as AssetCondition,
    conditionAtReturn: optStr(r.condition_at_return) as AssetCondition | undefined,
    notes: optStr(r.notes),
  }));

  const stockRows = db.prepare("SELECT item_id, warehouse_id, quantity FROM warehouse_stock").all() as Row[];
  const stockMap = new Map<string, Record<string, number>>();
  for (const s of stockRows) {
    const id = str(s.item_id);
    const existing = stockMap.get(id) ?? {};
    existing[str(s.warehouse_id)] = num(s.quantity);
    stockMap.set(id, existing);
  }

  const supplyRows = db.prepare("SELECT * FROM supply_items ORDER BY sku ASC").all() as Row[];
  const supplies: SupplyItem[] = supplyRows.map((r) => ({
    id: str(r.id),
    sku: str(r.sku),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    category: str(r.category) as SupplyItem["category"],
    unit: { en: str(r.unit_en), ar: str(r.unit_ar) },
    minStock: num(r.min_stock),
    batchNumber: str(r.batch_number),
    expiryDate: optStr(r.expiry_date),
    unitCost: num(r.unit_cost),
    stockByWarehouse: stockMap.get(str(r.id)) ?? {},
  }));

  const moveRows = db
    .prepare("SELECT * FROM stock_movements ORDER BY timestamp DESC")
    .all() as Row[];
  const movements: StockMovement[] = moveRows.map((r) => ({
    id: str(r.id),
    itemId: str(r.item_id),
    type: str(r.type) as StockMovementType,
    quantity: num(r.quantity),
    delta: r.delta === null || r.delta === undefined ? undefined : num(r.delta),
    fromWarehouseId: optStr(r.from_warehouse_id),
    toWarehouseId: optStr(r.to_warehouse_id),
    departmentId: optStr(r.department_id),
    reference: str(r.reference),
    performedBy: { en: str(r.performed_by_en), ar: str(r.performed_by_ar) },
    performedRole: str(r.performed_role) as UserRole,
    timestamp: str(r.timestamp),
    notes: optStr(r.notes),
  }));

  const auditItemRows = db
    .prepare("SELECT * FROM audit_items ORDER BY timestamp DESC")
    .all() as Row[];
  const itemsBySession = new Map<string, AuditSession["items"]>();
  for (const r of auditItemRows) {
    const sid = str(r.session_id);
    const list = itemsBySession.get(sid) ?? [];
    list.push({
      id: str(r.id),
      code: str(r.code),
      entityType: str(r.entity_type) as "asset" | "supply" | "unknown",
      name: { en: str(r.name_en), ar: str(r.name_ar) },
      expectedLocation: { en: str(r.expected_location_en), ar: str(r.expected_location_ar) },
      actualLocation: { en: str(r.actual_location_en), ar: str(r.actual_location_ar) },
      finding: str(r.finding) as AuditItemFinding,
      countedBy: { en: str(r.counted_by_en), ar: str(r.counted_by_ar) },
      timestamp: str(r.timestamp),
      notes: optStr(r.notes),
    });
    itemsBySession.set(sid, list);
  }

  const sessionRows = db
    .prepare("SELECT * FROM audit_sessions ORDER BY started_at DESC")
    .all() as Row[];
  const auditSessions: AuditSession[] = sessionRows.map((r) => ({
    id: str(r.id),
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    scopeType: str(r.scope_type) as "department" | "warehouse",
    scopeId: str(r.scope_id),
    scopeName: { en: str(r.scope_name_en), ar: str(r.scope_name_ar) },
    status: str(r.status) as AuditSessionStatus,
    startedBy: { en: str(r.started_by_en), ar: str(r.started_by_ar) },
    startedAt: str(r.started_at),
    submittedAt: optStr(r.submitted_at),
    approvedBy:
      typeof r.approved_by_en === "string"
        ? { en: str(r.approved_by_en), ar: str(r.approved_by_ar ?? r.approved_by_en) }
        : undefined,
    approvedAt: optStr(r.approved_at),
    approvalNote: optStr(r.approval_note),
    items: itemsBySession.get(str(r.id)) ?? [],
  }));

  const logRows = db
    .prepare("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 250")
    .all() as Row[];
  const auditLogs: AuditLogEntry[] = logRows.map((r) => ({
    id: str(r.id),
    timestamp: str(r.timestamp),
    actorName: { en: str(r.actor_name_en), ar: str(r.actor_name_ar) },
    actorRole: str(r.actor_role) as UserRole,
    action: str(r.action) as AuditLogEntry["action"],
    entityType: str(r.entity_type) as AuditLogEntry["entityType"],
    entityId: str(r.entity_id),
    summary: { en: str(r.summary_en), ar: str(r.summary_ar) },
  }));

  return {
    departments,
    warehouses,
    staff,
    assets,
    custodyRecords,
    supplies,
    movements,
    auditSessions,
    auditLogs,
  };
}

export function insertAuditLog(
  db: DatabaseSync,
  role: UserRole,
  action: AuditLogEntry["action"],
  entityType: AuditLogEntry["entityType"],
  entityId: string,
  summaryEn: string,
  summaryAr: string
): void {
  const actor = getRoleDefinition(role).sampleUser;
  db.prepare(`
    INSERT INTO audit_logs (id, timestamp, actor_name_en, actor_name_ar, actor_role, action, entity_type, entity_id, summary_en, summary_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId("LOG"),
    new Date().toISOString(),
    actor.en,
    actor.ar,
    role,
    action,
    entityType,
    entityId,
    summaryEn,
    summaryAr
  );
}

export function resetSqliteToSeed(db: DatabaseSync, role: UserRole): void {
  runTransaction(db, () => {
    db.exec("DELETE FROM audit_items;");
    db.exec("DELETE FROM audit_sessions;");
    db.exec("DELETE FROM stock_movements;");
    db.exec("DELETE FROM warehouse_stock;");
    db.exec("DELETE FROM supply_items;");
    db.exec("DELETE FROM custody_records;");
    db.exec("DELETE FROM assets;");
    db.exec("DELETE FROM staff;");
    db.exec("DELETE FROM warehouses;");
    db.exec("DELETE FROM departments;");
    db.exec("DELETE FROM audit_logs;");
    seedDatabase(db, createSeedState());
    insertAuditLog(
      db,
      role,
      "system.reset",
      "system",
      "SEED",
      "Restored default hospital sample dataset in SQLite.",
      "تمت استعادة البيانات التجريبية الافتراضية في قاعدة SQLite."
    );
  });
}
