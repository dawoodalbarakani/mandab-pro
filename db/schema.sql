-- MANDAB Pro — PostgreSQL Schema
-- Covers departments, warehouses, staff/RBAC, asset registry, custody,
-- multi-warehouse supplies inventory, physical audits, and immutable audit log.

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
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  )),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  acquisition_date      DATE NOT NULL,
  acquisition_cost      NUMERIC(12, 2) NOT NULL CHECK (acquisition_cost >= 0),
  warranty_until        DATE NOT NULL,
  condition             TEXT NOT NULL CHECK (condition IN ('excellent', 'good', 'fair', 'poor')),
  status                TEXT NOT NULL CHECK (status IN ('active', 'in_maintenance', 'retired', 'deactivated')),
  department_id         TEXT NOT NULL REFERENCES departments(id),
  building_en           TEXT NOT NULL,
  building_ar           TEXT NOT NULL,
  floor                 TEXT NOT NULL,
  room                  TEXT NOT NULL,
  custodian_id          TEXT REFERENCES staff(id),
  last_maintenance_date DATE,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  handover_date         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_ack_date          TIMESTAMPTZ NOT NULL,
  acknowledged_date     TIMESTAMPTZ,
  return_date           TIMESTAMPTZ,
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
  expiry_date  DATE,
  unit_cost    NUMERIC(10, 2) NOT NULL CHECK (unit_cost >= 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouse_stock (
  item_id      TEXT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  quantity     INTEGER NOT NULL CHECK (quantity >= 0),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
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
  notes             TEXT,
  timestamp         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_sessions (
  id              TEXT PRIMARY KEY,
  title_en        TEXT NOT NULL,
  title_ar        TEXT NOT NULL,
  scope_type      TEXT NOT NULL CHECK (scope_type IN ('department', 'warehouse')),
  scope_id        TEXT NOT NULL,
  scope_name_en   TEXT NOT NULL,
  scope_name_ar   TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('in_progress', 'pending_approval', 'approved', 'rejected')),
  started_by_en   TEXT NOT NULL,
  started_by_ar   TEXT NOT NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at    TIMESTAMPTZ,
  approved_by_en  TEXT,
  approved_by_ar  TEXT,
  approved_at     TIMESTAMPTZ,
  approval_note   TEXT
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
  notes                TEXT,
  timestamp            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id            TEXT PRIMARY KEY,
  timestamp     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_name_en TEXT NOT NULL,
  actor_name_ar TEXT NOT NULL,
  actor_role    TEXT NOT NULL,
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  summary_en    TEXT NOT NULL,
  summary_ar    TEXT NOT NULL
);

-- Indexes for common lookup and filtering paths
CREATE INDEX IF NOT EXISTS idx_assets_department ON assets(department_id);
CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
CREATE INDEX IF NOT EXISTS idx_custody_asset ON custody_records(asset_id);
CREATE INDEX IF NOT EXISTS idx_custody_status ON custody_records(status);
CREATE INDEX IF NOT EXISTS idx_movements_item ON stock_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_audit_items_session ON audit_items(session_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
