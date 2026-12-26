import { randomUUID } from 'node:crypto';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey().$defaultFn(randomUUID);
const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' }).notNull();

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

export const departments = sqliteTable('departments', {
  id: id(),
  hospitalId: text('hospital_id')
    .notNull()
    .references(() => hospitals.id, { onDelete: 'restrict' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
});

export const locations = sqliteTable('locations', {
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
});

export const assets = sqliteTable('assets', {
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
});

export const custodyAssignments = sqliteTable('custody_assignments', {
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
  issuedAt: createdAt(),
  acknowledgedAt: integer('acknowledged_at', { mode: 'timestamp_ms' }),
  returnedAt: integer('returned_at', { mode: 'timestamp_ms' }),
});
