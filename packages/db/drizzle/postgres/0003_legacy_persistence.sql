CREATE TABLE IF NOT EXISTS legacy_buildings (
  id         TEXT PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_floors (
  id          TEXT PRIMARY KEY,
  building_id TEXT NOT NULL REFERENCES legacy_buildings(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,
  name_en     TEXT NOT NULL,
  name_ar     TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  UNIQUE(building_id, code)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_departments (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  building_en  TEXT NOT NULL,
  building_ar  TEXT NOT NULL,
  floor        TEXT NOT NULL,
  building_id  TEXT REFERENCES legacy_buildings(id),
  floor_id     TEXT REFERENCES legacy_floors(id),
  room_count   INTEGER NOT NULL CHECK (room_count >= 1),
  head_name_en TEXT NOT NULL,
  head_name_ar TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_facility_locations (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  building_id   TEXT NOT NULL REFERENCES legacy_buildings(id) ON DELETE CASCADE,
  floor_id      TEXT NOT NULL REFERENCES legacy_floors(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES legacy_departments(id) ON DELETE CASCADE,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('room', 'bay', 'zone', 'storage', 'office')) DEFAULT 'room'
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_warehouses (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,
  name_en         TEXT NOT NULL,
  name_ar         TEXT NOT NULL,
  building_en     TEXT NOT NULL,
  building_ar     TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('medical', 'consumables', 'surgical', 'pharmacy')),
  manager_name_en TEXT NOT NULL,
  manager_name_ar TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_staff (
  id            TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  title_en      TEXT NOT NULL,
  title_ar      TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES legacy_departments(id),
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_assets (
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
  acquisition_cost      DOUBLE PRECISION NOT NULL CHECK (acquisition_cost >= 0),
  warranty_until        TEXT NOT NULL,
  condition             TEXT NOT NULL CHECK (condition IN ('excellent', 'good', 'fair', 'poor')),
  status                TEXT NOT NULL CHECK (status IN ('active', 'in_maintenance', 'retired', 'deactivated')),
  department_id         TEXT NOT NULL REFERENCES legacy_departments(id),
  location_id           TEXT REFERENCES legacy_facility_locations(id),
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_custody_records (
  id                    TEXT PRIMARY KEY,
  asset_id              TEXT NOT NULL REFERENCES legacy_assets(id),
  assignee_type         TEXT NOT NULL CHECK (assignee_type IN ('employee', 'department')),
  assignee_id           TEXT NOT NULL,
  assignee_name_en      TEXT NOT NULL,
  assignee_name_ar      TEXT NOT NULL,
  department_id         TEXT NOT NULL REFERENCES legacy_departments(id),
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_supply_items (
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
  unit_cost    DOUBLE PRECISION NOT NULL CHECK (unit_cost >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_location_supplies (
  id          TEXT PRIMARY KEY,
  location_id TEXT NOT NULL REFERENCES legacy_facility_locations(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL REFERENCES legacy_supply_items(id) ON DELETE CASCADE,
  quantity    INTEGER NOT NULL CHECK (quantity >= 0),
  par_level   INTEGER NOT NULL CHECK (par_level >= 0) DEFAULT 0,
  notes       TEXT,
  updated_at  TEXT NOT NULL,
  UNIQUE(location_id, item_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_warehouse_stock (
  item_id      TEXT NOT NULL REFERENCES legacy_supply_items(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES legacy_warehouses(id) ON DELETE CASCADE,
  quantity     INTEGER NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (item_id, warehouse_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_stock_movements (
  id                TEXT PRIMARY KEY,
  item_id           TEXT NOT NULL REFERENCES legacy_supply_items(id),
  type              TEXT NOT NULL CHECK (type IN ('receipt', 'issue', 'return', 'transfer', 'adjustment')),
  quantity          INTEGER NOT NULL CHECK (quantity >= 0),
  delta             INTEGER,
  from_warehouse_id TEXT REFERENCES legacy_warehouses(id),
  to_warehouse_id   TEXT REFERENCES legacy_warehouses(id),
  department_id     TEXT REFERENCES legacy_departments(id),
  reference         TEXT NOT NULL,
  performed_by_en   TEXT NOT NULL,
  performed_by_ar   TEXT NOT NULL,
  performed_role    TEXT NOT NULL,
  timestamp         TEXT NOT NULL,
  notes             TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_audit_sessions (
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_audit_items (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL REFERENCES legacy_audit_sessions(id) ON DELETE CASCADE,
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_audit_logs (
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_users (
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
  department_id   TEXT REFERENCES legacy_departments(id),
  active          INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES legacy_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_asset_documents (
  id             TEXT PRIMARY KEY,
  asset_id       TEXT NOT NULL REFERENCES legacy_assets(id) ON DELETE CASCADE,
  file_name      TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  content        BYTEA NOT NULL,
  uploaded_by_en TEXT NOT NULL,
  uploaded_by_ar TEXT NOT NULL,
  uploaded_at    TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_maintenance_orders (
  id             TEXT PRIMARY KEY,
  asset_id       TEXT NOT NULL REFERENCES legacy_assets(id) ON DELETE CASCADE,
  type           TEXT NOT NULL CHECK (type IN ('preventive', 'corrective', 'calibration')),
  title_en       TEXT NOT NULL,
  title_ar       TEXT NOT NULL,
  scheduled_date TEXT NOT NULL,
  completed_date TEXT,
  status         TEXT NOT NULL CHECK (status IN ('scheduled', 'in_progress', 'completed', 'overdue')),
  technician_en  TEXT NOT NULL,
  technician_ar  TEXT NOT NULL,
  cost           DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (cost >= 0),
  notes          TEXT,
  created_at     TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_supply_lots (
  id                TEXT PRIMARY KEY,
  item_id           TEXT NOT NULL REFERENCES legacy_supply_items(id) ON DELETE CASCADE,
  warehouse_id      TEXT NOT NULL REFERENCES legacy_warehouses(id) ON DELETE CASCADE,
  batch_number      TEXT NOT NULL,
  expiry_date       TEXT,
  quantity          INTEGER NOT NULL CHECK (quantity >= 0),
  received_at       TEXT NOT NULL,
  quarantined       INTEGER NOT NULL DEFAULT 0,
  quarantine_reason TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_maintenance_parts (
  id                   TEXT PRIMARY KEY,
  order_id             TEXT NOT NULL REFERENCES legacy_maintenance_orders(id) ON DELETE CASCADE,
  item_id              TEXT NOT NULL REFERENCES legacy_supply_items(id),
  warehouse_id         TEXT NOT NULL REFERENCES legacy_warehouses(id),
  quantity             INTEGER NOT NULL CHECK (quantity >= 1),
  unit_cost            DOUBLE PRECISION NOT NULL CHECK (unit_cost >= 0),
  deducted_movement_id TEXT NOT NULL,
  added_by_en          TEXT NOT NULL,
  added_by_ar          TEXT NOT NULL,
  created_at           TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_purchase_orders (
  id               TEXT PRIMARY KEY,
  supplier_name_en TEXT NOT NULL,
  supplier_name_ar TEXT NOT NULL,
  warehouse_id     TEXT NOT NULL REFERENCES legacy_warehouses(id),
  item_id          TEXT NOT NULL REFERENCES legacy_supply_items(id),
  quantity         INTEGER NOT NULL CHECK (quantity >= 1),
  unit_cost        DOUBLE PRECISION NOT NULL CHECK (unit_cost >= 0),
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_requisitions (
  id                  TEXT PRIMARY KEY,
  department_id       TEXT NOT NULL REFERENCES legacy_departments(id),
  location_id         TEXT REFERENCES legacy_facility_locations(id),
  item_id             TEXT NOT NULL REFERENCES legacy_supply_items(id),
  warehouse_id        TEXT NOT NULL REFERENCES legacy_warehouses(id),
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_organizations (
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
  created_at               TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_branches (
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
  created_at      TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_countries (
  code          TEXT PRIMARY KEY,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  phone_code    TEXT NOT NULL,
  currency_code TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_cities (
  id           TEXT PRIMARY KEY,
  country_code TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_currencies (
  code          TEXT PRIMARY KEY,
  name_en       TEXT NOT NULL,
  name_ar       TEXT NOT NULL,
  symbol_en     TEXT NOT NULL,
  symbol_ar     TEXT NOT NULL,
  minor_unit    INTEGER NOT NULL DEFAULT 2,
  is_functional INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_exchange_rates (
  id              TEXT PRIMARY KEY,
  from_currency   TEXT NOT NULL,
  to_currency     TEXT NOT NULL,
  rate            DOUBLE PRECISION NOT NULL,
  rate_date       TEXT NOT NULL,
  source          TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'approved'
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_languages (
  code       TEXT PRIMARY KEY,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  direction  TEXT NOT NULL CHECK(direction IN ('rtl', 'ltr')),
  is_default INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_timezones (
  code       TEXT PRIMARY KEY,
  name_en    TEXT NOT NULL,
  name_ar    TEXT NOT NULL,
  offset_str TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_asset_categories_efam (
  id                  TEXT PRIMARY KEY,
  code                TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  parent_id           TEXT,
  useful_life_years   DOUBLE PRECISION NOT NULL DEFAULT 5,
  depreciation_method TEXT NOT NULL DEFAULT 'straight_line'
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_asset_classes_efam (
  id                  TEXT PRIMARY KEY,
  category_id         TEXT NOT NULL,
  code                TEXT NOT NULL UNIQUE,
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  default_useful_life DOUBLE PRECISION NOT NULL DEFAULT 5
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_asset_conditions_efam (
  code           TEXT PRIMARY KEY,
  name_en        TEXT NOT NULL,
  name_ar        TEXT NOT NULL,
  is_operational INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_cost_centers (
  id           TEXT PRIMARY KEY,
  branch_id    TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  name_en      TEXT NOT NULL,
  name_ar      TEXT NOT NULL,
  manager_name TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_people (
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_companies (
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_accounting_books (
  id                  TEXT PRIMARY KEY,
  code                TEXT NOT NULL CHECK (code IN ('FINANCIAL', 'TAX')),
  name_en             TEXT NOT NULL,
  name_ar             TEXT NOT NULL,
  framework           TEXT NOT NULL,
  functional_currency TEXT NOT NULL DEFAULT 'YER',
  active              INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_depreciation_policies (
  id                TEXT PRIMARY KEY,
  book_id           TEXT NOT NULL,
  code              TEXT NOT NULL UNIQUE,
  name_en           TEXT NOT NULL,
  name_ar           TEXT NOT NULL,
  method            TEXT NOT NULL DEFAULT 'straight_line',
  useful_life_years DOUBLE PRECISION NOT NULL,
  rate_percent      DOUBLE PRECISION NOT NULL,
  effective_from    TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_asset_book_settings (
  id                       TEXT PRIMARY KEY,
  asset_id                 TEXT NOT NULL,
  book_id                  TEXT NOT NULL,
  depreciable_basis        DOUBLE PRECISION NOT NULL,
  residual_value           DOUBLE PRECISION NOT NULL DEFAULT 0,
  useful_life_years        DOUBLE PRECISION NOT NULL,
  accumulated_depreciation DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_book_value       DOUBLE PRECISION NOT NULL,
  start_date               TEXT NOT NULL,
  UNIQUE(asset_id, book_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_depreciation_runs (
  id                 TEXT PRIMARY KEY,
  book_id            TEXT NOT NULL,
  period_code        TEXT NOT NULL,
  total_depreciation DOUBLE PRECISION NOT NULL,
  assets_count       INTEGER NOT NULL,
  status             TEXT NOT NULL DEFAULT 'draft',
  run_date           TEXT NOT NULL,
  journal_entry_id   TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_depreciation_run_lines (
  id                       TEXT PRIMARY KEY,
  run_id                   TEXT NOT NULL REFERENCES legacy_depreciation_runs(id) ON DELETE CASCADE,
  asset_id                 TEXT NOT NULL,
  opening_book_value       DOUBLE PRECISION NOT NULL,
  depreciation_amount      DOUBLE PRECISION NOT NULL,
  accumulated_depreciation DOUBLE PRECISION NOT NULL,
  closing_book_value       DOUBLE PRECISION NOT NULL,
  method_applied           TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_chart_of_accounts (
  id        TEXT PRIMARY KEY,
  code      TEXT NOT NULL UNIQUE,
  name_en   TEXT NOT NULL,
  name_ar   TEXT NOT NULL,
  type      TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  is_active INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_journal_entries (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL,
  entry_number    TEXT NOT NULL UNIQUE,
  accounting_date TEXT NOT NULL,
  description_en  TEXT NOT NULL,
  description_ar  TEXT NOT NULL,
  total_debit     DOUBLE PRECISION NOT NULL,
  total_credit    DOUBLE PRECISION NOT NULL,
  status          TEXT NOT NULL DEFAULT 'posted',
  created_at      TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_journal_lines (
  id                TEXT PRIMARY KEY,
  entry_id          TEXT NOT NULL REFERENCES legacy_journal_entries(id) ON DELETE CASCADE,
  account_id        TEXT NOT NULL,
  debit             DOUBLE PRECISION NOT NULL DEFAULT 0,
  credit            DOUBLE PRECISION NOT NULL DEFAULT 0,
  currency_code     TEXT NOT NULL DEFAULT 'YER',
  functional_amount DOUBLE PRECISION NOT NULL,
  branch_id         TEXT,
  asset_id          TEXT
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_annual_campaigns (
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_annual_count_entries (
  id                   TEXT PRIMARY KEY,
  campaign_id          TEXT NOT NULL REFERENCES legacy_annual_campaigns(id) ON DELETE CASCADE,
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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS legacy_system_settings (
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
  require_po_approval_above       DOUBLE PRECISION NOT NULL DEFAULT 50000,
  require_custody_checklist       INTEGER NOT NULL DEFAULT 1,
  custody_ack_sla_days            INTEGER NOT NULL DEFAULT 3,
  allow_unregistered_audit_tags   INTEGER NOT NULL DEFAULT 1,
  continuous_barcode_scan_default INTEGER NOT NULL DEFAULT 1,
  annual_fiscal_year              INTEGER NOT NULL DEFAULT 2026,
  session_timeout_minutes         INTEGER NOT NULL DEFAULT 480,
  audit_log_retention_days        INTEGER NOT NULL DEFAULT 365,
  updated_at                      TEXT NOT NULL DEFAULT (now()::text)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_assets_dept ON legacy_assets(department_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_custody_asset ON legacy_custody_records(asset_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_movements_item ON legacy_stock_movements(item_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_audit_items_session ON legacy_audit_items(session_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_audit_logs_ts ON legacy_audit_logs(timestamp DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_maint_asset ON legacy_maintenance_orders(asset_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_maint_parts_order ON legacy_maintenance_parts(order_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_lots_item ON legacy_supply_lots(item_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_req_status ON legacy_requisitions(status);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_po_status ON legacy_purchase_orders(status);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_floors_building ON legacy_floors(building_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_locations_dept ON legacy_facility_locations(department_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_locations_floor ON legacy_facility_locations(floor_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_loc_supplies_loc ON legacy_location_supplies(location_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_branches_org ON legacy_branches(organization_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_cost_centers_branch ON legacy_cost_centers(branch_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_people_branch ON legacy_people(branch_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_asset_settings_asset ON legacy_asset_book_settings(asset_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_dep_lines_run ON legacy_depreciation_run_lines(run_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_journal_lines_entry ON legacy_journal_lines(entry_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS legacy_idx_annual_entries_campaign ON legacy_annual_count_entries(campaign_id);
