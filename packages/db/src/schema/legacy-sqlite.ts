import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  text,
  uniqueIndex,
  blob,
  real,
  sqliteTable,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

export const legacyBuildings = sqliteTable('legacy_buildings', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique('legacy_buildings_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
});

export const legacyFloors = sqliteTable(
  'legacy_floors',
  {
    id: text('id').primaryKey(),
    buildingId: text('building_id')
      .notNull()
      .references(() => legacyBuildings.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    uniqueIndex('legacy_floors_unique_1_uq').on(t.buildingId, t.code),
    index('legacy_idx_floors_building').on(t.buildingId),
  ],
);

export const legacyDepartments = sqliteTable(
  'legacy_departments',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique('legacy_departments_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    buildingEn: text('building_en').notNull(),
    buildingAr: text('building_ar').notNull(),
    floor: text('floor').notNull(),
    buildingId: text('building_id').references(() => legacyBuildings.id),
    floorId: text('floor_id').references(() => legacyFloors.id),
    roomCount: integer('room_count').notNull(),
    headNameEn: text('head_name_en').notNull(),
    headNameAr: text('head_name_ar').notNull(),
    createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
  },
  (t) => [check('legacy_departments_room_count_check_1', sql.raw('room_count >= 1'))],
);

export const legacyFacilityLocations = sqliteTable(
  'legacy_facility_locations',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique('legacy_facility_locations_code_uq'),
    buildingId: text('building_id')
      .notNull()
      .references(() => legacyBuildings.id, { onDelete: 'cascade' }),
    floorId: text('floor_id')
      .notNull()
      .references(() => legacyFloors.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => legacyDepartments.id, { onDelete: 'cascade' }),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    type: text('type').notNull().default('room'),
  },
  (t) => [
    index('legacy_idx_locations_dept').on(t.departmentId),
    index('legacy_idx_locations_floor').on(t.floorId),
    check(
      'legacy_facility_locations_type_check_1',
      sql.raw("type IN ('room', 'bay', 'zone', 'storage', 'office')"),
    ),
  ],
);

export const legacyWarehouses = sqliteTable(
  'legacy_warehouses',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique('legacy_warehouses_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    buildingEn: text('building_en').notNull(),
    buildingAr: text('building_ar').notNull(),
    type: text('type').notNull(),
    managerNameEn: text('manager_name_en').notNull(),
    managerNameAr: text('manager_name_ar').notNull(),
    createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
  },
  (t) => [
    check(
      'legacy_warehouses_type_check_1',
      sql.raw("type IN ('medical', 'consumables', 'surgical', 'pharmacy')"),
    ),
  ],
);

export const legacyStaff = sqliteTable(
  'legacy_staff',
  {
    id: text('id').primaryKey(),
    employeeCode: text('employee_code').notNull().unique('legacy_staff_employee_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull(),
    departmentId: text('department_id')
      .notNull()
      .references(() => legacyDepartments.id),
    role: text('role').notNull(),
  },
  (t) => [
    check(
      'legacy_staff_role_check_1',
      sql.raw(
        "role IN ( 'system_admin', 'executive_readonly', 'asset_manager', 'warehouse_manager', 'department_custodian', 'biomedical_staff', 'auditor' )",
      ),
    ),
  ],
);

export const legacyAssets = sqliteTable(
  'legacy_assets',
  {
    id: text('id').primaryKey(),
    category: text('category').notNull(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    descriptionEn: text('description_en').notNull().default(''),
    descriptionAr: text('description_ar').notNull().default(''),
    manufacturer: text('manufacturer').notNull(),
    model: text('model').notNull(),
    serialNumber: text('serial_number').notNull().unique('legacy_assets_serial_number_uq'),
    acquisitionDate: text('acquisition_date').notNull(),
    acquisitionCost: real('acquisition_cost').notNull(),
    warrantyUntil: text('warranty_until').notNull(),
    condition: text('condition').notNull(),
    status: text('status').notNull(),
    departmentId: text('department_id')
      .notNull()
      .references(() => legacyDepartments.id),
    locationId: text('location_id').references(() => legacyFacilityLocations.id),
    buildingEn: text('building_en').notNull(),
    buildingAr: text('building_ar').notNull(),
    floor: text('floor').notNull(),
    room: text('room').notNull(),
    custodianId: text('custodian_id'),
    custodianNameEn: text('custodian_name_en'),
    custodianNameAr: text('custodian_name_ar'),
    lastMaintenanceDate: text('last_maintenance_date').notNull(),
    notes: text('notes'),
    lastSeenAt: text('last_seen_at'),
    lastSeenLocationEn: text('last_seen_location_en'),
    lastSeenLocationAr: text('last_seen_location_ar'),
    lastSeenByEn: text('last_seen_by_en'),
    lastSeenByAr: text('last_seen_by_ar'),
    isKit: integer('is_kit').notNull().default(0),
    kitComponentsJson: text('kit_components_json'),
    parentKitId: text('parent_kit_id'),
  },
  (t) => [
    index('legacy_idx_assets_dept').on(t.departmentId),
    check(
      'legacy_assets_category_check_1',
      sql.raw("category IN ('medical', 'non_medical', 'it_equipment', 'furniture')"),
    ),
    check('legacy_assets_acquisition_cost_check_1', sql.raw('acquisition_cost >= 0')),
    check(
      'legacy_assets_condition_check_1',
      sql.raw("condition IN ('excellent', 'good', 'fair', 'poor')"),
    ),
    check(
      'legacy_assets_status_check_1',
      sql.raw("status IN ('active', 'in_maintenance', 'retired', 'deactivated')"),
    ),
  ],
);

export const legacyCustodyRecords = sqliteTable(
  'legacy_custody_records',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => legacyAssets.id),
    assigneeType: text('assignee_type').notNull(),
    assigneeId: text('assignee_id').notNull(),
    assigneeNameEn: text('assignee_name_en').notNull(),
    assigneeNameAr: text('assignee_name_ar').notNull(),
    departmentId: text('department_id')
      .notNull()
      .references(() => legacyDepartments.id),
    handedOverByEn: text('handed_over_by_en').notNull(),
    handedOverByAr: text('handed_over_by_ar').notNull(),
    handoverDate: text('handover_date').notNull(),
    dueAckDate: text('due_ack_date').notNull(),
    acknowledgedDate: text('acknowledged_date'),
    returnDate: text('return_date'),
    status: text('status').notNull(),
    conditionAtHandover: text('condition_at_handover').notNull(),
    conditionAtReturn: text('condition_at_return'),
    notes: text('notes'),
    recipientSignature: text('recipient_signature'),
    signoffRole: text('signoff_role'),
    signoffName: text('signoff_name'),
    signoffBadge: text('signoff_badge'),
    signoffSignature: text('signoff_signature'),
    signedAt: text('signed_at'),
    checklistJson: text('checklist_json'),
  },
  (t) => [
    index('legacy_idx_custody_asset').on(t.assetId),
    check(
      'legacy_custody_records_assignee_type_check_1',
      sql.raw("assignee_type IN ('employee', 'department')"),
    ),
    check(
      'legacy_custody_records_status_check_1',
      sql.raw("status IN ('pending_ack', 'acknowledged', 'returned', 'overdue')"),
    ),
    check(
      'legacy_custody_records_condition_at_handover_check_1',
      sql.raw("condition_at_handover IN ('excellent', 'good', 'fair', 'poor')"),
    ),
    check(
      'legacy_custody_records_condition_at_return_check_1',
      sql.raw("condition_at_return IN ('excellent', 'good', 'fair', 'poor')"),
    ),
  ],
);

export const legacyLocationSupplies = sqliteTable(
  'legacy_location_supplies',
  {
    id: text('id').primaryKey(),
    locationId: text('location_id')
      .notNull()
      .references(() => legacyFacilityLocations.id, { onDelete: 'cascade' }),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    parLevel: integer('par_level').notNull().default(0),
    notes: text('notes'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('legacy_location_supplies_unique_1_uq').on(t.locationId, t.itemId),
    index('legacy_idx_loc_supplies_loc').on(t.locationId),
    check('legacy_location_supplies_quantity_check_1', sql.raw('quantity >= 0')),
    check('legacy_location_supplies_par_level_check_1', sql.raw('par_level >= 0')),
  ],
);

export const legacySupplyItems = sqliteTable(
  'legacy_supply_items',
  {
    id: text('id').primaryKey(),
    sku: text('sku').notNull().unique('legacy_supply_items_sku_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    category: text('category').notNull(),
    unitEn: text('unit_en').notNull(),
    unitAr: text('unit_ar').notNull(),
    minStock: integer('min_stock').notNull(),
    batchNumber: text('batch_number').notNull(),
    expiryDate: text('expiry_date'),
    unitCost: real('unit_cost').notNull(),
  },
  (t) => [
    check(
      'legacy_supply_items_category_check_1',
      sql.raw("category IN ('consumables', 'surgical', 'diagnostic', 'ppe', 'biomedical_parts')"),
    ),
    check('legacy_supply_items_min_stock_check_1', sql.raw('min_stock >= 0')),
    check('legacy_supply_items_unit_cost_check_1', sql.raw('unit_cost >= 0')),
  ],
);

export const legacyWarehouseStock = sqliteTable(
  'legacy_warehouse_stock',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id, { onDelete: 'cascade' }),
    warehouseId: text('warehouse_id')
      .notNull()
      .references(() => legacyWarehouses.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.warehouseId], name: 'legacy_warehouse_stock_pk' }),
    check('legacy_warehouse_stock_quantity_check_1', sql.raw('quantity >= 0')),
  ],
);

export const legacyStockMovements = sqliteTable(
  'legacy_stock_movements',
  {
    id: text('id').primaryKey(),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id),
    type: text('type').notNull(),
    quantity: integer('quantity').notNull(),
    delta: integer('delta'),
    fromWarehouseId: text('from_warehouse_id').references(() => legacyWarehouses.id),
    toWarehouseId: text('to_warehouse_id').references(() => legacyWarehouses.id),
    departmentId: text('department_id').references(() => legacyDepartments.id),
    reference: text('reference').notNull(),
    performedByEn: text('performed_by_en').notNull(),
    performedByAr: text('performed_by_ar').notNull(),
    performedRole: text('performed_role').notNull(),
    timestamp: text('timestamp').notNull(),
    notes: text('notes'),
  },
  (t) => [
    index('legacy_idx_movements_item').on(t.itemId),
    check(
      'legacy_stock_movements_type_check_1',
      sql.raw("type IN ('receipt', 'issue', 'return', 'transfer', 'adjustment')"),
    ),
    check('legacy_stock_movements_quantity_check_1', sql.raw('quantity >= 0')),
  ],
);

export const legacyAuditSessions = sqliteTable(
  'legacy_audit_sessions',
  {
    id: text('id').primaryKey(),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull(),
    scopeType: text('scope_type').notNull(),
    scopeId: text('scope_id').notNull(),
    scopeNameEn: text('scope_name_en').notNull(),
    scopeNameAr: text('scope_name_ar').notNull(),
    status: text('status').notNull(),
    startedByEn: text('started_by_en').notNull(),
    startedByAr: text('started_by_ar').notNull(),
    startedAt: text('started_at').notNull(),
    submittedAt: text('submitted_at'),
    approvedByEn: text('approved_by_en'),
    approvedByAr: text('approved_by_ar'),
    approvedAt: text('approved_at'),
    approvalNote: text('approval_note'),
  },
  (t) => [
    check(
      'legacy_audit_sessions_scope_type_check_1',
      sql.raw("scope_type IN ('department', 'warehouse')"),
    ),
    check(
      'legacy_audit_sessions_status_check_1',
      sql.raw("status IN ('in_progress', 'pending_approval', 'approved', 'rejected')"),
    ),
  ],
);

export const legacyAuditItems = sqliteTable(
  'legacy_audit_items',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => legacyAuditSessions.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    entityType: text('entity_type').notNull(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    expectedLocationEn: text('expected_location_en').notNull(),
    expectedLocationAr: text('expected_location_ar').notNull(),
    actualLocationEn: text('actual_location_en').notNull(),
    actualLocationAr: text('actual_location_ar').notNull(),
    finding: text('finding').notNull(),
    expectedQty: integer('expected_qty'),
    countedQty: integer('counted_qty'),
    countedByEn: text('counted_by_en').notNull(),
    countedByAr: text('counted_by_ar').notNull(),
    timestamp: text('timestamp').notNull(),
    notes: text('notes'),
  },
  (t) => [
    index('legacy_idx_audit_items_session').on(t.sessionId),
    check(
      'legacy_audit_items_entity_type_check_1',
      sql.raw("entity_type IN ('asset', 'supply', 'unknown')"),
    ),
    check(
      'legacy_audit_items_finding_check_1',
      sql.raw("finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered')"),
    ),
  ],
);

export const legacyAuditLogs = sqliteTable(
  'legacy_audit_logs',
  {
    id: text('id').primaryKey(),
    timestamp: text('timestamp').notNull(),
    actorNameEn: text('actor_name_en').notNull(),
    actorNameAr: text('actor_name_ar').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    summaryEn: text('summary_en').notNull(),
    summaryAr: text('summary_ar').notNull(),
  },
  (t) => [index('legacy_idx_audit_logs_ts').on(t.timestamp)],
);

export const legacyUsers = sqliteTable(
  'legacy_users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull().unique('legacy_users_username_uq'),
    passwordHash: text('password_hash').notNull(),
    displayNameEn: text('display_name_en').notNull(),
    displayNameAr: text('display_name_ar').notNull(),
    role: text('role').notNull(),
    departmentId: text('department_id').references(() => legacyDepartments.id),
    active: integer('active').notNull().default(1),
    createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
  },
  (t) => [
    check(
      'legacy_users_role_check_1',
      sql.raw(
        "role IN ( 'system_admin', 'executive_readonly', 'asset_manager', 'warehouse_manager', 'department_custodian', 'biomedical_staff', 'auditor' )",
      ),
    ),
  ],
);

export const legacySessions = sqliteTable('legacy_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => legacyUsers.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
});

export const legacyAssetDocuments = sqliteTable(
  'legacy_asset_documents',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => legacyAssets.id, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    content: blob('content').notNull(),
    uploadedByEn: text('uploaded_by_en').notNull(),
    uploadedByAr: text('uploaded_by_ar').notNull(),
    uploadedAt: text('uploaded_at').notNull(),
  },
  (t) => [check('legacy_asset_documents_size_bytes_check_1', sql.raw('size_bytes > 0'))],
);

export const legacyMaintenanceOrders = sqliteTable(
  'legacy_maintenance_orders',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => legacyAssets.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull(),
    scheduledDate: text('scheduled_date').notNull(),
    completedDate: text('completed_date'),
    status: text('status').notNull(),
    technicianEn: text('technician_en').notNull(),
    technicianAr: text('technician_ar').notNull(),
    cost: real('cost').notNull().default(0),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('legacy_idx_maint_asset').on(t.assetId),
    check(
      'legacy_maintenance_orders_type_check_1',
      sql.raw("type IN ('preventive', 'corrective', 'calibration')"),
    ),
    check(
      'legacy_maintenance_orders_status_check_1',
      sql.raw("status IN ('scheduled', 'in_progress', 'completed', 'overdue')"),
    ),
    check('legacy_maintenance_orders_cost_check_1', sql.raw('cost >= 0')),
  ],
);

export const legacySupplyLots = sqliteTable(
  'legacy_supply_lots',
  {
    id: text('id').primaryKey(),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id, { onDelete: 'cascade' }),
    warehouseId: text('warehouse_id')
      .notNull()
      .references(() => legacyWarehouses.id, { onDelete: 'cascade' }),
    batchNumber: text('batch_number').notNull(),
    expiryDate: text('expiry_date'),
    quantity: integer('quantity').notNull(),
    receivedAt: text('received_at').notNull(),
    quarantined: integer('quarantined').notNull().default(0),
    quarantineReason: text('quarantine_reason'),
  },
  (t) => [
    index('legacy_idx_lots_item').on(t.itemId),
    check('legacy_supply_lots_quantity_check_1', sql.raw('quantity >= 0')),
  ],
);

export const legacyMaintenanceParts = sqliteTable(
  'legacy_maintenance_parts',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => legacyMaintenanceOrders.id, { onDelete: 'cascade' }),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id),
    warehouseId: text('warehouse_id')
      .notNull()
      .references(() => legacyWarehouses.id),
    quantity: integer('quantity').notNull(),
    unitCost: real('unit_cost').notNull(),
    deductedMovementId: text('deducted_movement_id').notNull(),
    addedByEn: text('added_by_en').notNull(),
    addedByAr: text('added_by_ar').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('legacy_idx_maint_parts_order').on(t.orderId),
    check('legacy_maintenance_parts_quantity_check_1', sql.raw('quantity >= 1')),
    check('legacy_maintenance_parts_unit_cost_check_1', sql.raw('unit_cost >= 0')),
  ],
);

export const legacyPurchaseOrders = sqliteTable(
  'legacy_purchase_orders',
  {
    id: text('id').primaryKey(),
    supplierNameEn: text('supplier_name_en').notNull(),
    supplierNameAr: text('supplier_name_ar').notNull(),
    warehouseId: text('warehouse_id')
      .notNull()
      .references(() => legacyWarehouses.id),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id),
    quantity: integer('quantity').notNull(),
    unitCost: real('unit_cost').notNull(),
    status: text('status').notNull(),
    requisitionId: text('requisition_id'),
    expectedDate: text('expected_date'),
    receivedDate: text('received_date'),
    batchNumber: text('batch_number'),
    expiryDate: text('expiry_date'),
    createdByEn: text('created_by_en').notNull(),
    createdByAr: text('created_by_ar').notNull(),
    receivedByEn: text('received_by_en'),
    receivedByAr: text('received_by_ar'),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('legacy_idx_po_status').on(t.status),
    check('legacy_purchase_orders_quantity_check_1', sql.raw('quantity >= 1')),
    check('legacy_purchase_orders_unit_cost_check_1', sql.raw('unit_cost >= 0')),
    check(
      'legacy_purchase_orders_status_check_1',
      sql.raw("status IN ('draft', 'ordered', 'received', 'cancelled')"),
    ),
  ],
);

export const legacyRequisitions = sqliteTable(
  'legacy_requisitions',
  {
    id: text('id').primaryKey(),
    departmentId: text('department_id')
      .notNull()
      .references(() => legacyDepartments.id),
    locationId: text('location_id').references(() => legacyFacilityLocations.id),
    itemId: text('item_id')
      .notNull()
      .references(() => legacySupplyItems.id),
    warehouseId: text('warehouse_id')
      .notNull()
      .references(() => legacyWarehouses.id),
    quantity: integer('quantity').notNull(),
    priority: text('priority').notNull().default('routine'),
    status: text('status').notNull(),
    requestedByEn: text('requested_by_en').notNull(),
    requestedByAr: text('requested_by_ar').notNull(),
    requesterRole: text('requester_role'),
    requesterTitleEn: text('requester_title_en'),
    requesterTitleAr: text('requester_title_ar'),
    reviewedByEn: text('reviewed_by_en'),
    reviewedByAr: text('reviewed_by_ar'),
    reason: text('reason'),
    reviewNote: text('review_note'),
    deductedMovementId: text('deducted_movement_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('legacy_idx_req_status').on(t.status),
    check('legacy_requisitions_quantity_check_1', sql.raw('quantity >= 1')),
    check(
      'legacy_requisitions_priority_check_1',
      sql.raw("priority IN ('routine', 'urgent', 'critical')"),
    ),
    check(
      'legacy_requisitions_status_check_1',
      sql.raw("status IN ('pending', 'approved', 'rejected', 'fulfilled')"),
    ),
  ],
);

export const legacyOrganizations = sqliteTable('legacy_organizations', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique('legacy_organizations_code_uq'),
  legalNameEn: text('legal_name_en').notNull(),
  legalNameAr: text('legal_name_ar').notNull(),
  registrationRef: text('registration_ref').notNull(),
  taxNumber: text('tax_number').notNull(),
  functionalCurrencyCode: text('functional_currency_code').notNull().default('YER'),
  fiscalYearStart: text('fiscal_year_start').notNull().default('01-01'),
  countryCode: text('country_code').notNull().default('YE'),
  cityEn: text('city_en').notNull(),
  cityAr: text('city_ar').notNull(),
  timezone: text('timezone').notNull().default('Asia/Aden'),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
});

export const legacyBranches = sqliteTable(
  'legacy_branches',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    branchCode: text('branch_code').notNull().unique('legacy_branches_branch_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    countryCode: text('country_code').notNull().default('YE'),
    cityId: text('city_id'),
    addressEn: text('address_en').notNull(),
    addressAr: text('address_ar').notNull(),
    isHeadquarters: integer('is_headquarters').notNull().default(0),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
  },
  (t) => [index('legacy_idx_branches_org').on(t.organizationId)],
);

export const legacyCountries = sqliteTable('legacy_countries', {
  code: text('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  phoneCode: text('phone_code').notNull(),
  currencyCode: text('currency_code').notNull(),
});

export const legacyCities = sqliteTable('legacy_cities', {
  id: text('id').primaryKey(),
  countryCode: text('country_code').notNull(),
  code: text('code').notNull().unique('legacy_cities_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
});

export const legacyCurrencies = sqliteTable('legacy_currencies', {
  code: text('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  symbolEn: text('symbol_en').notNull(),
  symbolAr: text('symbol_ar').notNull(),
  minorUnit: integer('minor_unit').notNull().default(2),
  isFunctional: integer('is_functional').notNull().default(0),
  active: integer('active').notNull().default(1),
});

export const legacyExchangeRates = sqliteTable('legacy_exchange_rates', {
  id: text('id').primaryKey(),
  fromCurrency: text('from_currency').notNull(),
  toCurrency: text('to_currency').notNull(),
  rate: real('rate').notNull(),
  rateDate: text('rate_date').notNull(),
  source: text('source').notNull(),
  approvalStatus: text('approval_status').notNull().default('approved'),
});

export const legacyLanguages = sqliteTable(
  'legacy_languages',
  {
    code: text('code').primaryKey(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    direction: text('direction').notNull(),
    isDefault: integer('is_default').notNull().default(0),
  },
  (t) => [check('legacy_languages_direction_check_1', sql.raw("direction IN ('rtl', 'ltr')"))],
);

export const legacyTimezones = sqliteTable('legacy_timezones', {
  code: text('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  offsetStr: text('offset_str').notNull(),
});

export const legacyAssetCategoriesEfam = sqliteTable('legacy_asset_categories_efam', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique('legacy_asset_categories_efam_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  parentId: text('parent_id'),
  usefulLifeYears: real('useful_life_years').notNull().default(5),
  depreciationMethod: text('depreciation_method').notNull().default('straight_line'),
});

export const legacyAssetClassesEfam = sqliteTable('legacy_asset_classes_efam', {
  id: text('id').primaryKey(),
  categoryId: text('category_id').notNull(),
  code: text('code').notNull().unique('legacy_asset_classes_efam_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  defaultUsefulLife: real('default_useful_life').notNull().default(5),
});

export const legacyAssetConditionsEfam = sqliteTable('legacy_asset_conditions_efam', {
  code: text('code').primaryKey(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  isOperational: integer('is_operational').notNull().default(1),
});

export const legacyCostCenters = sqliteTable(
  'legacy_cost_centers',
  {
    id: text('id').primaryKey(),
    branchId: text('branch_id').notNull(),
    code: text('code').notNull().unique('legacy_cost_centers_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    managerName: text('manager_name').notNull(),
  },
  (t) => [index('legacy_idx_cost_centers_branch').on(t.branchId)],
);

export const legacyPeople = sqliteTable(
  'legacy_people',
  {
    id: text('id').primaryKey(),
    employeeCode: text('employee_code').notNull().unique('legacy_people_employee_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    branchId: text('branch_id').notNull(),
    departmentId: text('department_id').notNull(),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull(),
    status: text('status').notNull().default('active'),
  },
  (t) => [index('legacy_idx_people_branch').on(t.branchId)],
);

export const legacyCompanies = sqliteTable('legacy_companies', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique('legacy_companies_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  taxReference: text('tax_reference').notNull(),
  contactPerson: text('contact_person').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  cityEn: text('city_en').notNull(),
  cityAr: text('city_ar').notNull(),
  countryCode: text('country_code').notNull().default('YE'),
  status: text('status').notNull().default('active'),
});

export const legacyAccountingBooks = sqliteTable(
  'legacy_accounting_books',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    framework: text('framework').notNull(),
    functionalCurrency: text('functional_currency').notNull().default('YER'),
    active: integer('active').notNull().default(1),
  },
  (t) => [check('legacy_accounting_books_code_check_1', sql.raw("code IN ('FINANCIAL', 'TAX')"))],
);

export const legacyDepreciationPolicies = sqliteTable('legacy_depreciation_policies', {
  id: text('id').primaryKey(),
  bookId: text('book_id').notNull(),
  code: text('code').notNull().unique('legacy_depreciation_policies_code_uq'),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  method: text('method').notNull().default('straight_line'),
  usefulLifeYears: real('useful_life_years').notNull(),
  ratePercent: real('rate_percent').notNull(),
  effectiveFrom: text('effective_from').notNull(),
});

export const legacyAssetBookSettings = sqliteTable(
  'legacy_asset_book_settings',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id').notNull(),
    bookId: text('book_id').notNull(),
    depreciableBasis: real('depreciable_basis').notNull(),
    residualValue: real('residual_value').notNull().default(0),
    usefulLifeYears: real('useful_life_years').notNull(),
    accumulatedDepreciation: real('accumulated_depreciation').notNull().default(0),
    currentBookValue: real('current_book_value').notNull(),
    startDate: text('start_date').notNull(),
  },
  (t) => [
    uniqueIndex('legacy_asset_book_settings_unique_1_uq').on(t.assetId, t.bookId),
    index('legacy_idx_asset_settings_asset').on(t.assetId),
  ],
);

export const legacyDepreciationRuns = sqliteTable('legacy_depreciation_runs', {
  id: text('id').primaryKey(),
  bookId: text('book_id').notNull(),
  periodCode: text('period_code').notNull(),
  totalDepreciation: real('total_depreciation').notNull(),
  assetsCount: integer('assets_count').notNull(),
  status: text('status').notNull().default('draft'),
  runDate: text('run_date').notNull(),
  journalEntryId: text('journal_entry_id'),
});

export const legacyDepreciationRunLines = sqliteTable('legacy_depreciation_run_lines', {
  id: text('id').primaryKey(),
  runId: text('run_id')
    .notNull()
    .references(() => legacyDepreciationRuns.id, { onDelete: 'cascade' }),
  assetId: text('asset_id').notNull(),
  openingBookValue: real('opening_book_value').notNull(),
  depreciationAmount: real('depreciation_amount').notNull(),
  accumulatedDepreciation: real('accumulated_depreciation').notNull(),
  closingBookValue: real('closing_book_value').notNull(),
  methodApplied: text('method_applied').notNull(),
});

export const legacyChartOfAccounts = sqliteTable(
  'legacy_chart_of_accounts',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique('legacy_chart_of_accounts_code_uq'),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    type: text('type').notNull(),
    isActive: integer('is_active').notNull().default(1),
  },
  (t) => [
    check(
      'legacy_chart_of_accounts_type_check_1',
      sql.raw("type IN ('asset', 'liability', 'equity', 'revenue', 'expense')"),
    ),
  ],
);

export const legacyJournalEntries = sqliteTable('legacy_journal_entries', {
  id: text('id').primaryKey(),
  bookId: text('book_id').notNull(),
  entryNumber: text('entry_number').notNull().unique('legacy_journal_entries_entry_number_uq'),
  accountingDate: text('accounting_date').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionAr: text('description_ar').notNull(),
  totalDebit: real('total_debit').notNull(),
  totalCredit: real('total_credit').notNull(),
  status: text('status').notNull().default('posted'),
  createdAt: text('created_at').notNull().default(sql.raw("(datetime('now'))")),
});

export const legacyJournalLines = sqliteTable('legacy_journal_lines', {
  id: text('id').primaryKey(),
  entryId: text('entry_id')
    .notNull()
    .references(() => legacyJournalEntries.id, { onDelete: 'cascade' }),
  accountId: text('account_id').notNull(),
  debit: real('debit').notNull().default(0),
  credit: real('credit').notNull().default(0),
  currencyCode: text('currency_code').notNull().default('YER'),
  functionalAmount: real('functional_amount').notNull(),
  branchId: text('branch_id'),
  assetId: text('asset_id'),
});

export const legacyAnnualCampaigns = sqliteTable(
  'legacy_annual_campaigns',
  {
    id: text('id').primaryKey(),
    fiscalYear: integer('fiscal_year').notNull(),
    sequenceNumber: integer('sequence_number').notNull(),
    titleEn: text('title_en').notNull(),
    titleAr: text('title_ar').notNull(),
    includeAssets: integer('include_assets').notNull().default(1),
    includeSupplies: integer('include_supplies').notNull().default(1),
    status: text('status').notNull().default('in_progress'),
    startedByEn: text('started_by_en').notNull(),
    startedByAr: text('started_by_ar').notNull(),
    startedAt: text('started_at').notNull(),
    completedAt: text('completed_at'),
    notes: text('notes'),
  },
  (t) => [
    check(
      'legacy_annual_campaigns_status_check_1',
      sql.raw("status IN ('in_progress', 'pending_approval', 'completed', 'archived')"),
    ),
  ],
);

export const legacyAnnualCountEntries = sqliteTable(
  'legacy_annual_count_entries',
  {
    id: text('id').primaryKey(),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => legacyAnnualCampaigns.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    entityType: text('entity_type').notNull(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    buildingId: text('building_id'),
    floorId: text('floor_id'),
    departmentId: text('department_id'),
    locationId: text('location_id'),
    expectedLocationEn: text('expected_location_en').notNull(),
    expectedLocationAr: text('expected_location_ar').notNull(),
    actualLocationEn: text('actual_location_en').notNull(),
    actualLocationAr: text('actual_location_ar').notNull(),
    finding: text('finding').notNull(),
    expectedQty: integer('expected_qty'),
    countedQty: integer('counted_qty'),
    countedByEn: text('counted_by_en').notNull(),
    countedByAr: text('counted_by_ar').notNull(),
    timestamp: text('timestamp').notNull(),
    notes: text('notes'),
  },
  (t) => [
    uniqueIndex('legacy_annual_count_entries_unique_1_uq').on(t.campaignId, t.code),
    check(
      'legacy_annual_count_entries_entity_type_check_1',
      sql.raw("entity_type IN ('asset', 'supply', 'unknown')"),
    ),
    check(
      'legacy_annual_count_entries_finding_check_1',
      sql.raw("finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered')"),
    ),
  ],
);

export const legacySystemSettings = sqliteTable(
  'legacy_system_settings',
  {
    id: text('id').primaryKey(),
    defaultLanguage: text('default_language').notNull().default('ar'),
    defaultCurrency: text('default_currency').notNull().default('YER'),
    fiscalYearStartMonth: integer('fiscal_year_start_month').notNull().default(1),
    dateFormat: text('date_format').notNull().default('YYYY-MM-DD'),
    assetTagPrefix: text('asset_tag_prefix').notNull().default('MND-AST'),
    supplySkuPrefix: text('supply_sku_prefix').notNull().default('MND-SKU'),
    autoGenerateTags: integer('auto_generate_tags').notNull().default(1),
    warrantyAlertDays: integer('warranty_alert_days').notNull().default(60),
    expiryAlertDays: integer('expiry_alert_days').notNull().default(45),
    lowStockThresholdPercent: integer('low_stock_threshold_percent').notNull().default(100),
    enforceFefoIssue: integer('enforce_fefo_issue').notNull().default(1),
    requirePoApprovalAbove: real('require_po_approval_above').notNull().default(50000),
    requireCustodyChecklist: integer('require_custody_checklist').notNull().default(1),
    custodyAckSlaDays: integer('custody_ack_sla_days').notNull().default(3),
    allowUnregisteredAuditTags: integer('allow_unregistered_audit_tags').notNull().default(1),
    continuousBarcodeScanDefault: integer('continuous_barcode_scan_default').notNull().default(1),
    annualFiscalYear: integer('annual_fiscal_year').notNull().default(2026),
    sessionTimeoutMinutes: integer('session_timeout_minutes').notNull().default(480),
    auditLogRetentionDays: integer('audit_log_retention_days').notNull().default(365),
    updatedAt: text('updated_at').notNull().default(sql.raw("(datetime('now'))")),
  },
  (t) => [
    check(
      'legacy_system_settings_default_language_check_1',
      sql.raw("default_language IN ('en', 'ar')"),
    ),
    check(
      'legacy_system_settings_date_format_check_1',
      sql.raw("date_format IN ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY')"),
    ),
  ],
);
