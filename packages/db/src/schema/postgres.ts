import { pgTable, text, timestamp, uuid, boolean } from 'drizzle-orm/pg-core';

const id = () => uuid('id').defaultRandom().primaryKey();
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const hospitals = pgTable('hospitals', {
  id: id(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const departments = pgTable('departments', {
  id: id(),
  hospitalId: uuid('hospital_id')
    .notNull()
    .references(() => hospitals.id, { onDelete: 'restrict' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const locations = pgTable('locations', {
  id: id(),
  hospitalId: uuid('hospital_id')
    .notNull()
    .references(() => hospitals.id, { onDelete: 'restrict' }),
  departmentId: uuid('department_id').references(() => departments.id, {
    onDelete: 'restrict',
  }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const assets = pgTable('assets', {
  id: id(),
  hospitalId: uuid('hospital_id')
    .notNull()
    .references(() => hospitals.id, { onDelete: 'restrict' }),
  assetTag: text('asset_tag').notNull(),
  description: text('description').notNull(),
  serialNumber: text('serial_number'),
  status: text('status').notNull().default('active'),
  locationId: uuid('location_id').references(() => locations.id, {
    onDelete: 'restrict',
  }),
  createdAt: createdAt(),
});

export const custodyAssignments = pgTable('custody_assignments', {
  id: id(),
  hospitalId: uuid('hospital_id')
    .notNull()
    .references(() => hospitals.id, { onDelete: 'restrict' }),
  assetId: uuid('asset_id')
    .notNull()
    .references(() => assets.id, { onDelete: 'restrict' }),
  recipientUserId: uuid('recipient_user_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'restrict' }),
  status: text('status').notNull().default('pending_acknowledgment'),
  reason: text('reason').notNull(),
  issuedAt: createdAt(),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  returnedAt: timestamp('returned_at', { withTimezone: true }),
});
