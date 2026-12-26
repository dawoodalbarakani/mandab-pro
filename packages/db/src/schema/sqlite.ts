import { randomUUID } from 'node:crypto';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey().$defaultFn(randomUUID);
const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());

export const hospitals = sqliteTable('hospitals', {
  id: id(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
});

export const profiles = sqliteTable('profiles', {
  id: id(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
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
    name: text('name').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('departments_hospital_code_uq').on(
      table.hospitalId,
      table.code,
    ),
  ],
);

export const locations = sqliteTable(
  'locations',
  {
    id: id(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    departmentId: text('department_id').references(() => departments.id, {
      onDelete: 'restrict',
    }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('locations_hospital_code_uq').on(
      table.hospitalId,
      table.code,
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
    description: text('description').notNull(),
    serialNumber: text('serial_number'),
    status: text('status').notNull().default('active'),
    locationId: text('location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('assets_hospital_asset_tag_uq').on(
      table.hospitalId,
      table.assetTag,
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
    assetId: text('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    recipientUserId: text('recipient_user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('pending_acknowledgment'),
    reason: text('reason').notNull(),
    issuedAt: integer('issued_at', { mode: 'timestamp_ms' })
      .notNull()
      .$defaultFn(() => new Date()),
    acknowledgedAt: integer('acknowledged_at', { mode: 'timestamp_ms' }),
    returnedAt: integer('returned_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('custody_hospital_asset_id_uq').on(
      table.hospitalId,
      table.assetId,
      table.id,
    ),
  ],
);
