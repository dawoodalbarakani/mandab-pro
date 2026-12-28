// PostgreSQL Drizzle schema; keep its logical contract aligned with sqlite.ts.
// Composite referenced keys use table-level unique constraints for PostgreSQL FK creation.
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const id = () => uuid('id').defaultRandom().primaryKey();
const createdAt = (name = 'created_at') =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const hospitals = pgTable('hospitals', {
  id: id(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const assetCategories = pgTable(
  'asset_categories',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    uniqueIndex('asset_categories_hospital_code_uq').on(t.hospitalId, t.code),
    unique('asset_categories_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const roles = pgTable('roles', {
  id: id(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  isSystem: boolean('is_system').notNull().default(true),
});

export const permissions = pgTable('permissions', {
  id: id(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('role_permissions_role_permission_uq').on(t.roleId, t.permissionId)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    scopeType: text('scope_type').notNull().default('hospital'),
    scopeId: uuid('scope_id'),
    assignedBy: uuid('assigned_by').references(() => profiles.id),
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

export const assetEvents = pgTable(
  'asset_events',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    assetId: uuid('asset_id').notNull(),
    eventType: text('event_type').notNull(),
    eventData: jsonb('event_data').notNull().default({}),
    actorId: uuid('actor_id').references(() => profiles.id),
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

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  displayName: text('display_name').notNull(),
  preferredLocale: text('preferred_locale').notNull().default('ar'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const departments = pgTable(
  'departments',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('departments_hospital_code_uq').on(t.hospitalId, t.code),
    unique('departments_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const locations = pgTable(
  'locations',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    departmentId: uuid('department_id'),
    parentId: uuid('parent_id'),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    locationType: text('location_type').notNull(),
    isActive: boolean('is_active').notNull().default(true),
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
    unique('locations_hospital_id_uq').on(t.hospitalId, t.id),
    check(
      'locations_type_check',
      sql`location_type in ('building','floor','room','store','other')`,
    ),
  ],
);

export const assets = pgTable(
  'assets',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    assetTag: text('asset_tag').notNull(),
    categoryId: uuid('category_id').notNull(),
    description: text('description').notNull(),
    manufacturer: text('manufacturer'),
    model: text('model'),
    serialNumber: text('serial_number'),
    acquisitionDate: text('acquisition_date'),
    acquisitionCostCents: bigint('acquisition_cost_cents', { mode: 'number' }),
    condition: text('condition').notNull(),
    status: text('status').notNull(),
    locationId: uuid('location_id').notNull(),
    qrLookupId: uuid('qr_lookup_id').defaultRandom().notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    updatedBy: uuid('updated_by').references(() => profiles.id, { onDelete: 'restrict' }),
    updatedAt: createdAt('updated_at'),
    currentCustodianUserId: uuid('current_custodian_user_id').references(() => profiles.id, {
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
    unique('assets_hospital_id_uq').on(t.hospitalId, t.id),
    uniqueIndex('assets_qr_lookup_id_uq').on(t.qrLookupId),
    check('assets_condition_check', sql`condition in ('new','good','fair','poor','unusable')`),
    check(
      'assets_status_check',
      sql`status in ('active','in_storage','under_maintenance','retired','disposed')`,
    ),
  ],
);

export const custodyAssignments = pgTable(
  'custody_assignments',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    assetId: uuid('asset_id').notNull(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    recipientDepartmentId: uuid('recipient_department_id'),
    status: text('status').notNull().default('pending_acknowledgment'),
    reason: text('reason').notNull(),
    issuedBy: uuid('issued_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    issuedAt: createdAt('issued_at'),
    acknowledgedBy: uuid('acknowledged_by').references(() => profiles.id, { onDelete: 'restrict' }),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    returnedBy: uuid('returned_by').references(() => profiles.id, { onDelete: 'restrict' }),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    returnReason: text('return_reason'),
    cancelledBy: uuid('cancelled_by').references(() => profiles.id, { onDelete: 'restrict' }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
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

export const itemCategories = pgTable(
  'item_categories',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('item_categories_hospital_code_uq').on(t.hospitalId, t.code),
    unique('item_categories_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const stockItems = pgTable(
  'stock_items',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    sku: text('sku').notNull(),
    categoryId: uuid('category_id').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    unitCode: text('unit_code').notNull(),
    reorderLevelMilli: bigint('reorder_level_milli', { mode: 'number' }).notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    updatedBy: uuid('updated_by').references(() => profiles.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    updatedAt: createdAt('updated_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.categoryId],
      foreignColumns: [itemCategories.hospitalId, itemCategories.id],
    }),
    uniqueIndex('stock_items_hospital_sku_uq').on(t.hospitalId, t.sku),
    unique('stock_items_hospital_id_uq').on(t.hospitalId, t.id),
    index('stock_items_hospital_category_idx').on(t.hospitalId, t.categoryId),
    check('stock_items_reorder_nonnegative', sql`reorder_level_milli >= 0`),
  ],
);

export const warehouses = pgTable(
  'warehouses',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    baseLocationId: uuid('base_location_id').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.baseLocationId],
      foreignColumns: [locations.hospitalId, locations.id],
    }),
    uniqueIndex('warehouses_hospital_code_uq').on(t.hospitalId, t.code),
    unique('warehouses_hospital_id_uq').on(t.hospitalId, t.id),
  ],
);

export const storageLocations = pgTable(
  'storage_locations',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    warehouseId: uuid('warehouse_id').notNull(),
    parentId: uuid('parent_id'),
    code: text('code').notNull(),
    nameAr: text('name_ar').notNull(),
    nameEn: text('name_en').notNull(),
    locationType: text('location_type').notNull(),
    isActive: boolean('is_active').notNull().default(true),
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
    unique('storage_locations_hospital_warehouse_id_uq').on(t.hospitalId, t.warehouseId, t.id),
    unique('storage_locations_hospital_id_uq').on(t.hospitalId, t.id),
    check(
      'storage_locations_type_check',
      sql`location_type in ('store','room','shelf','bin','other')`,
    ),
  ],
);

export const stockBatches = pgTable(
  'stock_batches',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    itemId: uuid('item_id').notNull(),
    batchNumber: text('batch_number').notNull(),
    manufacturedOn: text('manufactured_on'),
    expiresOn: text('expires_on'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.hospitalId, t.itemId],
      foreignColumns: [stockItems.hospitalId, stockItems.id],
    }),
    uniqueIndex('stock_batches_hospital_item_batch_uq').on(t.hospitalId, t.itemId, t.batchNumber),
    unique('stock_batches_hospital_item_id_uq').on(t.hospitalId, t.itemId, t.id),
    check(
      'stock_batches_date_check',
      sql`manufactured_on is null or expires_on is null or expires_on >= manufactured_on`,
    ),
  ],
);

export const stockBalances = pgTable(
  'stock_balances',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    itemId: uuid('item_id').notNull(),
    storageLocationId: uuid('storage_location_id').notNull(),
    batchId: uuid('batch_id'),
    quantityMilli: bigint('quantity_milli', { mode: 'number' }).notNull().default(0),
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

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: id(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    movementType: text('movement_type').notNull(),
    sourceLocationId: uuid('source_location_id'),
    destinationLocationId: uuid('destination_location_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    reference: text('reference'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('posted'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    postedAt: createdAt('posted_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('stock_movements_hospital_idempotency_uq').on(t.hospitalId, t.idempotencyKey),
    unique('stock_movements_hospital_id_uq').on(t.hospitalId, t.id),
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

export const stockMovementLines = pgTable(
  'stock_movement_lines',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    movementId: uuid('movement_id').notNull(),
    lineNumber: integer('line_number').notNull(),
    itemId: uuid('item_id').notNull(),
    batchId: uuid('batch_id'),
    quantityMilli: bigint('quantity_milli', { mode: 'number' }).notNull(),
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

export const stockReorderRules = pgTable(
  'stock_reorder_rules',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    itemId: uuid('item_id').notNull(),
    warehouseId: uuid('warehouse_id').notNull(),
    minimumQuantityMilli: bigint('minimum_quantity_milli', { mode: 'number' }).notNull().default(0),
    targetQuantityMilli: bigint('target_quantity_milli', { mode: 'number' }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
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

export const auditSessions = pgTable(
  'audit_sessions',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    warehouseId: uuid('warehouse_id').notNull(),
    storageLocationId: uuid('storage_location_id'),
    title: text('title').notNull(),
    status: text('status').notNull().default('open'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    openedAt: createdAt('opened_at'),
    submittedBy: uuid('submitted_by').references(() => profiles.id, { onDelete: 'restrict' }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    completedBy: uuid('completed_by').references(() => profiles.id, { onDelete: 'restrict' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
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
    unique('audit_sessions_hospital_id_uq').on(t.hospitalId, t.id),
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

export const auditCountLines = pgTable(
  'audit_count_lines',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    sessionId: uuid('session_id').notNull(),
    itemId: uuid('item_id').notNull(),
    batchId: uuid('batch_id'),
    expectedLocationId: uuid('expected_location_id').notNull(),
    expectedQuantityMilli: bigint('expected_quantity_milli', { mode: 'number' }).notNull(),
    countedQuantityMilli: bigint('counted_quantity_milli', { mode: 'number' }),
    observedLocationId: uuid('observed_location_id'),
    scannedIdentifier: text('scanned_identifier'),
    notes: text('notes'),
    countedBy: uuid('counted_by').references(() => profiles.id, { onDelete: 'restrict' }),
    countedAt: timestamp('counted_at', { withTimezone: true }),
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
    unique('audit_count_lines_hospital_id_uq').on(t.hospitalId, t.id),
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

export const auditDispositions = pgTable(
  'audit_dispositions',
  {
    id: id(),
    hospitalId: uuid('hospital_id').notNull(),
    sessionId: uuid('session_id').notNull(),
    lineId: uuid('line_id').notNull(),
    decision: text('decision').notNull(),
    reason: text('reason').notNull(),
    approvedBy: uuid('approved_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    approvedAt: createdAt('approved_at'),
    quantityMovementId: uuid('quantity_movement_id'),
    locationMovementId: uuid('location_movement_id'),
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

export * from './legacy-postgres';
