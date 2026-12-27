import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey().$defaultFn(randomUUID);
const createdAt = (name = 'created_at') =>
  integer(name, { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());

export const hospitals = sqliteTable('hospitals', {
  id: id(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
});

export const assetCategories = sqliteTable(
  'asset_categories',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [
    uniqueIndex('asset_categories_hospital_code_uq').on(t.hospitalId, t.code),
    uniqueIndex('asset_categories_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const roles = sqliteTable('roles', {
  id: id(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  isSystem: integer('is_system', { mode: 'boolean' }).notNull().default(true),
});

export const permissions = sqliteTable('permissions', {
  id: id(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
});

export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: text('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('role_permissions_role_permission_uq').on(t.roleId, t.permissionId)],
);

export const userRoles = sqliteTable(
  'user_roles',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    scopeType: text('scope_type').notNull().default('hospital'),
    scopeId: text('scope_id'),
    assignedBy: text('assigned_by').references(() => profiles.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('user_roles_hospital_scope_uq')
      .on(t.hospitalId, t.userId, t.roleId)
      .where(sql`scope_type = 'hospital'`),
    uniqueIndex('user_roles_entity_scope_uq')
      .on(t.hospitalId, t.userId, t.roleId, t.scopeType, t.scopeId)
      .where(sql`scope_type <> 'hospital'`),
    index('user_roles_user_hospital_idx').on(t.userId, t.hospitalId),
    check(
      'user_roles_scope_check',
      sql`(scope_type = 'hospital' and scope_id is null) or (scope_type <> 'hospital' and scope_id is not null)`,
    ),
    check('user_roles_scope_type_check', sql`scope_type in ('hospital','department','location')`),
  ],
);

export const assetEvents = sqliteTable(
  'asset_events',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    assetId: text('asset_id').notNull(),
    eventType: text('event_type').notNull(),
    eventData: text('event_data').notNull().default('{}'),
    actorId: text('actor_id').references(() => profiles.id),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.assetId],
      foreignColumns: [assets.hospitalId, assets.id],
    }),
    index('asset_events_asset_created_idx').on(t.assetId, t.createdAt),
    check(
      'asset_events_type_check',
      sql`event_type in ('created','updated','status_changed','location_changed','condition_changed','custody_requested','custody_acknowledged','custody_returned','custody_cancelled')`,
    ),
  ],
);

export const profiles = sqliteTable('profiles', {
  id: id(),
  displayName: text('display_name').notNull(),
  preferredLocale: text('preferred_locale').notNull().default('ar'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
});

export const departments = sqliteTable(
  'departments',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('departments_hospital_code_uq').on(t.hospitalId, t.code),
    uniqueIndex('departments_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const locations = sqliteTable(
  'locations',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    departmentId: text('department_id'),
    parentId: text('parent_id'),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    locationType: text('location_type').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.departmentId],
      foreignColumns: [departments.hospitalId, departments.id],
    }),
    foreignKey({
      name: 'locations_hospital_parent_fk',
      columns: [t.hospitalId, t.parentId],
      foreignColumns: [t.hospitalId, t.id],
    }),

    uniqueIndex('locations_hospital_code_uq').on(t.hospitalId, t.code),
    uniqueIndex('locations_hospital_id_uq').on(t.hospitalId, t.id),
    check(
      'locations_type_check',
      sql`location_type in ('building','floor','room','store','other')`,
    ),
  ],
);

export const assets = sqliteTable(
  'assets',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    assetTag: text('asset_tag').notNull(),
    categoryId: text('category_id').notNull(),
    description: text('description').notNull(),
    manufacturer: text('manufacturer'),
    model: text('model'),
    serialNumber: text('serial_number'),
    acquisitionDate: text('acquisition_date'),
    acquisitionCostCents: integer('acquisition_cost_cents'),
    condition: text('condition').notNull(),
    status: text('status').notNull(),
    locationId: text('location_id').notNull(),
    qrLookupId: text('qr_lookup_id').notNull().$defaultFn(randomUUID),
    createdBy: text('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    updatedBy: text('updated_by').references(() => profiles.id, { onDelete: 'restrict' }),
    updatedAt: createdAt('updated_at'),
    currentCustodianUserId: text('current_custodian_user_id').references(() => profiles.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.categoryId],
      foreignColumns: [assetCategories.hospitalId, assetCategories.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.locationId],
      foreignColumns: [locations.hospitalId, locations.id],
    }),
    uniqueIndex('assets_hospital_asset_tag_uq').on(t.hospitalId, t.assetTag),
    uniqueIndex('assets_hospital_id_uq').on(t.hospitalId, t.id),
    uniqueIndex('assets_qr_lookup_id_uq').on(t.qrLookupId),
    check('assets_condition_check', sql`condition in ('new','good','fair','poor','unusable')`),
    check(
      'assets_status_check',
      sql`status in ('active','in_storage','under_maintenance','retired','disposed')`,
    ),
  ],
);

export const custodyAssignments = sqliteTable(
  'custody_assignments',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    assetId: text('asset_id').notNull(),
    recipientUserId: text('recipient_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    recipientDepartmentId: text('recipient_department_id'),
    status: text('status').notNull().default('pending_acknowledgment'),
    reason: text('reason').notNull(),
    issuedBy: text('issued_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    issuedAt: createdAt('issued_at'),
    acknowledgedBy: text('acknowledged_by').references(() => profiles.id, { onDelete: 'restrict' }),
    acknowledgedAt: integer('acknowledged_at', { mode: 'timestamp_ms' }),
    returnedBy: text('returned_by').references(() => profiles.id, { onDelete: 'restrict' }),
    returnedAt: integer('returned_at', { mode: 'timestamp_ms' }),
    returnReason: text('return_reason'),
    cancelledBy: text('cancelled_by').references(() => profiles.id, { onDelete: 'restrict' }),
    cancelledAt: integer('cancelled_at', { mode: 'timestamp_ms' }),
    cancelReason: text('cancel_reason'),
    createdAt: createdAt(),
    updatedAt: createdAt('updated_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.assetId],
      foreignColumns: [assets.hospitalId, assets.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.recipientDepartmentId],
      foreignColumns: [departments.hospitalId, departments.id],
    }),
    uniqueIndex('custody_one_pending_per_asset')
      .on(t.hospitalId, t.assetId)
      .where(sql`status = 'pending_acknowledgment'`),
    uniqueIndex('custody_one_active_per_asset')
      .on(t.hospitalId, t.assetId)
      .where(sql`status = 'active'`),
    index('custody_recipient_status_idx').on(
      t.hospitalId,
      t.recipientUserId,
      t.status,
      t.createdAt,
    ),
    index('custody_asset_history_idx').on(t.hospitalId, t.assetId, t.createdAt),
    check(
      'custody_status_check',
      sql`status in ('pending_acknowledgment','active','superseded','returned','cancelled')`,
    ),
    check('custody_reason_check', sql`length(trim(reason)) between 1 and 500`),
    check(
      'custody_acknowledgment_state_check',
      sql`(status in ('pending_acknowledgment','cancelled') and acknowledged_by is null and acknowledged_at is null) or (status in ('active','superseded','returned') and acknowledged_by is not null and acknowledged_at is not null)`,
    ),
    check('custody_returned_at_check', sql`(status = 'returned') = (returned_at is not null)`),
    check('custody_return_reason_check', sql`(status = 'returned') = (return_reason is not null)`),
    check('custody_cancelled_at_check', sql`(status = 'cancelled') = (cancelled_at is not null)`),
    check('custody_cancel_reason_check', sql`(status = 'cancelled') = (cancel_reason is not null)`),
  ],
);

export const itemCategories = sqliteTable(
  'item_categories',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('item_categories_hospital_code_uq').on(t.hospitalId, t.code),
    uniqueIndex('item_categories_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const stockItems = sqliteTable(
  'stock_items',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    sku: text('sku').notNull(),
    categoryId: text('category_id').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    unitCode: text('unit_code').notNull(),
    reorderLevelMilli: integer('reorder_level_milli').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdBy: text('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    updatedBy: text('updated_by').references(() => profiles.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    updatedAt: createdAt('updated_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.categoryId],
      foreignColumns: [itemCategories.hospitalId, itemCategories.id],
    }),
    uniqueIndex('stock_items_hospital_sku_uq').on(t.hospitalId, t.sku),
    uniqueIndex('stock_items_hospital_id_uq').on(t.hospitalId, t.id),
    index('stock_items_hospital_category_idx').on(t.hospitalId, t.categoryId),
    check('stock_items_reorder_nonnegative', sql`reorder_level_milli >= 0`),
  ],
);

export const warehouses = sqliteTable(
  'warehouses',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    baseLocationId: text('base_location_id').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.baseLocationId],
      foreignColumns: [locations.hospitalId, locations.id],
    }),
    uniqueIndex('warehouses_hospital_code_uq').on(t.hospitalId, t.code),
    uniqueIndex('warehouses_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const storageLocations = sqliteTable(
  'storage_locations',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    parentId: text('parent_id'),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    locationType: text('location_type').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.warehouseId],
      foreignColumns: [warehouses.hospitalId, warehouses.id],
    }),
    foreignKey({
      name: 'storage_locations_hospital_warehouse_parent_fk',
      columns: [t.hospitalId, t.warehouseId, t.parentId],
      foreignColumns: [t.hospitalId, t.warehouseId, t.id],
    }),

    uniqueIndex('storage_locations_hospital_warehouse_code_uq').on(
      t.hospitalId,
      t.warehouseId,
      t.code,
    ),
    uniqueIndex('storage_locations_hospital_warehouse_id_uq').on(t.hospitalId, t.warehouseId, t.id),
    uniqueIndex('storage_locations_hospital_id_uq').on(t.hospitalId, t.id),
    check(
      'storage_locations_type_check',
      sql`location_type in ('store','room','shelf','bin','other')`,
    ),
  ],
);

export const stockBatches = sqliteTable(
  'stock_batches',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    itemId: text('item_id').notNull(),
    batchNumber: text('batch_number').notNull(),
    manufacturedOn: text('manufactured_on'),
    expiresOn: text('expires_on'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    uniqueIndex('stock_batches_hospital_item_batch_uq').on(t.hospitalId, t.itemId, t.batchNumber),
    uniqueIndex('stock_batches_hospital_item_id_uq').on(t.hospitalId, t.itemId, t.id),
    check(
      'stock_batches_date_check',
      sql`manufactured_on is null or expires_on is null or expires_on >= manufactured_on`,
    ),
  ],
);

export const stockBalances = sqliteTable(
  'stock_balances',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    itemId: text('item_id').notNull(),
    storageLocationId: text('storage_location_id').notNull(),
    batchId: text('batch_id'),
    quantityMilli: integer('quantity_milli').notNull().default(0),
    updatedAt: createdAt('updated_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.storageLocationId],
      foreignColumns: [storageLocations.hospitalId, storageLocations.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.itemId, t.batchId],
      foreignColumns: [stockBatches.hospitalId, stockBatches.itemId, stockBatches.id],
    }),
    uniqueIndex('stock_balances_no_batch_uq')
      .on(t.hospitalId, t.itemId, t.storageLocationId)
      .where(sql`batch_id is null`),
    uniqueIndex('stock_balances_with_batch_uq')
      .on(t.hospitalId, t.itemId, t.storageLocationId, t.batchId)
      .where(sql`batch_id is not null`),
    index('stock_balances_item_location_idx').on(t.hospitalId, t.itemId, t.storageLocationId),
    check('stock_balances_nonnegative', sql`quantity_milli >= 0`),
  ],
);

export const stockMovements = sqliteTable(
  'stock_movements',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    movementType: text('movement_type').notNull(),
    sourceLocationId: text('source_location_id'),
    destinationLocationId: text('destination_location_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    reference: text('reference'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('posted'),
    createdBy: text('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    postedAt: createdAt('posted_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('stock_movements_hospital_idempotency_uq').on(t.hospitalId, t.idempotencyKey),
    uniqueIndex('stock_movements_hospital_id_uq').on(t.hospitalId, t.id),
    foreignKey({
      columns: [t.hospitalId, t.sourceLocationId],
      foreignColumns: [storageLocations.hospitalId, storageLocations.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.destinationLocationId],
      foreignColumns: [storageLocations.hospitalId, storageLocations.id],
    }),
    index('stock_movements_hospital_posted_idx').on(t.hospitalId, t.postedAt),
    check(
      'stock_movements_type_check',
      sql`movement_type in ('receipt','issue','transfer','adjustment','return')`,
    ),
    check('stock_movements_status_check', sql`status = 'posted'`),
    check(
      'stock_movements_locations_check',
      sql`(movement_type in ('receipt','return','adjustment') and source_location_id is null and destination_location_id is not null) or (movement_type = 'issue' and source_location_id is not null and destination_location_id is null) or (movement_type = 'transfer' and source_location_id is not null and destination_location_id is not null and source_location_id <> destination_location_id)`,
    ),
  ],
);

export const stockMovementLines = sqliteTable(
  'stock_movement_lines',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    movementId: text('movement_id').notNull(),
    lineNumber: integer('line_number').notNull(),
    itemId: text('item_id').notNull(),
    batchId: text('batch_id'),
    quantityMilli: integer('quantity_milli').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.movementId],
      foreignColumns: [stockMovements.hospitalId, stockMovements.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.itemId, t.batchId],
      foreignColumns: [stockBatches.hospitalId, stockBatches.itemId, stockBatches.id],
    }),
    uniqueIndex('stock_movement_lines_number_uq').on(t.hospitalId, t.movementId, t.lineNumber),
    uniqueIndex('stock_movement_lines_no_batch_uq')
      .on(t.hospitalId, t.movementId, t.itemId)
      .where(sql`batch_id is null`),
    uniqueIndex('stock_movement_lines_with_batch_uq')
      .on(t.hospitalId, t.movementId, t.itemId, t.batchId)
      .where(sql`batch_id is not null`),
    check('stock_movement_lines_quantity_positive', sql`quantity_milli > 0`),
  ],
);

export const stockReorderRules = sqliteTable(
  'stock_reorder_rules',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    itemId: text('item_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    minimumQuantityMilli: integer('minimum_quantity_milli').notNull().default(0),
    targetQuantityMilli: integer('target_quantity_milli').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: createdAt('updated_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.warehouseId],
      foreignColumns: [warehouses.hospitalId, warehouses.id],
    }),
    uniqueIndex('stock_reorder_rules_item_warehouse_uq').on(t.hospitalId, t.itemId, t.warehouseId),
    check(
      'stock_reorder_rules_bounds_check',
      sql`minimum_quantity_milli >= 0 and target_quantity_milli >= minimum_quantity_milli`,
    ),
  ],
);

export const auditSessions = sqliteTable(
  'audit_sessions',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    storageLocationId: text('storage_location_id'),
    title: text('title').notNull(),
    status: text('status').notNull().default('open'),
    createdBy: text('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    openedAt: createdAt('opened_at'),
    submittedBy: text('submitted_by').references(() => profiles.id, { onDelete: 'restrict' }),
    submittedAt: integer('submitted_at', { mode: 'timestamp_ms' }),
    completedBy: text('completed_by').references(() => profiles.id, { onDelete: 'restrict' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.warehouseId],
      foreignColumns: [warehouses.hospitalId, warehouses.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.warehouseId, t.storageLocationId],
      foreignColumns: [
        storageLocations.hospitalId,
        storageLocations.warehouseId,
        storageLocations.id,
      ],
    }),
    uniqueIndex('audit_sessions_hospital_id_uq').on(t.hospitalId, t.id),
    index('audit_sessions_warehouse_status_idx').on(
      t.hospitalId,
      t.warehouseId,
      t.status,
      t.createdAt,
    ),
    check(
      'audit_sessions_status_check',
      sql`status in ('open','submitted','completed','cancelled')`,
    ),
    check('audit_sessions_title_check', sql`length(trim(title)) between 1 and 160`),
    check(
      'audit_sessions_submitted_check',
      sql`(status in ('submitted','completed')) = (submitted_at is not null)`,
    ),
    check(
      'audit_sessions_completed_check',
      sql`(status = 'completed') = (completed_at is not null)`,
    ),
  ],
);

export const auditCountLines = sqliteTable(
  'audit_count_lines',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    sessionId: text('session_id').notNull(),
    itemId: text('item_id').notNull(),
    batchId: text('batch_id'),
    expectedLocationId: text('expected_location_id').notNull(),
    expectedQuantityMilli: integer('expected_quantity_milli').notNull(),
    countedQuantityMilli: integer('counted_quantity_milli'),
    observedLocationId: text('observed_location_id'),
    scannedIdentifier: text('scanned_identifier'),
    notes: text('notes'),
    countedBy: text('counted_by').references(() => profiles.id, { onDelete: 'restrict' }),
    countedAt: integer('counted_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.sessionId],
      foreignColumns: [auditSessions.hospitalId, auditSessions.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.itemId, t.batchId],
      foreignColumns: [stockBatches.hospitalId, stockBatches.itemId, stockBatches.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.expectedLocationId],
      foreignColumns: [storageLocations.hospitalId, storageLocations.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.observedLocationId],
      foreignColumns: [storageLocations.hospitalId, storageLocations.id],
    }),
    uniqueIndex('audit_count_lines_hospital_id_uq').on(t.hospitalId, t.id),
    uniqueIndex('audit_count_lines_session_item_no_batch_uq')
      .on(t.hospitalId, t.sessionId, t.itemId)
      .where(sql`batch_id is null`),
    uniqueIndex('audit_count_lines_session_item_batch_uq')
      .on(t.hospitalId, t.sessionId, t.itemId, t.batchId)
      .where(sql`batch_id is not null`),
    index('audit_count_lines_session_idx').on(t.hospitalId, t.sessionId, t.itemId),
    check(
      'audit_count_lines_quantity_check',
      sql`expected_quantity_milli >= 0 and (counted_quantity_milli is null or counted_quantity_milli >= 0)`,
    ),
    check(
      'audit_count_lines_counted_by_check',
      sql`(counted_quantity_milli is null and counted_by is null and counted_at is null) or (counted_quantity_milli is not null and counted_by is not null and counted_at is not null)`,
    ),
    check('audit_count_lines_notes_check', sql`notes is null or length(notes) <= 500`),
  ],
);

export const auditDispositions = sqliteTable(
  'audit_dispositions',
  {
    id: id(),
    hospitalId: text('hospital_id').notNull(),
    sessionId: text('session_id').notNull(),
    lineId: text('line_id').notNull(),
    decision: text('decision').notNull(),
    reason: text('reason').notNull(),
    approvedBy: text('approved_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    approvedAt: createdAt('approved_at'),
    quantityMovementId: text('quantity_movement_id'),
    locationMovementId: text('location_movement_id'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.sessionId],
      foreignColumns: [auditSessions.hospitalId, auditSessions.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.lineId],
      foreignColumns: [auditCountLines.hospitalId, auditCountLines.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.quantityMovementId],
      foreignColumns: [stockMovements.hospitalId, stockMovements.id],
    }),
    foreignKey({
      columns: [t.hospitalId, t.locationMovementId],
      foreignColumns: [stockMovements.hospitalId, stockMovements.id],
    }),
    uniqueIndex('audit_dispositions_hospital_line_uq').on(t.hospitalId, t.lineId),
    index('audit_dispositions_session_idx').on(t.hospitalId, t.sessionId, t.approvedAt),
    check(
      'audit_dispositions_decision_check',
      sql`decision in ('accept','reconcile','investigate')`,
    ),
    check('audit_dispositions_reason_check', sql`length(trim(reason)) between 1 and 500`),
  ],
);
