import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDefaultSystemSettings, createSeedState } from './seed';
import { getRoleDefinition } from './rbac';
import {
  Account,
  AccountingBook,
  Asset,
  AssetBookSetting,
  AssetCategory,
  AssetCategoryEntity,
  AssetClassEntity,
  AssetCondition,
  AssetConditionEntity,
  AssetDocument,
  AssetStatus,
  AnnualCampaign,
  AnnualCampaignStatus,
  AnnualCountEntry,
  AuditItemFinding,
  AuditLogEntry,
  AuditSession,
  AuditSessionStatus,
  Branch,
  Building,
  City,
  CompanySupplier,
  CostCenter,
  Country,
  Currency,
  CustodyReceiptChecklist,
  CustodyRecord,
  CustodyStatus,
  DateFormatOption,
  Department,
  DepreciationPolicy,
  DepreciationRun,
  ExchangeRate,
  FacilityLocation,
  Floor,
  JournalEntry,
  JournalLine,
  KitComponent,
  Language,
  LanguageEntity,
  LocalizedText,
  LocationSupplyAllocation,
  LocationType,
  MaintenanceOrder,
  MaintenancePartUsage,
  MaintenanceStatus,
  MaintenanceType,
  MandabState,
  Organization,
  Person,
  PurchaseOrder,
  PurchaseOrderStatus,
  ReceiptSignoffRole,
  Requisition,
  RequisitionPriority,
  RequisitionStatus,
  StaffMember,
  StockMovement,
  StockMovementType,
  SupplyItem,
  SupplyLot,
  SystemSettings,
  TimezoneEntity,
  UserAccount,
  UserRole,
  Warehouse,
} from '@mandab/domain/legacy';
import { generateId } from './utils';

const globalForSqlite = globalThis as unknown as {
  __mandabSqliteDb?: DatabaseSync;
};

function resolveDbPath(): string {
  const baseDir = process.cwd();
  const configured = process.env.SQLITE_DB_PATH?.trim() || './data/mandab-dev.sqlite';
  const resolved = path.resolve(baseDir, configured);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid SQLITE_DB_PATH: must stay within workspace directory.');
  }
  return resolved;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS buildings (
  id         TEXT PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS floors (
  id          TEXT PRIMARY KEY,
  building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,
  name_en     TEXT NOT NULL,
  name_ar     TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  UNIQUE(building_id, code)
);

CREATE TABLE IF NOT EXISTS departments (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  building_en  TEXT NOT NULL,
  building_ar  TEXT NOT NULL,
  floor        TEXT NOT NULL,
  building_id  TEXT REFERENCES buildings(id),
  floor_id     TEXT REFERENCES floors(id),
  room_count   INTEGER NOT NULL CHECK (room_count >= 1),
  head_name_en TEXT NOT NULL,
  head_name_ar TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS facility_locations (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  building_id   TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  floor_id      TEXT NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('room', 'bay', 'zone', 'storage', 'office')) DEFAULT 'room'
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
  location_id           TEXT REFERENCES facility_locations(id),
  building_en           TEXT NOT NULL,
  building_ar           TEXT NOT NULL,
  floor                 TEXT NOT NULL,
  room                  TEXT NOT NULL,
  custodian_id          TEXT,
  custodian_name_en     TEXT,
  custodian_name_ar     TEXT,
  last_maintenance_date TEXT NOT NULL,
  notes                 TEXT,
  last_seen_at          TEXT,
  last_seen_location_en TEXT,
  last_seen_location_ar TEXT,
  last_seen_by_en       TEXT,
  last_seen_by_ar       TEXT,
  is_kit                INTEGER NOT NULL DEFAULT 0,
  kit_components_json   TEXT,
  parent_kit_id         TEXT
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
  notes                 TEXT,
  recipient_signature   TEXT,
  signoff_role          TEXT,
  signoff_name          TEXT,
  signoff_badge         TEXT,
  signoff_signature     TEXT,
  signed_at             TEXT,
  checklist_json        TEXT
);

CREATE TABLE IF NOT EXISTS location_supplies (
  id          TEXT PRIMARY KEY,
  location_id TEXT NOT NULL REFERENCES facility_locations(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  quantity    INTEGER NOT NULL CHECK (quantity >= 0),
  par_level   INTEGER NOT NULL CHECK (par_level >= 0) DEFAULT 0,
  notes       TEXT,
  updated_at  TEXT NOT NULL,
  UNIQUE(location_id, item_id)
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
  expected_qty         INTEGER,
  counted_qty          INTEGER,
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

CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  username        TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  display_name_en TEXT NOT NULL,
  display_name_ar TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN (
    'system_admin',
    'executive_readonly',
    'asset_manager',
    'warehouse_manager',
    'department_custodian',
    'biomedical_staff',
    'auditor'
  )),
  department_id   TEXT REFERENCES departments(id),
  active          INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS asset_documents (
  id             TEXT PRIMARY KEY,
  asset_id       TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  file_name      TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  content        BLOB NOT NULL,
  uploaded_by_en TEXT NOT NULL,
  uploaded_by_ar TEXT NOT NULL,
  uploaded_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_orders (
  id             TEXT PRIMARY KEY,
  asset_id       TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  type           TEXT NOT NULL CHECK (type IN ('preventive', 'corrective', 'calibration')),
  title_en       TEXT NOT NULL,
  title_ar       TEXT NOT NULL,
  scheduled_date TEXT NOT NULL,
  completed_date TEXT,
  status         TEXT NOT NULL CHECK (status IN ('scheduled', 'in_progress', 'completed', 'overdue')),
  technician_en  TEXT NOT NULL,
  technician_ar  TEXT NOT NULL,
  cost           REAL NOT NULL DEFAULT 0 CHECK (cost >= 0),
  notes          TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS supply_lots (
  id                TEXT PRIMARY KEY,
  item_id           TEXT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  warehouse_id      TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  batch_number      TEXT NOT NULL,
  expiry_date       TEXT,
  quantity          INTEGER NOT NULL CHECK (quantity >= 0),
  received_at       TEXT NOT NULL,
  quarantined       INTEGER NOT NULL DEFAULT 0,
  quarantine_reason TEXT
);

CREATE TABLE IF NOT EXISTS maintenance_parts (
  id                   TEXT PRIMARY KEY,
  order_id             TEXT NOT NULL REFERENCES maintenance_orders(id) ON DELETE CASCADE,
  item_id              TEXT NOT NULL REFERENCES supply_items(id),
  warehouse_id         TEXT NOT NULL REFERENCES warehouses(id),
  quantity             INTEGER NOT NULL CHECK (quantity >= 1),
  unit_cost            REAL NOT NULL CHECK (unit_cost >= 0),
  deducted_movement_id TEXT NOT NULL,
  added_by_en          TEXT NOT NULL,
  added_by_ar          TEXT NOT NULL,
  created_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id               TEXT PRIMARY KEY,
  supplier_name_en TEXT NOT NULL,
  supplier_name_ar TEXT NOT NULL,
  warehouse_id     TEXT NOT NULL REFERENCES warehouses(id),
  item_id          TEXT NOT NULL REFERENCES supply_items(id),
  quantity         INTEGER NOT NULL CHECK (quantity >= 1),
  unit_cost        REAL NOT NULL CHECK (unit_cost >= 0),
  status           TEXT NOT NULL CHECK (status IN ('draft', 'ordered', 'received', 'cancelled')),
  requisition_id   TEXT,
  expected_date    TEXT,
  received_date    TEXT,
  batch_number     TEXT,
  expiry_date      TEXT,
  created_by_en    TEXT NOT NULL,
  created_by_ar    TEXT NOT NULL,
  received_by_en   TEXT,
  received_by_ar   TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS requisitions (
  id                  TEXT PRIMARY KEY,
  department_id       TEXT NOT NULL REFERENCES departments(id),
  location_id         TEXT REFERENCES facility_locations(id),
  item_id             TEXT NOT NULL REFERENCES supply_items(id),
  warehouse_id        TEXT NOT NULL REFERENCES warehouses(id),
  quantity            INTEGER NOT NULL CHECK (quantity >= 1),
  priority            TEXT NOT NULL CHECK (priority IN ('routine', 'urgent', 'critical')) DEFAULT 'routine',
  status              TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'fulfilled')),
  requested_by_en     TEXT NOT NULL,
  requested_by_ar     TEXT NOT NULL,
  requester_role      TEXT,
  requester_title_en  TEXT,
  requester_title_ar  TEXT,
  reviewed_by_en      TEXT,
  reviewed_by_ar      TEXT,
  reason              TEXT,
  review_note         TEXT,
  deducted_movement_id TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_dept ON assets(department_id);
CREATE INDEX IF NOT EXISTS idx_custody_asset ON custody_records(asset_id);
CREATE INDEX IF NOT EXISTS idx_movements_item ON stock_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_audit_items_session ON audit_items(session_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_maint_asset ON maintenance_orders(asset_id);
CREATE INDEX IF NOT EXISTS idx_maint_parts_order ON maintenance_parts(order_id);
CREATE INDEX IF NOT EXISTS idx_lots_item ON supply_lots(item_id);
CREATE INDEX IF NOT EXISTS idx_req_status ON requisitions(status);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_floors_building ON floors(building_id);
CREATE INDEX IF NOT EXISTS idx_locations_dept ON facility_locations(department_id);
CREATE INDEX IF NOT EXISTS idx_locations_floor ON facility_locations(floor_id);
CREATE INDEX IF NOT EXISTS idx_loc_supplies_loc ON location_supplies(location_id);

CREATE TABLE IF NOT EXISTS organizations (
  id                       TEXT PRIMARY KEY,
  code                     TEXT NOT NULL UNIQUE,
  legal_name_en            TEXT NOT NULL,
  legal_name_ar            TEXT NOT NULL,
  registration_ref         TEXT NOT NULL,
  tax_number               TEXT NOT NULL,
  functional_currency_code  TEXT NOT NULL DEFAULT 'YER',
  fiscal_year_start        TEXT NOT NULL DEFAULT '01-01',
  country_code             TEXT NOT NULL DEFAULT 'YE',
  city_en                  TEXT NOT NULL,
  city_ar                  TEXT NOT NULL,
  timezone                 TEXT NOT NULL DEFAULT 'Asia/Aden',
  status                   TEXT NOT NULL DEFAULT 'active',
  created_at               TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS branches (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_code     TEXT NOT NULL UNIQUE,
  name_en         TEXT NOT NULL,
  name_ar         TEXT NOT NULL,
  country_code    TEXT NOT NULL DEFAULT 'YE',
  city_id         TEXT,
  address_en      TEXT NOT NULL,
  address_ar      TEXT NOT NULL,
  is_headquarters INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS countries (
  code          TEXT PRIMARY KEY,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  phone_code    TEXT NOT NULL,
  currency_code TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id           TEXT PRIMARY KEY,
  country_code TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS currencies (
  code          TEXT PRIMARY KEY,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  symbol_en     TEXT NOT NULL,
  symbol_ar     TEXT NOT NULL,
  minor_unit    INTEGER NOT NULL DEFAULT 2,
  is_functional INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id              TEXT PRIMARY KEY,
  from_currency   TEXT NOT NULL,
  to_currency     TEXT NOT NULL,
  rate            REAL NOT NULL,
  rate_date       TEXT NOT NULL,
  source          TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'approved'
);

CREATE TABLE IF NOT EXISTS languages (
  code       TEXT PRIMARY KEY,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  direction  TEXT NOT NULL CHECK(direction IN ('rtl', 'ltr')),
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS timezones (
  code       TEXT PRIMARY KEY,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  offset_str TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_categories_efam (
  id                  TEXT PRIMARY KEY,
  code                TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  parent_id           TEXT,
  useful_life_years   REAL NOT NULL DEFAULT 5,
  depreciation_method TEXT NOT NULL DEFAULT 'straight_line'
);

CREATE TABLE IF NOT EXISTS asset_classes_efam (
  id                  TEXT PRIMARY KEY,
  category_id         TEXT NOT NULL,
  code                TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  default_useful_life REAL NOT NULL DEFAULT 5
);

CREATE TABLE IF NOT EXISTS asset_conditions_efam (
  code           TEXT PRIMARY KEY,
  name_en        TEXT NOT NULL,
  name_ar        TEXT NOT NULL,
  is_operational INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS cost_centers (
  id           TEXT PRIMARY KEY,
  branch_id    TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  manager_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS people (
  id            TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT NOT NULL,
  branch_id     TEXT NOT NULL,
  department_id TEXT NOT NULL,
  title_en      TEXT NOT NULL,
  title_ar      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS companies (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  name_en        TEXT NOT NULL,
  name_ar        TEXT NOT NULL,
  tax_reference  TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  phone          TEXT NOT NULL,
  email          TEXT NOT NULL,
  city_en        TEXT NOT NULL,
  city_ar        TEXT NOT NULL,
  country_code   TEXT NOT NULL DEFAULT 'YE',
  status         TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS accounting_books (
  id                  TEXT PRIMARY KEY,
  code                TEXT NOT NULL CHECK (code IN ('FINANCIAL', 'TAX')),
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  framework           TEXT NOT NULL,
  functional_currency TEXT NOT NULL DEFAULT 'YER',
  active              INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS depreciation_policies (
  id                TEXT PRIMARY KEY,
  book_id           TEXT NOT NULL,
  code              TEXT NOT NULL UNIQUE,
  name_en           TEXT NOT NULL,
  name_ar           TEXT NOT NULL,
  method            TEXT NOT NULL DEFAULT 'straight_line',
  useful_life_years REAL NOT NULL,
  rate_percent      REAL NOT NULL,
  effective_from    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_book_settings (
  id                       TEXT PRIMARY KEY,
  asset_id                 TEXT NOT NULL,
  book_id                  TEXT NOT NULL,
  depreciable_basis        REAL NOT NULL,
  residual_value           REAL NOT NULL DEFAULT 0,
  useful_life_years        REAL NOT NULL,
  accumulated_depreciation REAL NOT NULL DEFAULT 0,
  current_book_value       REAL NOT NULL,
  start_date               TEXT NOT NULL,
  UNIQUE(asset_id, book_id)
);

CREATE TABLE IF NOT EXISTS depreciation_runs (
  id                 TEXT PRIMARY KEY,
  book_id            TEXT NOT NULL,
  period_code        TEXT NOT NULL,
  total_depreciation REAL NOT NULL,
  assets_count       INTEGER NOT NULL,
  status             TEXT NOT NULL DEFAULT 'draft',
  run_date           TEXT NOT NULL,
  journal_entry_id   TEXT
);

CREATE TABLE IF NOT EXISTS depreciation_run_lines (
  id                       TEXT PRIMARY KEY,
  run_id                   TEXT NOT NULL REFERENCES depreciation_runs(id) ON DELETE CASCADE,
  asset_id                 TEXT NOT NULL,
  opening_book_value       REAL NOT NULL,
  depreciation_amount      REAL NOT NULL,
  accumulated_depreciation REAL NOT NULL,
  closing_book_value       REAL NOT NULL,
  method_applied           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id        TEXT PRIMARY KEY,
  code      TEXT NOT NULL UNIQUE,
  name_en   TEXT NOT NULL,
  name_ar   TEXT NOT NULL,
  type      TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL,
  entry_number    TEXT NOT NULL UNIQUE,
  accounting_date TEXT NOT NULL,
  description_en  TEXT NOT NULL,
  description_ar  TEXT NOT NULL,
  total_debit     REAL NOT NULL,
  total_credit    REAL NOT NULL,
  status          TEXT NOT NULL DEFAULT 'posted',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS journal_lines (
  id                TEXT PRIMARY KEY,
  entry_id          TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id        TEXT NOT NULL,
  debit             REAL NOT NULL DEFAULT 0,
  credit            REAL NOT NULL DEFAULT 0,
  currency_code     TEXT NOT NULL DEFAULT 'YER',
  functional_amount REAL NOT NULL,
  branch_id         TEXT,
  asset_id          TEXT
);

CREATE TABLE IF NOT EXISTS annual_campaigns (
  id               TEXT PRIMARY KEY,
  fiscal_year      INTEGER NOT NULL,
  sequence_number  INTEGER NOT NULL,
  title_en         TEXT NOT NULL,
  title_ar         TEXT NOT NULL,
  include_assets   INTEGER NOT NULL DEFAULT 1,
  include_supplies INTEGER NOT NULL DEFAULT 1,
  status           TEXT NOT NULL CHECK (status IN ('in_progress', 'pending_approval', 'completed', 'archived')) DEFAULT 'in_progress',
  started_by_en    TEXT NOT NULL,
  started_by_ar    TEXT NOT NULL,
  started_at       TEXT NOT NULL,
  completed_at     TEXT,
  notes            TEXT
);

CREATE TABLE IF NOT EXISTS annual_count_entries (
  id                   TEXT PRIMARY KEY,
  campaign_id          TEXT NOT NULL REFERENCES annual_campaigns(id) ON DELETE CASCADE,
  code                 TEXT NOT NULL,
  entity_type          TEXT NOT NULL CHECK (entity_type IN ('asset', 'supply', 'unknown')),
  name_en              TEXT NOT NULL,
  name_ar              TEXT NOT NULL,
  building_id          TEXT,
  floor_id             TEXT,
  department_id        TEXT,
  location_id          TEXT,
  expected_location_en TEXT NOT NULL,
  expected_location_ar TEXT NOT NULL,
  actual_location_en   TEXT NOT NULL,
  actual_location_ar   TEXT NOT NULL,
  finding              TEXT NOT NULL CHECK (finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered')),
  expected_qty         INTEGER,
  counted_qty          INTEGER,
  counted_by_en        TEXT NOT NULL,
  counted_by_ar        TEXT NOT NULL,
  timestamp            TEXT NOT NULL,
  notes                TEXT,
  UNIQUE(campaign_id, code)
);

CREATE TABLE IF NOT EXISTS system_settings (
  id                              TEXT PRIMARY KEY,
  default_language                TEXT NOT NULL CHECK (default_language IN ('en', 'ar')) DEFAULT 'ar',
  default_currency                TEXT NOT NULL DEFAULT 'YER',
  fiscal_year_start_month         INTEGER NOT NULL DEFAULT 1,
  date_format                     TEXT NOT NULL CHECK (date_format IN ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY')) DEFAULT 'YYYY-MM-DD',
  asset_tag_prefix                TEXT NOT NULL DEFAULT 'MND-AST',
  supply_sku_prefix               TEXT NOT NULL DEFAULT 'MND-SKU',
  auto_generate_tags              INTEGER NOT NULL DEFAULT 1,
  warranty_alert_days             INTEGER NOT NULL DEFAULT 60,
  expiry_alert_days               INTEGER NOT NULL DEFAULT 45,
  low_stock_threshold_percent     INTEGER NOT NULL DEFAULT 100,
  enforce_fefo_issue              INTEGER NOT NULL DEFAULT 1,
  require_po_approval_above       REAL NOT NULL DEFAULT 50000,
  require_custody_checklist       INTEGER NOT NULL DEFAULT 1,
  custody_ack_sla_days            INTEGER NOT NULL DEFAULT 3,
  allow_unregistered_audit_tags   INTEGER NOT NULL DEFAULT 1,
  continuous_barcode_scan_default INTEGER NOT NULL DEFAULT 1,
  annual_fiscal_year              INTEGER NOT NULL DEFAULT 2026,
  session_timeout_minutes         INTEGER NOT NULL DEFAULT 480,
  audit_log_retention_days        INTEGER NOT NULL DEFAULT 365,
  updated_at                      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_branches_org ON branches(organization_id);
CREATE INDEX IF NOT EXISTS idx_cost_centers_branch ON cost_centers(branch_id);
CREATE INDEX IF NOT EXISTS idx_people_branch ON people(branch_id);
CREATE INDEX IF NOT EXISTS idx_asset_settings_asset ON asset_book_settings(asset_id);
CREATE INDEX IF NOT EXISTS idx_dep_lines_run ON depreciation_run_lines(run_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(entry_id);
CREATE INDEX IF NOT EXISTS idx_annual_entries_campaign ON annual_count_entries(campaign_id);
`;

function seedHierarchyTables(db: DatabaseSync, seed: MandabState): void {
  const insBld = db.prepare(`
    INSERT OR IGNORE INTO buildings (id, code, name_en, name_ar) VALUES (?, ?, ?, ?)
  `);
  for (const b of seed.buildings) {
    insBld.run(b.id, b.code, b.name.en, b.name.ar);
  }

  const insFlr = db.prepare(`
    INSERT OR IGNORE INTO floors (id, building_id, code, name_en, name_ar, sort_order) VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const f of seed.floors) {
    insFlr.run(f.id, f.buildingId, f.code, f.name.en, f.name.ar, f.sortOrder);
  }

  const insLoc = db.prepare(`
    INSERT OR IGNORE INTO facility_locations (id, code, building_id, floor_id, department_id, name_en, name_ar, type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const l of seed.locations) {
    insLoc.run(l.id, l.code, l.buildingId, l.floorId, l.departmentId, l.name.en, l.name.ar, l.type);
  }
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function seedDatabase(db: DatabaseSync, seed: MandabState): void {
  const insBld = db.prepare(`
    INSERT INTO buildings (id, code, name_en, name_ar) VALUES (?, ?, ?, ?)
  `);
  for (const b of seed.buildings) {
    insBld.run(b.id, b.code, b.name.en, b.name.ar);
  }

  const insFlr = db.prepare(`
    INSERT INTO floors (id, building_id, code, name_en, name_ar, sort_order) VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const f of seed.floors) {
    insFlr.run(f.id, f.buildingId, f.code, f.name.en, f.name.ar, f.sortOrder);
  }

  const insDept = db.prepare(`
    INSERT INTO departments (id, code, name_en, name_ar, building_en, building_ar, floor, building_id, floor_id, room_count, head_name_en, head_name_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const d of seed.departments) {
    insDept.run(
      d.id,
      d.code,
      d.name.en,
      d.name.ar,
      d.building.en,
      d.building.ar,
      d.floor,
      d.buildingId ?? null,
      d.floorId ?? null,
      d.roomCount,
      d.headName.en,
      d.headName.ar,
    );
  }

  const insLoc = db.prepare(`
    INSERT INTO facility_locations (id, code, building_id, floor_id, department_id, name_en, name_ar, type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const l of seed.locations) {
    insLoc.run(l.id, l.code, l.buildingId, l.floorId, l.departmentId, l.name.en, l.name.ar, l.type);
  }

  const insWh = db.prepare(`
    INSERT INTO warehouses (id, code, name_en, name_ar, building_en, building_ar, type, manager_name_en, manager_name_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const w of seed.warehouses) {
    insWh.run(
      w.id,
      w.code,
      w.name.en,
      w.name.ar,
      w.building.en,
      w.building.ar,
      w.type,
      w.managerName.en,
      w.managerName.ar,
    );
  }

  const insStaff = db.prepare(`
    INSERT INTO staff (id, employee_code, name_en, name_ar, title_en, title_ar, department_id, role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of seed.staff) {
    insStaff.run(
      s.id,
      s.employeeCode,
      s.name.en,
      s.name.ar,
      s.title.en,
      s.title.ar,
      s.departmentId,
      s.role,
    );
  }

  const insAsset = db.prepare(`
    INSERT INTO assets (
      id, category, name_en, name_ar, description_en, description_ar,
      manufacturer, model, serial_number, acquisition_date, acquisition_cost,
      warranty_until, condition, status, department_id, location_id, building_en, building_ar,
      floor, room, custodian_id, custodian_name_en, custodian_name_ar, last_maintenance_date, notes,
      last_seen_at, last_seen_location_en, last_seen_location_ar, last_seen_by_en, last_seen_by_ar,
      is_kit, kit_components_json, parent_kit_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      a.locationId ?? null,
      a.building.en,
      a.building.ar,
      a.floor,
      a.room,
      a.custodianId,
      a.custodianName?.en ?? null,
      a.custodianName?.ar ?? null,
      a.lastMaintenanceDate,
      a.notes ?? null,
      a.lastSeenAt ?? null,
      a.lastSeenLocation?.en ?? null,
      a.lastSeenLocation?.ar ?? null,
      a.lastSeenBy?.en ?? null,
      a.lastSeenBy?.ar ?? null,
      a.isKit ? 1 : 0,
      a.kitComponents ? JSON.stringify(a.kitComponents) : null,
      a.parentKitId ?? null,
    );
  }
  const linkAssetLoc = db.prepare(
    'UPDATE assets SET location_id = COALESCE(location_id, ?) WHERE UPPER(room) = UPPER(?)',
  );
  for (const loc of seed.locations) {
    linkAssetLoc.run(loc.id, loc.code);
  }

  const insCustody = db.prepare(`
    INSERT INTO custody_records (
      id, asset_id, assignee_type, assignee_id, assignee_name_en, assignee_name_ar,
      department_id, handed_over_by_en, handed_over_by_ar, handover_date, due_ack_date,
      acknowledged_date, return_date, status, condition_at_handover, condition_at_return, notes,
      recipient_signature, signoff_role, signoff_name, signoff_badge, signoff_signature, signed_at, checklist_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      c.notes ?? null,
      c.recipientSignature ?? null,
      c.signoffRole ?? null,
      c.signoffName ?? null,
      c.signoffBadge ?? null,
      c.signoffSignature ?? null,
      c.signedAt ?? null,
      c.inspectionChecklist ? JSON.stringify(c.inspectionChecklist) : null,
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
      item.unitCost,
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
      m.notes ?? null,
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
      actual_location_en, actual_location_ar, finding, expected_qty, counted_qty,
      counted_by_en, counted_by_ar, timestamp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      s.approvalNote ?? null,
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
        ai.expectedQty ?? null,
        ai.countedQty ?? null,
        ai.countedBy.en,
        ai.countedBy.ar,
        ai.timestamp,
        ai.notes ?? null,
      );
    }
  }

  const insAnnual = db.prepare(`
    INSERT INTO annual_campaigns (
      id, fiscal_year, sequence_number, title_en, title_ar, include_assets, include_supplies,
      status, started_by_en, started_by_ar, started_at, completed_at, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insAnnualEntry = db.prepare(`
    INSERT INTO annual_count_entries (
      id, campaign_id, code, entity_type, name_en, name_ar,
      building_id, floor_id, department_id, location_id,
      expected_location_en, expected_location_ar, actual_location_en, actual_location_ar,
      finding, expected_qty, counted_qty, counted_by_en, counted_by_ar, timestamp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const camp of seed.annualCampaigns) {
    insAnnual.run(
      camp.id,
      camp.fiscalYear,
      camp.sequenceNumber,
      camp.title.en,
      camp.title.ar,
      camp.includeAssets ? 1 : 0,
      camp.includeSupplies ? 1 : 0,
      camp.status,
      camp.startedBy.en,
      camp.startedBy.ar,
      camp.startedAt,
      camp.completedAt ?? null,
      camp.notes ?? null,
    );
    for (const e of camp.entries) {
      insAnnualEntry.run(
        e.id,
        camp.id,
        e.code,
        e.entityType,
        e.name.en,
        e.name.ar,
        e.buildingId ?? null,
        e.floorId ?? null,
        e.departmentId ?? null,
        e.locationId ?? null,
        e.expectedLocation.en,
        e.expectedLocation.ar,
        e.actualLocation.en,
        e.actualLocation.ar,
        e.finding,
        e.expectedQty ?? null,
        e.countedQty ?? null,
        e.countedBy.en,
        e.countedBy.ar,
        e.timestamp,
        e.notes ?? null,
      );
    }
  }

  const insMaint = db.prepare(`
    INSERT INTO maintenance_orders (
      id, asset_id, type, title_en, title_ar, scheduled_date, completed_date, status,
      technician_en, technician_ar, cost, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const mo of seed.maintenanceOrders) {
    insMaint.run(
      mo.id,
      mo.assetId,
      mo.type,
      mo.title.en,
      mo.title.ar,
      mo.scheduledDate,
      mo.completedDate ?? null,
      mo.status,
      mo.technician.en,
      mo.technician.ar,
      mo.cost,
      mo.notes ?? null,
      mo.createdAt,
    );
  }

  const insMaintPart = db.prepare(`
    INSERT INTO maintenance_parts (
      id, order_id, item_id, warehouse_id, quantity, unit_cost, deducted_movement_id,
      added_by_en, added_by_ar, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const mp of seed.maintenanceParts) {
    insMaintPart.run(
      mp.id,
      mp.orderId,
      mp.itemId,
      mp.warehouseId,
      mp.quantity,
      mp.unitCost,
      mp.deductedMovementId,
      mp.addedBy.en,
      mp.addedBy.ar,
      mp.createdAt,
    );
  }

  const insLot = db.prepare(`
    INSERT INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at, quarantined, quarantine_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const lot of seed.supplyLots) {
    insLot.run(
      lot.id,
      lot.itemId,
      lot.warehouseId,
      lot.batchNumber,
      lot.expiryDate ?? null,
      lot.quantity,
      lot.receivedAt,
      lot.quarantined ? 1 : 0,
      lot.quarantineReason ?? null,
    );
  }

  const insPo = db.prepare(`
    INSERT INTO purchase_orders (
      id, supplier_name_en, supplier_name_ar, warehouse_id, item_id, quantity, unit_cost,
      status, requisition_id, expected_date, received_date, batch_number, expiry_date,
      created_by_en, created_by_ar, received_by_en, received_by_ar, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const po of seed.purchaseOrders) {
    insPo.run(
      po.id,
      po.supplierName.en,
      po.supplierName.ar,
      po.warehouseId,
      po.itemId,
      po.quantity,
      po.unitCost,
      po.status,
      po.requisitionId ?? null,
      po.expectedDate ?? null,
      po.receivedDate ?? null,
      po.batchNumber ?? null,
      po.expiryDate ?? null,
      po.createdBy.en,
      po.createdBy.ar,
      po.receivedBy?.en ?? null,
      po.receivedBy?.ar ?? null,
      po.notes ?? null,
      po.createdAt,
      po.updatedAt,
    );
  }

  const insReq = db.prepare(`
    INSERT INTO requisitions (
      id, department_id, location_id, item_id, warehouse_id, quantity, priority, status,
      requested_by_en, requested_by_ar, requester_role, requester_title_en, requester_title_ar,
      reviewed_by_en, reviewed_by_ar, reason, review_note, deducted_movement_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const req of seed.requisitions) {
    insReq.run(
      req.id,
      req.departmentId,
      req.locationId ?? null,
      req.itemId,
      req.warehouseId,
      req.quantity,
      req.priority,
      req.status,
      req.requestedBy.en,
      req.requestedBy.ar,
      req.requesterRole ?? null,
      req.requesterTitle?.en ?? null,
      req.requesterTitle?.ar ?? null,
      req.reviewedBy?.en ?? null,
      req.reviewedBy?.ar ?? null,
      req.reason ?? null,
      req.reviewNote ?? null,
      req.deductedMovementId ?? null,
      req.createdAt,
      req.updatedAt,
    );
  }

  const insLocSupply = db.prepare(`
    INSERT INTO location_supplies (id, location_id, item_id, quantity, par_level, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const ls of seed.locationSupplies) {
    insLocSupply.run(
      ls.id,
      ls.locationId,
      ls.itemId,
      ls.quantity,
      ls.parLevel,
      ls.notes ?? null,
      ls.updatedAt,
    );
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
      l.summary.ar,
    );
  }

  const cfg = seed.systemSettings ?? createDefaultSystemSettings();
  db.prepare(
    `
    INSERT OR IGNORE INTO system_settings (
      id, default_language, default_currency, fiscal_year_start_month, date_format,
      asset_tag_prefix, supply_sku_prefix, auto_generate_tags,
      warranty_alert_days, expiry_alert_days, low_stock_threshold_percent,
      enforce_fefo_issue, require_po_approval_above,
      require_custody_checklist, custody_ack_sla_days,
      allow_unregistered_audit_tags, continuous_barcode_scan_default, annual_fiscal_year,
      session_timeout_minutes, audit_log_retention_days, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    cfg.id,
    cfg.defaultLanguage,
    cfg.defaultCurrency,
    cfg.fiscalYearStartMonth,
    cfg.dateFormat,
    cfg.assetTagPrefix,
    cfg.supplySkuPrefix,
    cfg.autoGenerateTags ? 1 : 0,
    cfg.warrantyAlertDays,
    cfg.expiryAlertDays,
    cfg.lowStockThresholdPercent,
    cfg.enforceFefoIssue ? 1 : 0,
    cfg.requirePoApprovalAbove,
    cfg.requireCustodyChecklist ? 1 : 0,
    cfg.custodyAckSlaDays,
    cfg.allowUnregisteredAuditTags ? 1 : 0,
    cfg.continuousBarcodeScanDefault ? 1 : 0,
    cfg.annualFiscalYear,
    cfg.sessionTimeoutMinutes,
    cfg.auditLogRetentionDays,
    cfg.updatedAt,
  );

  seedEfamTables(db, seed);
}

export function seedEfamTables(db: DatabaseSync, seed: MandabState): void {
  if (seed.organization) {
    const o = seed.organization;
    db.prepare(
      `
      INSERT OR IGNORE INTO organizations (
        id, code, legal_name_en, legal_name_ar, registration_ref, tax_number,
        functional_currency_code, fiscal_year_start, country_code, city_en, city_ar,
        timezone, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      o.id,
      o.code,
      o.legalName.en,
      o.legalName.ar,
      o.registrationRef,
      o.taxNumber,
      o.functionalCurrencyCode,
      o.fiscalYearStart,
      o.countryCode,
      o.city.en,
      o.city.ar,
      o.timezone,
      o.status,
      o.createdAt,
    );
  }

  const insBranch = db.prepare(`
    INSERT OR IGNORE INTO branches (
      id, organization_id, branch_code, name_en, name_ar, country_code,
      city_id, address_en, address_ar, is_headquarters, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const b of seed.branches || []) {
    insBranch.run(
      b.id,
      b.organizationId,
      b.branchCode,
      b.name.en,
      b.name.ar,
      b.countryCode,
      b.cityId ?? null,
      b.address.en,
      b.address.ar,
      b.isHeadquarters ? 1 : 0,
      b.status,
      b.createdAt,
    );
  }

  const insCountry = db.prepare(`
    INSERT OR IGNORE INTO countries (code, name_en, name_ar, phone_code, currency_code)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const c of seed.countries || []) {
    insCountry.run(c.code, c.name.en, c.name.ar, c.phoneCode, c.currencyCode);
  }

  const insCity = db.prepare(`
    INSERT OR IGNORE INTO cities (id, country_code, code, name_en, name_ar)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const ct of seed.cities || []) {
    insCity.run(ct.id, ct.countryCode, ct.code, ct.name.en, ct.name.ar);
  }

  const insCurrency = db.prepare(`
    INSERT OR IGNORE INTO currencies (code, name_en, name_ar, symbol_en, symbol_ar, minor_unit, is_functional, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cur of seed.currencies || []) {
    insCurrency.run(
      cur.code,
      cur.name.en,
      cur.name.ar,
      cur.symbol.en,
      cur.symbol.ar,
      cur.minorUnit,
      cur.isFunctional ? 1 : 0,
      cur.active ? 1 : 0,
    );
  }

  const insXr = db.prepare(`
    INSERT OR IGNORE INTO exchange_rates (id, from_currency, to_currency, rate, rate_date, source, approval_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const xr of seed.exchangeRates || []) {
    insXr.run(
      xr.id,
      xr.fromCurrency,
      xr.toCurrency,
      xr.rate,
      xr.rateDate,
      xr.source,
      xr.approvalStatus,
    );
  }

  const insLang = db.prepare(`
    INSERT OR IGNORE INTO languages (code, name_en, name_ar, direction, is_default)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const lg of seed.languages || []) {
    insLang.run(lg.code, lg.name.en, lg.name.ar, lg.direction, lg.isDefault ? 1 : 0);
  }

  const insTz = db.prepare(`
    INSERT OR IGNORE INTO timezones (code, name_en, name_ar, offset_str)
    VALUES (?, ?, ?, ?)
  `);
  for (const tz of seed.timezones || []) {
    insTz.run(tz.code, tz.name.en, tz.name.ar, tz.offsetStr);
  }

  const insCat = db.prepare(`
    INSERT OR IGNORE INTO asset_categories_efam (id, code, name_en, name_ar, parent_id, useful_life_years, depreciation_method)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cat of seed.assetCategories || []) {
    insCat.run(
      cat.id,
      cat.code,
      cat.name.en,
      cat.name.ar,
      cat.parentId ?? null,
      cat.usefulLifeYears,
      cat.depreciationMethod,
    );
  }

  const insCls = db.prepare(`
    INSERT OR IGNORE INTO asset_classes_efam (id, category_id, code, name_en, name_ar, default_useful_life)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const cls of seed.assetClasses || []) {
    insCls.run(cls.id, cls.categoryId, cls.code, cls.name.en, cls.name.ar, cls.defaultUsefulLife);
  }

  const insCnd = db.prepare(`
    INSERT OR IGNORE INTO asset_conditions_efam (code, name_en, name_ar, is_operational)
    VALUES (?, ?, ?, ?)
  `);
  for (const cnd of seed.conditions || []) {
    insCnd.run(cnd.code, cnd.name.en, cnd.name.ar, cnd.isOperational ? 1 : 0);
  }

  const insCc = db.prepare(`
    INSERT OR IGNORE INTO cost_centers (id, branch_id, code, name_en, name_ar, manager_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const cc of seed.costCenters || []) {
    insCc.run(cc.id, cc.branchId, cc.code, cc.name.en, cc.name.ar, cc.managerName);
  }

  const insPer = db.prepare(`
    INSERT OR IGNORE INTO people (id, employee_code, name_en, name_ar, email, phone, branch_id, department_id, title_en, title_ar, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of seed.people || []) {
    insPer.run(
      p.id,
      p.employeeCode,
      p.name.en,
      p.name.ar,
      p.email,
      p.phone,
      p.branchId,
      p.departmentId,
      p.title.en,
      p.title.ar,
      p.status,
    );
  }

  const insCmp = db.prepare(`
    INSERT OR IGNORE INTO companies (id, code, name_en, name_ar, tax_reference, contact_person, phone, email, city_en, city_ar, country_code, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cmp of seed.companies || []) {
    insCmp.run(
      cmp.id,
      cmp.code,
      cmp.name.en,
      cmp.name.ar,
      cmp.taxReference,
      cmp.contactPerson,
      cmp.phone,
      cmp.email,
      cmp.city.en,
      cmp.city.ar,
      cmp.countryCode,
      cmp.status,
    );
  }

  const insBk = db.prepare(`
    INSERT OR IGNORE INTO accounting_books (id, code, name_en, name_ar, framework, functional_currency, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const bk of seed.accountingBooks || []) {
    insBk.run(
      bk.id,
      bk.code,
      bk.name.en,
      bk.name.ar,
      bk.framework,
      bk.functionalCurrency,
      bk.active ? 1 : 0,
    );
  }

  const insPol = db.prepare(`
    INSERT OR IGNORE INTO depreciation_policies (id, book_id, code, name_en, name_ar, method, useful_life_years, rate_percent, effective_from)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const pol of seed.depreciationPolicies || []) {
    insPol.run(
      pol.id,
      pol.bookId,
      pol.code,
      pol.name.en,
      pol.name.ar,
      pol.method,
      pol.usefulLifeYears,
      pol.ratePercent,
      pol.effectiveFrom,
    );
  }

  const insAbs = db.prepare(`
    INSERT OR IGNORE INTO asset_book_settings (id, asset_id, book_id, depreciable_basis, residual_value, useful_life_years, accumulated_depreciation, current_book_value, start_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const abs of seed.assetBookSettings || []) {
    insAbs.run(
      abs.id,
      abs.assetId,
      abs.bookId,
      abs.depreciableBasis,
      abs.residualValue,
      abs.usefulLifeYears,
      abs.accumulatedDepreciation,
      abs.currentBookValue,
      abs.startDate,
    );
  }

  const insRun = db.prepare(`
    INSERT OR IGNORE INTO depreciation_runs (id, book_id, period_code, total_depreciation, assets_count, status, run_date, journal_entry_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const rn of seed.depreciationRuns || []) {
    insRun.run(
      rn.id,
      rn.bookId,
      rn.periodCode,
      rn.totalDepreciation,
      rn.assetsCount,
      rn.status,
      rn.runDate,
      rn.journalEntryId ?? null,
    );
  }

  const insAcc = db.prepare(`
    INSERT OR IGNORE INTO chart_of_accounts (id, code, name_en, name_ar, type, is_active)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const acc of seed.chartOfAccounts || []) {
    insAcc.run(acc.id, acc.code, acc.name.en, acc.name.ar, acc.type, acc.isActive ? 1 : 0);
  }

  const insJe = db.prepare(`
    INSERT OR IGNORE INTO journal_entries (id, book_id, entry_number, accounting_date, description_en, description_ar, total_debit, total_credit, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insJl = db.prepare(`
    INSERT OR IGNORE INTO journal_lines (id, entry_id, account_id, debit, credit, currency_code, functional_amount, branch_id, asset_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const je of seed.journalEntries || []) {
    insJe.run(
      je.id,
      je.bookId,
      je.entryNumber,
      je.accountingDate,
      je.description.en,
      je.description.ar,
      je.totalDebit,
      je.totalCredit,
      je.status,
      je.createdAt,
    );
    for (const jl of je.lines || []) {
      insJl.run(
        jl.id,
        jl.entryId,
        jl.accountId,
        jl.debit,
        jl.credit,
        jl.currencyCode,
        jl.functionalAmount,
        jl.branchId ?? null,
        jl.assetId ?? null,
      );
    }
  }
}

export function getDb(): DatabaseSync {
  if (globalForSqlite.__mandabSqliteDb) {
    return globalForSqlite.__mandabSqliteDb;
  }
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  ensureColumn(db, 'departments', 'building_id', 'TEXT REFERENCES buildings(id)');
  ensureColumn(db, 'departments', 'floor_id', 'TEXT REFERENCES floors(id)');
  ensureColumn(db, 'assets', 'location_id', 'TEXT REFERENCES facility_locations(id)');
  ensureColumn(db, 'assets', 'last_seen_at', 'TEXT');
  ensureColumn(db, 'assets', 'last_seen_location_en', 'TEXT');
  ensureColumn(db, 'assets', 'last_seen_location_ar', 'TEXT');
  ensureColumn(db, 'assets', 'last_seen_by_en', 'TEXT');
  ensureColumn(db, 'assets', 'last_seen_by_ar', 'TEXT');
  ensureColumn(db, 'assets', 'is_kit', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'assets', 'kit_components_json', 'TEXT');
  ensureColumn(db, 'assets', 'parent_kit_id', 'TEXT');
  ensureColumn(db, 'custody_records', 'recipient_signature', 'TEXT');
  ensureColumn(db, 'custody_records', 'signoff_role', 'TEXT');
  ensureColumn(db, 'custody_records', 'signoff_name', 'TEXT');
  ensureColumn(db, 'custody_records', 'signoff_badge', 'TEXT');
  ensureColumn(db, 'custody_records', 'signoff_signature', 'TEXT');
  ensureColumn(db, 'custody_records', 'signed_at', 'TEXT');
  ensureColumn(db, 'custody_records', 'checklist_json', 'TEXT');
  ensureColumn(db, 'requisitions', 'location_id', 'TEXT REFERENCES facility_locations(id)');
  ensureColumn(db, 'requisitions', 'priority', "TEXT NOT NULL DEFAULT 'routine'");
  ensureColumn(db, 'requisitions', 'requester_role', 'TEXT');
  ensureColumn(db, 'requisitions', 'requester_title_en', 'TEXT');
  ensureColumn(db, 'requisitions', 'requester_title_ar', 'TEXT');
  ensureColumn(db, 'requisitions', 'deducted_movement_id', 'TEXT');
  ensureColumn(db, 'audit_items', 'expected_qty', 'INTEGER');
  ensureColumn(db, 'audit_items', 'counted_qty', 'INTEGER');
  ensureColumn(db, 'supply_lots', 'quarantined', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'supply_lots', 'quarantine_reason', 'TEXT');

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM departments').get() as { cnt: number };
  if (countRow.cnt === 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      seedDatabase(db, createSeedState());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } else {
    // Seed new tables smoothly when upgrading an existing SQLite dev DB
    const bldCount = db.prepare('SELECT COUNT(*) as cnt FROM buildings').get() as { cnt: number };
    const flrCount = db.prepare('SELECT COUNT(*) as cnt FROM floors').get() as { cnt: number };
    const locCount = db.prepare('SELECT COUNT(*) as cnt FROM facility_locations').get() as {
      cnt: number;
    };
    const locSupCount = db.prepare('SELECT COUNT(*) as cnt FROM location_supplies').get() as {
      cnt: number;
    };
    const moCount = db.prepare('SELECT COUNT(*) as cnt FROM maintenance_orders').get() as {
      cnt: number;
    };
    const mpCount = db.prepare('SELECT COUNT(*) as cnt FROM maintenance_parts').get() as {
      cnt: number;
    };
    const lotCount = db.prepare('SELECT COUNT(*) as cnt FROM supply_lots').get() as { cnt: number };
    const poCount = db.prepare('SELECT COUNT(*) as cnt FROM purchase_orders').get() as {
      cnt: number;
    };
    const reqCount = db.prepare('SELECT COUNT(*) as cnt FROM requisitions').get() as {
      cnt: number;
    };
    const annualCount = db.prepare('SELECT COUNT(*) as cnt FROM annual_campaigns').get() as {
      cnt: number;
    };
    const settingsCount = db.prepare('SELECT COUNT(*) as cnt FROM system_settings').get() as {
      cnt: number;
    };
    if (
      bldCount.cnt === 0 ||
      flrCount.cnt === 0 ||
      locCount.cnt === 0 ||
      locSupCount.cnt === 0 ||
      moCount.cnt === 0 ||
      mpCount.cnt === 0 ||
      lotCount.cnt === 0 ||
      poCount.cnt === 0 ||
      reqCount.cnt === 0 ||
      annualCount.cnt === 0 ||
      settingsCount.cnt === 0
    ) {
      const seed = createSeedState();
      db.exec('BEGIN IMMEDIATE');
      try {
        if (bldCount.cnt === 0 || flrCount.cnt === 0 || locCount.cnt === 0) {
          seedHierarchyTables(db, seed);
          const updDept = db.prepare(
            'UPDATE departments SET building_id = COALESCE(building_id, ?), floor_id = COALESCE(floor_id, ?) WHERE id = ?',
          );
          for (const d of seed.departments) {
            updDept.run(d.buildingId ?? null, d.floorId ?? null, d.id);
          }
          // Link existing assets to matching facility_locations by room code
          const updAssetLoc = db.prepare(
            'UPDATE assets SET location_id = COALESCE(location_id, ?) WHERE UPPER(room) = UPPER(?)',
          );
          for (const loc of seed.locations) {
            updAssetLoc.run(loc.id, loc.code);
          }
        }
        if (locSupCount.cnt === 0) {
          const insLocSupply = db.prepare(`
            INSERT OR IGNORE INTO location_supplies (id, location_id, item_id, quantity, par_level, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `);
          for (const ls of seed.locationSupplies) {
            insLocSupply.run(
              ls.id,
              ls.locationId,
              ls.itemId,
              ls.quantity,
              ls.parLevel,
              ls.notes ?? null,
              ls.updatedAt,
            );
          }
        }
        if (moCount.cnt === 0) {
          const insMaint = db.prepare(`
            INSERT OR IGNORE INTO maintenance_orders (
              id, asset_id, type, title_en, title_ar, scheduled_date, completed_date, status,
              technician_en, technician_ar, cost, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const mo of seed.maintenanceOrders) {
            insMaint.run(
              mo.id,
              mo.assetId,
              mo.type,
              mo.title.en,
              mo.title.ar,
              mo.scheduledDate,
              mo.completedDate ?? null,
              mo.status,
              mo.technician.en,
              mo.technician.ar,
              mo.cost,
              mo.notes ?? null,
              mo.createdAt,
            );
          }
        }
        if (lotCount.cnt === 0) {
          const insLot = db.prepare(`
            INSERT OR IGNORE INTO supply_lots (id, item_id, warehouse_id, batch_number, expiry_date, quantity, received_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `);
          for (const lot of seed.supplyLots) {
            insLot.run(
              lot.id,
              lot.itemId,
              lot.warehouseId,
              lot.batchNumber,
              lot.expiryDate ?? null,
              lot.quantity,
              lot.receivedAt,
            );
          }
        }
        if (reqCount.cnt === 0) {
          const insReq = db.prepare(`
            INSERT OR IGNORE INTO requisitions (
              id, department_id, location_id, item_id, warehouse_id, quantity, priority, status,
              requested_by_en, requested_by_ar, requester_role, requester_title_en, requester_title_ar,
              reviewed_by_en, reviewed_by_ar, reason, review_note, deducted_movement_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const req of seed.requisitions) {
            insReq.run(
              req.id,
              req.departmentId,
              req.locationId ?? null,
              req.itemId,
              req.warehouseId,
              req.quantity,
              req.priority,
              req.status,
              req.requestedBy.en,
              req.requestedBy.ar,
              req.requesterRole ?? null,
              req.requesterTitle?.en ?? null,
              req.requesterTitle?.ar ?? null,
              req.reviewedBy?.en ?? null,
              req.reviewedBy?.ar ?? null,
              req.reason ?? null,
              req.reviewNote ?? null,
              req.deductedMovementId ?? null,
              req.createdAt,
              req.updatedAt,
            );
          }
        }
        if (mpCount.cnt === 0) {
          const insMaintPart = db.prepare(`
            INSERT OR IGNORE INTO maintenance_parts (
              id, order_id, item_id, warehouse_id, quantity, unit_cost, deducted_movement_id,
              added_by_en, added_by_ar, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const mp of seed.maintenanceParts) {
            insMaintPart.run(
              mp.id,
              mp.orderId,
              mp.itemId,
              mp.warehouseId,
              mp.quantity,
              mp.unitCost,
              mp.deductedMovementId,
              mp.addedBy.en,
              mp.addedBy.ar,
              mp.createdAt,
            );
          }
        }
        if (poCount.cnt === 0) {
          const insPo = db.prepare(`
            INSERT OR IGNORE INTO purchase_orders (
              id, supplier_name_en, supplier_name_ar, warehouse_id, item_id, quantity, unit_cost,
              status, requisition_id, expected_date, received_date, batch_number, expiry_date,
              created_by_en, created_by_ar, received_by_en, received_by_ar, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const po of seed.purchaseOrders) {
            insPo.run(
              po.id,
              po.supplierName.en,
              po.supplierName.ar,
              po.warehouseId,
              po.itemId,
              po.quantity,
              po.unitCost,
              po.status,
              po.requisitionId ?? null,
              po.expectedDate ?? null,
              po.receivedDate ?? null,
              po.batchNumber ?? null,
              po.expiryDate ?? null,
              po.createdBy.en,
              po.createdBy.ar,
              po.receivedBy?.en ?? null,
              po.receivedBy?.ar ?? null,
              po.notes ?? null,
              po.createdAt,
              po.updatedAt,
            );
          }
        }
        if (annualCount.cnt === 0) {
          const insAnnual = db.prepare(`
            INSERT OR IGNORE INTO annual_campaigns (
              id, fiscal_year, sequence_number, title_en, title_ar, include_assets, include_supplies,
              status, started_by_en, started_by_ar, started_at, completed_at, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          const insAnnualEntry = db.prepare(`
            INSERT OR IGNORE INTO annual_count_entries (
              id, campaign_id, code, entity_type, name_en, name_ar,
              building_id, floor_id, department_id, location_id,
              expected_location_en, expected_location_ar, actual_location_en, actual_location_ar,
              finding, expected_qty, counted_qty, counted_by_en, counted_by_ar, timestamp, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const camp of seed.annualCampaigns) {
            insAnnual.run(
              camp.id,
              camp.fiscalYear,
              camp.sequenceNumber,
              camp.title.en,
              camp.title.ar,
              camp.includeAssets ? 1 : 0,
              camp.includeSupplies ? 1 : 0,
              camp.status,
              camp.startedBy.en,
              camp.startedBy.ar,
              camp.startedAt,
              camp.completedAt ?? null,
              camp.notes ?? null,
            );
            for (const e of camp.entries) {
              insAnnualEntry.run(
                e.id,
                camp.id,
                e.code,
                e.entityType,
                e.name.en,
                e.name.ar,
                e.buildingId ?? null,
                e.floorId ?? null,
                e.departmentId ?? null,
                e.locationId ?? null,
                e.expectedLocation.en,
                e.expectedLocation.ar,
                e.actualLocation.en,
                e.actualLocation.ar,
                e.finding,
                e.expectedQty ?? null,
                e.countedQty ?? null,
                e.countedBy.en,
                e.countedBy.ar,
                e.timestamp,
                e.notes ?? null,
              );
            }
          }
        }
        if (settingsCount.cnt === 0) {
          const cfg = seed.systemSettings ?? createDefaultSystemSettings();
          db.prepare(
            `
            INSERT OR IGNORE INTO system_settings (
              id, default_language, default_currency, fiscal_year_start_month, date_format,
              asset_tag_prefix, supply_sku_prefix, auto_generate_tags,
              warranty_alert_days, expiry_alert_days, low_stock_threshold_percent,
              enforce_fefo_issue, require_po_approval_above,
              require_custody_checklist, custody_ack_sla_days,
              allow_unregistered_audit_tags, continuous_barcode_scan_default, annual_fiscal_year,
              session_timeout_minutes, audit_log_retention_days, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
          ).run(
            cfg.id,
            cfg.defaultLanguage,
            cfg.defaultCurrency,
            cfg.fiscalYearStartMonth,
            cfg.dateFormat,
            cfg.assetTagPrefix,
            cfg.supplySkuPrefix,
            cfg.autoGenerateTags ? 1 : 0,
            cfg.warrantyAlertDays,
            cfg.expiryAlertDays,
            cfg.lowStockThresholdPercent,
            cfg.enforceFefoIssue ? 1 : 0,
            cfg.requirePoApprovalAbove,
            cfg.requireCustodyChecklist ? 1 : 0,
            cfg.custodyAckSlaDays,
            cfg.allowUnregisteredAuditTags ? 1 : 0,
            cfg.continuousBarcodeScanDefault ? 1 : 0,
            cfg.annualFiscalYear,
            cfg.sessionTimeoutMinutes,
            cfg.auditLogRetentionDays,
            cfg.updatedAt,
          );
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  }

  globalForSqlite.__mandabSqliteDb = db;
  return db;
}

export function runTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

type Row = Record<string, unknown>;

function str(val: unknown): string {
  return typeof val === 'string' ? val : String(val ?? '');
}

function optStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.length > 0 ? val : undefined;
}

function num(val: unknown): number {
  return typeof val === 'number' ? val : Number(val ?? 0);
}

export function readFullState(db: DatabaseSync): MandabState {
  // Auto-flag overdue custody handovers & overdue maintenance orders before querying
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);
  db.prepare(
    `
    UPDATE custody_records
    SET status = 'overdue'
    WHERE status = 'pending_ack' AND due_ack_date < ?
  `,
  ).run(nowIso);
  db.prepare(
    `
    UPDATE maintenance_orders
    SET status = 'overdue'
    WHERE status = 'scheduled' AND scheduled_date < ?
  `,
  ).run(todayStr);

  const deptRows = db.prepare('SELECT * FROM departments ORDER BY code ASC').all() as Row[];
  const departments: Department[] = deptRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    building: { en: str(r.building_en), ar: str(r.building_ar) },
    floor: str(r.floor),
    buildingId: optStr(r.building_id),
    floorId: optStr(r.floor_id),
    roomCount: num(r.room_count),
    headName: { en: str(r.head_name_en), ar: str(r.head_name_ar) },
  }));

  const whRows = db.prepare('SELECT * FROM warehouses ORDER BY code ASC').all() as Row[];
  const warehouses: Warehouse[] = whRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    building: { en: str(r.building_en), ar: str(r.building_ar) },
    type: str(r.type) as Warehouse['type'],
    managerName: { en: str(r.manager_name_en), ar: str(r.manager_name_ar) },
  }));

  const staffRows = db.prepare('SELECT * FROM staff ORDER BY employee_code ASC').all() as Row[];
  const staff: StaffMember[] = staffRows.map((r) => ({
    id: str(r.id),
    employeeCode: str(r.employee_code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    departmentId: str(r.department_id),
    role: str(r.role) as UserRole,
  }));

  const assetRows = db.prepare('SELECT * FROM assets ORDER BY id ASC').all() as Row[];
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
    locationId: optStr(r.location_id),
    custodianId: optStr(r.custodian_id) ?? null,
    custodianName:
      typeof r.custodian_name_en === 'string'
        ? { en: str(r.custodian_name_en), ar: str(r.custodian_name_ar ?? r.custodian_name_en) }
        : null,
    lastMaintenanceDate: str(r.last_maintenance_date),
    notes: optStr(r.notes),
    lastSeenAt: optStr(r.last_seen_at),
    lastSeenLocation:
      typeof r.last_seen_location_en === 'string' && r.last_seen_location_en
        ? {
            en: str(r.last_seen_location_en),
            ar: str(r.last_seen_location_ar ?? r.last_seen_location_en),
          }
        : undefined,
    lastSeenBy:
      typeof r.last_seen_by_en === 'string' && r.last_seen_by_en
        ? { en: str(r.last_seen_by_en), ar: str(r.last_seen_by_ar ?? r.last_seen_by_en) }
        : undefined,
    isKit: num(r.is_kit) === 1,
    kitComponents: (() => {
      if (typeof r.kit_components_json === 'string' && r.kit_components_json) {
        try {
          return JSON.parse(r.kit_components_json) as KitComponent[];
        } catch {
          return undefined;
        }
      }
      return undefined;
    })(),
    parentKitId: optStr(r.parent_kit_id),
  }));

  const custodyRows = db
    .prepare('SELECT * FROM custody_records ORDER BY handover_date DESC')
    .all() as Row[];
  const custodyRecords: CustodyRecord[] = custodyRows.map((r) => {
    let inspectionChecklist: CustodyReceiptChecklist | undefined;
    if (typeof r.checklist_json === 'string' && r.checklist_json) {
      try {
        inspectionChecklist = JSON.parse(r.checklist_json) as CustodyReceiptChecklist;
      } catch {
        inspectionChecklist = undefined;
      }
    }
    return {
      id: str(r.id),
      assetId: str(r.asset_id),
      assigneeType: str(r.assignee_type) as 'employee' | 'department',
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
      recipientSignature: optStr(r.recipient_signature),
      signoffRole: optStr(r.signoff_role) as ReceiptSignoffRole | undefined,
      signoffName: optStr(r.signoff_name),
      signoffBadge: optStr(r.signoff_badge),
      signoffSignature: optStr(r.signoff_signature),
      signedAt: optStr(r.signed_at),
      inspectionChecklist,
    };
  });

  const stockRows = db
    .prepare('SELECT item_id, warehouse_id, quantity FROM warehouse_stock')
    .all() as Row[];
  const stockMap = new Map<string, Record<string, number>>();
  for (const s of stockRows) {
    const id = str(s.item_id);
    const existing = stockMap.get(id) ?? {};
    existing[str(s.warehouse_id)] = num(s.quantity);
    stockMap.set(id, existing);
  }

  const supplyRows = db.prepare('SELECT * FROM supply_items ORDER BY sku ASC').all() as Row[];
  const supplies: SupplyItem[] = supplyRows.map((r) => ({
    id: str(r.id),
    sku: str(r.sku),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    category: str(r.category) as SupplyItem['category'],
    unit: { en: str(r.unit_en), ar: str(r.unit_ar) },
    minStock: num(r.min_stock),
    batchNumber: str(r.batch_number),
    expiryDate: optStr(r.expiry_date),
    unitCost: num(r.unit_cost),
    stockByWarehouse: stockMap.get(str(r.id)) ?? {},
  }));

  const moveRows = db
    .prepare('SELECT * FROM stock_movements ORDER BY timestamp DESC')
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
    .prepare('SELECT * FROM audit_items ORDER BY timestamp DESC')
    .all() as Row[];
  const itemsBySession = new Map<string, AuditSession['items']>();
  for (const r of auditItemRows) {
    const sid = str(r.session_id);
    const list = itemsBySession.get(sid) ?? [];
    list.push({
      id: str(r.id),
      code: str(r.code),
      entityType: str(r.entity_type) as 'asset' | 'supply' | 'unknown',
      name: { en: str(r.name_en), ar: str(r.name_ar) },
      expectedLocation: { en: str(r.expected_location_en), ar: str(r.expected_location_ar) },
      actualLocation: { en: str(r.actual_location_en), ar: str(r.actual_location_ar) },
      finding: str(r.finding) as AuditItemFinding,
      expectedQty:
        r.expected_qty === null || r.expected_qty === undefined ? undefined : num(r.expected_qty),
      countedQty:
        r.counted_qty === null || r.counted_qty === undefined ? undefined : num(r.counted_qty),
      countedBy: { en: str(r.counted_by_en), ar: str(r.counted_by_ar) },
      timestamp: str(r.timestamp),
      notes: optStr(r.notes),
    });
    itemsBySession.set(sid, list);
  }

  const sessionRows = db
    .prepare('SELECT * FROM audit_sessions ORDER BY started_at DESC')
    .all() as Row[];
  const auditSessions: AuditSession[] = sessionRows.map((r) => ({
    id: str(r.id),
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    scopeType: str(r.scope_type) as 'department' | 'warehouse',
    scopeId: str(r.scope_id),
    scopeName: { en: str(r.scope_name_en), ar: str(r.scope_name_ar) },
    status: str(r.status) as AuditSessionStatus,
    startedBy: { en: str(r.started_by_en), ar: str(r.started_by_ar) },
    startedAt: str(r.started_at),
    submittedAt: optStr(r.submitted_at),
    approvedBy:
      typeof r.approved_by_en === 'string'
        ? { en: str(r.approved_by_en), ar: str(r.approved_by_ar ?? r.approved_by_en) }
        : undefined,
    approvedAt: optStr(r.approved_at),
    approvalNote: optStr(r.approval_note),
    items: itemsBySession.get(str(r.id)) ?? [],
  }));

  const annualEntryRows = db
    .prepare('SELECT * FROM annual_count_entries ORDER BY timestamp DESC')
    .all() as Row[];
  const entriesByCampaign = new Map<string, AnnualCountEntry[]>();
  for (const r of annualEntryRows) {
    const cid = str(r.campaign_id);
    const list = entriesByCampaign.get(cid) ?? [];
    list.push({
      id: str(r.id),
      campaignId: cid,
      code: str(r.code),
      entityType: str(r.entity_type) as 'asset' | 'supply' | 'unknown',
      name: { en: str(r.name_en), ar: str(r.name_ar) },
      buildingId: optStr(r.building_id),
      floorId: optStr(r.floor_id),
      departmentId: optStr(r.department_id),
      locationId: optStr(r.location_id),
      expectedLocation: { en: str(r.expected_location_en), ar: str(r.expected_location_ar) },
      actualLocation: { en: str(r.actual_location_en), ar: str(r.actual_location_ar) },
      finding: str(r.finding) as AuditItemFinding,
      expectedQty:
        r.expected_qty === null || r.expected_qty === undefined ? undefined : num(r.expected_qty),
      countedQty:
        r.counted_qty === null || r.counted_qty === undefined ? undefined : num(r.counted_qty),
      countedBy: { en: str(r.counted_by_en), ar: str(r.counted_by_ar) },
      timestamp: str(r.timestamp),
      notes: optStr(r.notes),
    });
    entriesByCampaign.set(cid, list);
  }

  const campaignRows = db
    .prepare('SELECT * FROM annual_campaigns ORDER BY fiscal_year DESC, sequence_number ASC')
    .all() as Row[];
  const annualCampaigns: AnnualCampaign[] = campaignRows.map((r) => ({
    id: str(r.id),
    fiscalYear: num(r.fiscal_year),
    sequenceNumber: num(r.sequence_number),
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    includeAssets: num(r.include_assets) === 1,
    includeSupplies: num(r.include_supplies) === 1,
    status: str(r.status) as AnnualCampaignStatus,
    startedBy: { en: str(r.started_by_en), ar: str(r.started_by_ar) },
    startedAt: str(r.started_at),
    completedAt: optStr(r.completed_at),
    notes: optStr(r.notes),
    entries: entriesByCampaign.get(str(r.id)) ?? [],
  }));

  const logRows = db
    .prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 250')
    .all() as Row[];
  const auditLogs: AuditLogEntry[] = logRows.map((r) => ({
    id: str(r.id),
    timestamp: str(r.timestamp),
    actorName: { en: str(r.actor_name_en), ar: str(r.actor_name_ar) },
    actorRole: str(r.actor_role) as UserRole,
    action: str(r.action) as AuditLogEntry['action'],
    entityType: str(r.entity_type) as AuditLogEntry['entityType'],
    entityId: str(r.entity_id),
    summary: { en: str(r.summary_en), ar: str(r.summary_ar) },
  }));

  const userRows = db
    .prepare(
      'SELECT id, username, display_name_en, display_name_ar, role, department_id, active, created_at FROM users ORDER BY created_at DESC',
    )
    .all() as Row[];
  const users: UserAccount[] = userRows.map((r) => ({
    id: str(r.id),
    username: str(r.username),
    displayName: { en: str(r.display_name_en), ar: str(r.display_name_ar) },
    role: str(r.role) as UserRole,
    departmentId: optStr(r.department_id) ?? null,
    active: num(r.active) === 1,
    createdAt: str(r.created_at),
  }));

  const docRows = db
    .prepare(
      'SELECT id, asset_id, file_name, mime_type, size_bytes, uploaded_by_en, uploaded_by_ar, uploaded_at FROM asset_documents ORDER BY uploaded_at DESC',
    )
    .all() as Row[];
  const assetDocuments: AssetDocument[] = docRows.map((r) => ({
    id: str(r.id),
    assetId: str(r.asset_id),
    fileName: str(r.file_name),
    mimeType: str(r.mime_type),
    sizeBytes: num(r.size_bytes),
    uploadedBy: { en: str(r.uploaded_by_en), ar: str(r.uploaded_by_ar) },
    uploadedAt: str(r.uploaded_at),
  }));

  const moRows = db
    .prepare('SELECT * FROM maintenance_orders ORDER BY scheduled_date ASC')
    .all() as Row[];
  const maintenanceOrders: MaintenanceOrder[] = moRows.map((r) => ({
    id: str(r.id),
    assetId: str(r.asset_id),
    type: str(r.type) as MaintenanceType,
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    scheduledDate: str(r.scheduled_date),
    completedDate: optStr(r.completed_date),
    status: str(r.status) as MaintenanceStatus,
    technician: { en: str(r.technician_en), ar: str(r.technician_ar) },
    cost: num(r.cost),
    notes: optStr(r.notes),
    createdAt: str(r.created_at),
  }));

  const mpRows = db
    .prepare('SELECT * FROM maintenance_parts ORDER BY created_at DESC')
    .all() as Row[];
  const maintenanceParts: MaintenancePartUsage[] = mpRows.map((r) => ({
    id: str(r.id),
    orderId: str(r.order_id),
    itemId: str(r.item_id),
    warehouseId: str(r.warehouse_id),
    quantity: num(r.quantity),
    unitCost: num(r.unit_cost),
    deductedMovementId: str(r.deducted_movement_id),
    addedBy: { en: str(r.added_by_en), ar: str(r.added_by_ar) },
    createdAt: str(r.created_at),
  }));

  const lotRows = db
    .prepare(
      'SELECT * FROM supply_lots ORDER BY CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END, expiry_date ASC',
    )
    .all() as Row[];
  const supplyLots: SupplyLot[] = lotRows.map((r) => ({
    id: str(r.id),
    itemId: str(r.item_id),
    warehouseId: str(r.warehouse_id),
    batchNumber: str(r.batch_number),
    expiryDate: optStr(r.expiry_date),
    quantity: num(r.quantity),
    receivedAt: str(r.received_at),
    quarantined: num(r.quarantined) === 1,
    quarantineReason: optStr(r.quarantine_reason),
  }));

  const poRows = db
    .prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC')
    .all() as Row[];
  const purchaseOrders: PurchaseOrder[] = poRows.map((r) => ({
    id: str(r.id),
    supplierName: { en: str(r.supplier_name_en), ar: str(r.supplier_name_ar) },
    warehouseId: str(r.warehouse_id),
    itemId: str(r.item_id),
    quantity: num(r.quantity),
    unitCost: num(r.unit_cost),
    status: str(r.status) as PurchaseOrderStatus,
    requisitionId: optStr(r.requisition_id),
    expectedDate: optStr(r.expected_date),
    receivedDate: optStr(r.received_date),
    batchNumber: optStr(r.batch_number),
    expiryDate: optStr(r.expiry_date),
    createdBy: { en: str(r.created_by_en), ar: str(r.created_by_ar) },
    receivedBy:
      typeof r.received_by_en === 'string'
        ? { en: str(r.received_by_en), ar: str(r.received_by_ar ?? r.received_by_en) }
        : undefined,
    notes: optStr(r.notes),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  }));

  const reqRows = db.prepare('SELECT * FROM requisitions ORDER BY created_at DESC').all() as Row[];
  const requisitions: Requisition[] = reqRows.map((r) => ({
    id: str(r.id),
    departmentId: str(r.department_id),
    locationId: optStr(r.location_id),
    itemId: str(r.item_id),
    warehouseId: str(r.warehouse_id),
    quantity: num(r.quantity),
    priority: (optStr(r.priority) as RequisitionPriority) || 'routine',
    status: str(r.status) as RequisitionStatus,
    requestedBy: { en: str(r.requested_by_en), ar: str(r.requested_by_ar) },
    requesterRole: optStr(r.requester_role) as UserRole | undefined,
    requesterTitle:
      typeof r.requester_title_en === 'string' && r.requester_title_en.length > 0
        ? { en: str(r.requester_title_en), ar: str(r.requester_title_ar ?? r.requester_title_en) }
        : undefined,
    reviewedBy:
      typeof r.reviewed_by_en === 'string'
        ? { en: str(r.reviewed_by_en), ar: str(r.reviewed_by_ar ?? r.reviewed_by_en) }
        : undefined,
    reason: optStr(r.reason),
    reviewNote: optStr(r.review_note),
    deductedMovementId: optStr(r.deducted_movement_id),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  }));

  const buildingRows = db.prepare('SELECT * FROM buildings ORDER BY code ASC').all() as Row[];
  const buildings: Building[] = buildingRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
  }));

  const floorRows = db
    .prepare('SELECT * FROM floors ORDER BY sort_order ASC, code ASC')
    .all() as Row[];
  const floors: Floor[] = floorRows.map((r) => ({
    id: str(r.id),
    buildingId: str(r.building_id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    sortOrder: num(r.sort_order),
  }));

  const locationRows = db
    .prepare('SELECT * FROM facility_locations ORDER BY code ASC')
    .all() as Row[];
  const locations: FacilityLocation[] = locationRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    buildingId: str(r.building_id),
    floorId: str(r.floor_id),
    departmentId: str(r.department_id),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    type: str(r.type) as LocationType,
  }));

  const locSupplyRows = db
    .prepare('SELECT * FROM location_supplies ORDER BY updated_at DESC')
    .all() as Row[];
  const locationSupplies: LocationSupplyAllocation[] = locSupplyRows.map((r) => ({
    id: str(r.id),
    locationId: str(r.location_id),
    itemId: str(r.item_id),
    quantity: num(r.quantity),
    parLevel: num(r.par_level),
    notes: optStr(r.notes),
    updatedAt: str(r.updated_at),
  }));

  // EFAM Enterprise Dimensions
  const orgRow = db.prepare('SELECT * FROM organizations LIMIT 1').get() as Row | undefined;
  const organization: Organization | undefined = orgRow
    ? {
        id: str(orgRow.id),
        code: str(orgRow.code),
        legalName: { en: str(orgRow.legal_name_en), ar: str(orgRow.legal_name_ar) },
        registrationRef: str(orgRow.registration_ref),
        taxNumber: str(orgRow.tax_number),
        functionalCurrencyCode: str(orgRow.functional_currency_code),
        fiscalYearStart: str(orgRow.fiscal_year_start),
        countryCode: str(orgRow.country_code),
        city: { en: str(orgRow.city_en), ar: str(orgRow.city_ar) },
        timezone: str(orgRow.timezone),
        status: str(orgRow.status) as Organization['status'],
        createdAt: str(orgRow.created_at),
      }
    : undefined;

  const branchRows = db
    .prepare('SELECT * FROM branches ORDER BY is_headquarters DESC, branch_code ASC')
    .all() as Row[];
  const branches: Branch[] = branchRows.map((r) => ({
    id: str(r.id),
    organizationId: str(r.organization_id),
    branchCode: str(r.branch_code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    countryCode: str(r.country_code),
    cityId: optStr(r.city_id),
    address: { en: str(r.address_en), ar: str(r.address_ar) },
    isHeadquarters: num(r.is_headquarters) === 1,
    status: str(r.status) as Branch['status'],
    createdAt: str(r.created_at),
  }));

  const countryRows = db.prepare('SELECT * FROM countries ORDER BY code ASC').all() as Row[];
  const countries: Country[] = countryRows.map((r) => ({
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    phoneCode: str(r.phone_code),
    currencyCode: str(r.currency_code),
  }));

  const cityRows = db.prepare('SELECT * FROM cities ORDER BY code ASC').all() as Row[];
  const cities: City[] = cityRows.map((r) => ({
    id: str(r.id),
    countryCode: str(r.country_code),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
  }));

  const curRows = db
    .prepare('SELECT * FROM currencies ORDER BY is_functional DESC, code ASC')
    .all() as Row[];
  const currencies: Currency[] = curRows.map((r) => ({
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    symbol: { en: str(r.symbol_en), ar: str(r.symbol_ar) },
    minorUnit: num(r.minor_unit),
    isFunctional: num(r.is_functional) === 1,
    active: num(r.active) === 1,
  }));

  const xrRows = db.prepare('SELECT * FROM exchange_rates ORDER BY rate_date DESC').all() as Row[];
  const exchangeRates: ExchangeRate[] = xrRows.map((r) => ({
    id: str(r.id),
    fromCurrency: str(r.from_currency),
    toCurrency: str(r.to_currency),
    rate: num(r.rate),
    rateDate: str(r.rate_date),
    source: str(r.source),
    approvalStatus: str(r.approval_status) as ExchangeRate['approvalStatus'],
  }));

  const langRows = db
    .prepare('SELECT * FROM languages ORDER BY is_default DESC, code ASC')
    .all() as Row[];
  const languages: LanguageEntity[] = langRows.map((r) => ({
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    direction: str(r.direction) as LanguageEntity['direction'],
    isDefault: num(r.is_default) === 1,
  }));

  const tzRows = db.prepare('SELECT * FROM timezones ORDER BY code ASC').all() as Row[];
  const timezones: TimezoneEntity[] = tzRows.map((r) => ({
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    offsetStr: str(r.offset_str),
  }));

  const catRows = db
    .prepare('SELECT * FROM asset_categories_efam ORDER BY code ASC')
    .all() as Row[];
  const assetCategories: AssetCategoryEntity[] = catRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    parentId: optStr(r.parent_id) ?? null,
    usefulLifeYears: num(r.useful_life_years),
    depreciationMethod: str(r.depreciation_method) as AssetCategoryEntity['depreciationMethod'],
  }));

  const clsRows = db.prepare('SELECT * FROM asset_classes_efam ORDER BY code ASC').all() as Row[];
  const assetClasses: AssetClassEntity[] = clsRows.map((r) => ({
    id: str(r.id),
    categoryId: str(r.category_id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    defaultUsefulLife: num(r.default_useful_life),
  }));

  const cndRows = db.prepare('SELECT * FROM asset_conditions_efam').all() as Row[];
  const conditions: AssetConditionEntity[] = cndRows.map((r) => ({
    code: str(r.code) as AssetConditionEntity['code'],
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    isOperational: num(r.is_operational) === 1,
  }));

  const ccRows = db.prepare('SELECT * FROM cost_centers ORDER BY code ASC').all() as Row[];
  const costCenters: CostCenter[] = ccRows.map((r) => ({
    id: str(r.id),
    branchId: str(r.branch_id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    managerName: str(r.manager_name),
  }));

  const peopleRows = db.prepare('SELECT * FROM people ORDER BY employee_code ASC').all() as Row[];
  const people: Person[] = peopleRows.map((r) => ({
    id: str(r.id),
    employeeCode: str(r.employee_code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    email: str(r.email),
    phone: str(r.phone),
    branchId: str(r.branch_id),
    departmentId: str(r.department_id),
    title: { en: str(r.title_en), ar: str(r.title_ar) },
    status: str(r.status) as Person['status'],
  }));

  const compRows = db.prepare('SELECT * FROM companies ORDER BY code ASC').all() as Row[];
  const companies: CompanySupplier[] = compRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    taxReference: str(r.tax_reference),
    contactPerson: str(r.contact_person),
    phone: str(r.phone),
    email: str(r.email),
    city: { en: str(r.city_en), ar: str(r.city_ar) },
    countryCode: str(r.country_code),
    status: str(r.status) as CompanySupplier['status'],
  }));

  const bookRows = db.prepare('SELECT * FROM accounting_books ORDER BY code ASC').all() as Row[];
  const accountingBooks: AccountingBook[] = bookRows.map((r) => ({
    id: str(r.id),
    code: str(r.code) as AccountingBook['code'],
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    framework: str(r.framework),
    functionalCurrency: str(r.functional_currency),
    active: num(r.active) === 1,
  }));

  const polRows = db
    .prepare('SELECT * FROM depreciation_policies ORDER BY code ASC')
    .all() as Row[];
  const depreciationPolicies: DepreciationPolicy[] = polRows.map((r) => ({
    id: str(r.id),
    bookId: str(r.book_id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    method: str(r.method) as DepreciationPolicy['method'],
    usefulLifeYears: num(r.useful_life_years),
    ratePercent: num(r.rate_percent),
    effectiveFrom: str(r.effective_from),
  }));

  const absRows = db.prepare('SELECT * FROM asset_book_settings').all() as Row[];
  const assetBookSettings: AssetBookSetting[] = absRows.map((r) => ({
    id: str(r.id),
    assetId: str(r.asset_id),
    bookId: str(r.book_id),
    depreciableBasis: num(r.depreciable_basis),
    residualValue: num(r.residual_value),
    usefulLifeYears: num(r.useful_life_years),
    accumulatedDepreciation: num(r.accumulated_depreciation),
    currentBookValue: num(r.current_book_value),
    startDate: str(r.start_date),
  }));

  const runRows = db
    .prepare('SELECT * FROM depreciation_runs ORDER BY run_date DESC')
    .all() as Row[];
  const depreciationRuns: DepreciationRun[] = runRows.map((r) => ({
    id: str(r.id),
    bookId: str(r.book_id),
    periodCode: str(r.period_code),
    totalDepreciation: num(r.total_depreciation),
    assetsCount: num(r.assets_count),
    status: str(r.status) as DepreciationRun['status'],
    runDate: str(r.run_date),
    journalEntryId: optStr(r.journal_entry_id),
  }));

  const accRows = db.prepare('SELECT * FROM chart_of_accounts ORDER BY code ASC').all() as Row[];
  const chartOfAccounts: Account[] = accRows.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: { en: str(r.name_en), ar: str(r.name_ar) },
    type: str(r.type) as Account['type'],
    isActive: num(r.is_active) === 1,
  }));

  const jlRows = db.prepare('SELECT * FROM journal_lines').all() as Row[];
  const linesByEntry = new Map<string, JournalLine[]>();
  for (const r of jlRows) {
    const eid = str(r.entry_id);
    const list = linesByEntry.get(eid) ?? [];
    list.push({
      id: str(r.id),
      entryId: eid,
      accountId: str(r.account_id),
      debit: num(r.debit),
      credit: num(r.credit),
      currencyCode: str(r.currency_code),
      functionalAmount: num(r.functional_amount),
      branchId: optStr(r.branch_id),
      assetId: optStr(r.asset_id),
    });
    linesByEntry.set(eid, list);
  }

  const jeRows = db
    .prepare('SELECT * FROM journal_entries ORDER BY accounting_date DESC, entry_number DESC')
    .all() as Row[];
  const journalEntries: JournalEntry[] = jeRows.map((r) => ({
    id: str(r.id),
    bookId: str(r.book_id),
    entryNumber: str(r.entry_number),
    accountingDate: str(r.accounting_date),
    description: { en: str(r.description_en), ar: str(r.description_ar) },
    totalDebit: num(r.total_debit),
    totalCredit: num(r.total_credit),
    status: str(r.status) as JournalEntry['status'],
    createdAt: str(r.created_at),
    lines: linesByEntry.get(str(r.id)) ?? [],
  }));

  const settingsRow = db.prepare("SELECT * FROM system_settings WHERE id = 'default'").get() as
    Row | undefined;
  const fallbackSettings = createDefaultSystemSettings();
  const systemSettings: SystemSettings = settingsRow
    ? {
        id: 'default',
        defaultLanguage: (str(settingsRow.default_language) === 'en' ? 'en' : 'ar') as Language,
        defaultCurrency: str(settingsRow.default_currency || fallbackSettings.defaultCurrency),
        fiscalYearStartMonth: num(settingsRow.fiscal_year_start_month || 1),
        dateFormat: (str(settingsRow.date_format) || 'YYYY-MM-DD') as DateFormatOption,
        assetTagPrefix: str(settingsRow.asset_tag_prefix || fallbackSettings.assetTagPrefix),
        supplySkuPrefix: str(settingsRow.supply_sku_prefix || fallbackSettings.supplySkuPrefix),
        autoGenerateTags: num(settingsRow.auto_generate_tags) === 1,
        warrantyAlertDays: num(settingsRow.warranty_alert_days),
        expiryAlertDays: num(settingsRow.expiry_alert_days),
        lowStockThresholdPercent: num(settingsRow.low_stock_threshold_percent),
        enforceFefoIssue: num(settingsRow.enforce_fefo_issue) === 1,
        requirePoApprovalAbove: num(settingsRow.require_po_approval_above),
        requireCustodyChecklist: num(settingsRow.require_custody_checklist) === 1,
        custodyAckSlaDays: num(settingsRow.custody_ack_sla_days),
        allowUnregisteredAuditTags: num(settingsRow.allow_unregistered_audit_tags) === 1,
        continuousBarcodeScanDefault: num(settingsRow.continuous_barcode_scan_default) === 1,
        annualFiscalYear: num(settingsRow.annual_fiscal_year),
        sessionTimeoutMinutes: num(settingsRow.session_timeout_minutes),
        auditLogRetentionDays: num(settingsRow.audit_log_retention_days),
        updatedAt: str(settingsRow.updated_at || fallbackSettings.updatedAt),
      }
    : fallbackSettings;

  return {
    buildings,
    floors,
    departments,
    locations,
    locationSupplies,
    warehouses,
    staff,
    users,
    assets,
    assetDocuments,
    maintenanceOrders,
    maintenanceParts,
    custodyRecords,
    supplies,
    supplyLots,
    requisitions,
    purchaseOrders,
    movements,
    auditSessions,
    annualCampaigns,
    auditLogs,
    systemSettings,

    // EFAM Collections
    organization,
    branches,
    currencies,
    exchangeRates,
    countries,
    cities,
    languages,
    timezones,
    assetCategories,
    assetClasses,
    conditions,
    costCenters,
    people,
    companies,
    accountingBooks,
    depreciationPolicies,
    assetBookSettings,
    depreciationRuns,
    chartOfAccounts,
    journalEntries,
  };
}

export function insertAuditLog(
  db: DatabaseSync,
  role: UserRole,
  action: AuditLogEntry['action'],
  entityType: AuditLogEntry['entityType'],
  entityId: string,
  summaryEn: string,
  summaryAr: string,
  actorOverride?: LocalizedText,
): void {
  const actor = actorOverride ?? getRoleDefinition(role).sampleUser;
  db.prepare(
    `
    INSERT INTO audit_logs (id, timestamp, actor_name_en, actor_name_ar, actor_role, action, entity_type, entity_id, summary_en, summary_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    generateId('LOG'),
    new Date().toISOString(),
    actor.en,
    actor.ar,
    role,
    action,
    entityType,
    entityId,
    summaryEn,
    summaryAr,
  );
}

export function resetSqliteToSeed(db: DatabaseSync, role: UserRole): void {
  runTransaction(db, () => {
    db.exec('DELETE FROM asset_documents;');
    db.exec('DELETE FROM maintenance_parts;');
    db.exec('DELETE FROM maintenance_orders;');
    db.exec('DELETE FROM purchase_orders;');
    db.exec('DELETE FROM requisitions;');
    db.exec('DELETE FROM supply_lots;');
    db.exec('DELETE FROM annual_count_entries;');
    db.exec('DELETE FROM annual_campaigns;');
    db.exec('DELETE FROM audit_items;');
    db.exec('DELETE FROM audit_sessions;');
    db.exec('DELETE FROM stock_movements;');
    db.exec('DELETE FROM warehouse_stock;');
    db.exec('DELETE FROM supply_items;');
    db.exec('DELETE FROM location_supplies;');
    db.exec('DELETE FROM custody_records;');
    db.exec('DELETE FROM assets;');
    db.exec('DELETE FROM facility_locations;');
    db.exec('DELETE FROM staff;');
    db.exec('DELETE FROM warehouses;');
    db.exec('DELETE FROM departments;');
    db.exec('DELETE FROM floors;');
    db.exec('DELETE FROM buildings;');
    db.exec('DELETE FROM audit_logs;');
    db.exec('DELETE FROM journal_lines;');
    db.exec('DELETE FROM journal_entries;');
    db.exec('DELETE FROM chart_of_accounts;');
    db.exec('DELETE FROM depreciation_run_lines;');
    db.exec('DELETE FROM depreciation_runs;');
    db.exec('DELETE FROM asset_book_settings;');
    db.exec('DELETE FROM depreciation_policies;');
    db.exec('DELETE FROM accounting_books;');
    db.exec('DELETE FROM companies;');
    db.exec('DELETE FROM people;');
    db.exec('DELETE FROM cost_centers;');
    db.exec('DELETE FROM asset_conditions_efam;');
    db.exec('DELETE FROM asset_classes_efam;');
    db.exec('DELETE FROM asset_categories_efam;');
    db.exec('DELETE FROM timezones;');
    db.exec('DELETE FROM languages;');
    db.exec('DELETE FROM exchange_rates;');
    db.exec('DELETE FROM currencies;');
    db.exec('DELETE FROM cities;');
    db.exec('DELETE FROM countries;');
    db.exec('DELETE FROM branches;');
    db.exec('DELETE FROM organizations;');
    db.exec('DELETE FROM system_settings;');
    seedDatabase(db, createSeedState());
    insertAuditLog(
      db,
      role,
      'system.reset',
      'system',
      'SEED',
      'Restored default hospital sample dataset in SQLite.',
      'تمت استعادة البيانات التجريبية الافتراضية في قاعدة SQLite.',
    );
  });
}
