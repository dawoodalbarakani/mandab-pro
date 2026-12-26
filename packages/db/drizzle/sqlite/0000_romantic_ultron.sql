CREATE TABLE `asset_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `asset_categories_hospital_code_uq` ON `asset_categories` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `asset_categories_hospital_id_uq` ON `asset_categories` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `asset_events` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`event_type` text NOT NULL,
	`event_data` text DEFAULT '{}' NOT NULL,
	`actor_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`asset_id`) REFERENCES `assets`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "asset_events_type_check" CHECK(event_type in ('created','updated','status_changed','location_changed','condition_changed','custody_requested','custody_acknowledged','custody_returned','custody_cancelled'))
);
--> statement-breakpoint
CREATE INDEX `asset_events_asset_created_idx` ON `asset_events` (`asset_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`asset_tag` text NOT NULL,
	`category_id` text NOT NULL,
	`description` text NOT NULL,
	`manufacturer` text,
	`model` text,
	`serial_number` text,
	`acquisition_date` text,
	`acquisition_cost_cents` integer,
	`condition` text NOT NULL,
	`status` text NOT NULL,
	`location_id` text NOT NULL,
	`qr_lookup_id` text NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	`current_custodian_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`current_custodian_user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`category_id`) REFERENCES `asset_categories`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`location_id`) REFERENCES `locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "assets_condition_check" CHECK(condition in ('new','good','fair','poor','unusable')),
	CONSTRAINT "assets_status_check" CHECK(status in ('active','in_storage','under_maintenance','retired','disposed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assets_hospital_asset_tag_uq` ON `assets` (`hospital_id`,`asset_tag`);--> statement-breakpoint
CREATE UNIQUE INDEX `assets_hospital_id_uq` ON `assets` (`hospital_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `assets_qr_lookup_id_uq` ON `assets` (`qr_lookup_id`);--> statement-breakpoint
CREATE TABLE `audit_count_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`session_id` text NOT NULL,
	`item_id` text NOT NULL,
	`batch_id` text,
	`expected_location_id` text NOT NULL,
	`expected_quantity_milli` integer NOT NULL,
	`counted_quantity_milli` integer,
	`observed_location_id` text,
	`scanned_identifier` text,
	`notes` text,
	`counted_by` text,
	`counted_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`counted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`session_id`) REFERENCES `audit_sessions`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`item_id`) REFERENCES `stock_items`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`item_id`,`batch_id`) REFERENCES `stock_batches`(`hospital_id`,`item_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`expected_location_id`) REFERENCES `storage_locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`observed_location_id`) REFERENCES `storage_locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "audit_count_lines_quantity_check" CHECK(expected_quantity_milli >= 0 and (counted_quantity_milli is null or counted_quantity_milli >= 0)),
	CONSTRAINT "audit_count_lines_counted_by_check" CHECK((counted_quantity_milli is null and counted_by is null and counted_at is null) or (counted_quantity_milli is not null and counted_by is not null and counted_at is not null)),
	CONSTRAINT "audit_count_lines_notes_check" CHECK(notes is null or length(notes) <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_count_lines_hospital_id_uq` ON `audit_count_lines` (`hospital_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `audit_count_lines_session_item_no_batch_uq` ON `audit_count_lines` (`hospital_id`,`session_id`,`item_id`) WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX `audit_count_lines_session_item_batch_uq` ON `audit_count_lines` (`hospital_id`,`session_id`,`item_id`,`batch_id`) WHERE batch_id is not null;--> statement-breakpoint
CREATE INDEX `audit_count_lines_session_idx` ON `audit_count_lines` (`hospital_id`,`session_id`,`item_id`);--> statement-breakpoint
CREATE TABLE `audit_dispositions` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`session_id` text NOT NULL,
	`line_id` text NOT NULL,
	`decision` text NOT NULL,
	`reason` text NOT NULL,
	`approved_by` text NOT NULL,
	`approved_at` integer NOT NULL,
	`quantity_movement_id` text,
	`location_movement_id` text,
	FOREIGN KEY (`approved_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`session_id`) REFERENCES `audit_sessions`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`line_id`) REFERENCES `audit_count_lines`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`quantity_movement_id`) REFERENCES `stock_movements`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`location_movement_id`) REFERENCES `stock_movements`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "audit_dispositions_decision_check" CHECK(decision in ('accept','reconcile','investigate')),
	CONSTRAINT "audit_dispositions_reason_check" CHECK(length(trim(reason)) between 1 and 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_dispositions_hospital_line_uq` ON `audit_dispositions` (`hospital_id`,`line_id`);--> statement-breakpoint
CREATE INDEX `audit_dispositions_session_idx` ON `audit_dispositions` (`hospital_id`,`session_id`,`approved_at`);--> statement-breakpoint
CREATE TABLE `audit_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`storage_location_id` text,
	`title` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`opened_at` integer NOT NULL,
	`submitted_by` text,
	`submitted_at` integer,
	`completed_by` text,
	`completed_at` integer,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`submitted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`completed_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`warehouse_id`) REFERENCES `warehouses`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`warehouse_id`,`storage_location_id`) REFERENCES `storage_locations`(`hospital_id`,`warehouse_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "audit_sessions_status_check" CHECK(status in ('open','submitted','completed','cancelled')),
	CONSTRAINT "audit_sessions_title_check" CHECK(length(trim(title)) between 1 and 160),
	CONSTRAINT "audit_sessions_submitted_check" CHECK((status in ('submitted','completed')) = (submitted_at is not null)),
	CONSTRAINT "audit_sessions_completed_check" CHECK((status = 'completed') = (completed_at is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_sessions_hospital_id_uq` ON `audit_sessions` (`hospital_id`,`id`);--> statement-breakpoint
CREATE INDEX `audit_sessions_warehouse_status_idx` ON `audit_sessions` (`hospital_id`,`warehouse_id`,`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `custody_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`recipient_user_id` text NOT NULL,
	`recipient_department_id` text,
	`status` text DEFAULT 'pending_acknowledgment' NOT NULL,
	`reason` text NOT NULL,
	`issued_by` text NOT NULL,
	`issued_at` integer NOT NULL,
	`acknowledged_by` text,
	`acknowledged_at` integer,
	`returned_by` text,
	`returned_at` integer,
	`return_reason` text,
	`cancelled_by` text,
	`cancelled_at` integer,
	`cancel_reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`issued_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`acknowledged_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`returned_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`cancelled_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`asset_id`) REFERENCES `assets`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`recipient_department_id`) REFERENCES `departments`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "custody_status_check" CHECK(status in ('pending_acknowledgment','active','superseded','returned','cancelled')),
	CONSTRAINT "custody_reason_check" CHECK(length(trim(reason)) between 1 and 500),
	CONSTRAINT "custody_acknowledgment_state_check" CHECK((status in ('pending_acknowledgment','cancelled') and acknowledged_by is null and acknowledged_at is null) or (status in ('active','superseded','returned') and acknowledged_by is not null and acknowledged_at is not null)),
	CONSTRAINT "custody_returned_at_check" CHECK((status = 'returned') = (returned_at is not null)),
	CONSTRAINT "custody_return_reason_check" CHECK((status = 'returned') = (return_reason is not null)),
	CONSTRAINT "custody_cancelled_at_check" CHECK((status = 'cancelled') = (cancelled_at is not null)),
	CONSTRAINT "custody_cancel_reason_check" CHECK((status = 'cancelled') = (cancel_reason is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custody_one_pending_per_asset` ON `custody_assignments` (`hospital_id`,`asset_id`) WHERE status = 'pending_acknowledgment';--> statement-breakpoint
CREATE UNIQUE INDEX `custody_one_active_per_asset` ON `custody_assignments` (`hospital_id`,`asset_id`) WHERE status = 'active';--> statement-breakpoint
CREATE INDEX `custody_recipient_status_idx` ON `custody_assignments` (`hospital_id`,`recipient_user_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `custody_asset_history_idx` ON `custody_assignments` (`hospital_id`,`asset_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `departments` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `departments_hospital_code_uq` ON `departments` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `departments_hospital_id_uq` ON `departments` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `hospitals` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hospitals_code_unique` ON `hospitals` (`code`);--> statement-breakpoint
CREATE TABLE `item_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_categories_hospital_code_uq` ON `item_categories` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `item_categories_hospital_id_uq` ON `item_categories` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`department_id` text,
	`parent_id` text,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`location_type` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`department_id`) REFERENCES `departments`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`parent_id`) REFERENCES `locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "locations_type_check" CHECK(location_type in ('building','floor','room','store','other'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `locations_hospital_code_uq` ON `locations` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `locations_hospital_id_uq` ON `locations` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`description` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `permissions_code_unique` ON `permissions` (`code`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`preferred_locale` text DEFAULT 'ar' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` text NOT NULL,
	`permission_id` text NOT NULL,
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_permissions_role_permission_uq` ON `role_permissions` (`role_id`,`permission_id`);--> statement-breakpoint
CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`is_system` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roles_code_unique` ON `roles` (`code`);--> statement-breakpoint
CREATE TABLE `stock_balances` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`item_id` text NOT NULL,
	`storage_location_id` text NOT NULL,
	`batch_id` text,
	`quantity_milli` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`,`item_id`) REFERENCES `stock_items`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`storage_location_id`) REFERENCES `storage_locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`item_id`,`batch_id`) REFERENCES `stock_batches`(`hospital_id`,`item_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_balances_nonnegative" CHECK(quantity_milli >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_balances_no_batch_uq` ON `stock_balances` (`hospital_id`,`item_id`,`storage_location_id`) WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX `stock_balances_with_batch_uq` ON `stock_balances` (`hospital_id`,`item_id`,`storage_location_id`,`batch_id`) WHERE batch_id is not null;--> statement-breakpoint
CREATE INDEX `stock_balances_item_location_idx` ON `stock_balances` (`hospital_id`,`item_id`,`storage_location_id`);--> statement-breakpoint
CREATE TABLE `stock_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`item_id` text NOT NULL,
	`batch_number` text NOT NULL,
	`manufactured_on` text,
	`expires_on` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`,`item_id`) REFERENCES `stock_items`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_batches_date_check" CHECK(manufactured_on is null or expires_on is null or expires_on >= manufactured_on)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_batches_hospital_item_batch_uq` ON `stock_batches` (`hospital_id`,`item_id`,`batch_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `stock_batches_hospital_item_id_uq` ON `stock_batches` (`hospital_id`,`item_id`,`id`);--> statement-breakpoint
CREATE TABLE `stock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`sku` text NOT NULL,
	`category_id` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`unit_code` text NOT NULL,
	`reorder_level_milli` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`category_id`) REFERENCES `item_categories`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_items_reorder_nonnegative" CHECK(reorder_level_milli >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_items_hospital_sku_uq` ON `stock_items` (`hospital_id`,`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `stock_items_hospital_id_uq` ON `stock_items` (`hospital_id`,`id`);--> statement-breakpoint
CREATE INDEX `stock_items_hospital_category_idx` ON `stock_items` (`hospital_id`,`category_id`);--> statement-breakpoint
CREATE TABLE `stock_movement_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`movement_id` text NOT NULL,
	`line_number` integer NOT NULL,
	`item_id` text NOT NULL,
	`batch_id` text,
	`quantity_milli` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`,`movement_id`) REFERENCES `stock_movements`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`item_id`) REFERENCES `stock_items`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`item_id`,`batch_id`) REFERENCES `stock_batches`(`hospital_id`,`item_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_movement_lines_quantity_positive" CHECK(quantity_milli > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movement_lines_number_uq` ON `stock_movement_lines` (`hospital_id`,`movement_id`,`line_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movement_lines_no_batch_uq` ON `stock_movement_lines` (`hospital_id`,`movement_id`,`item_id`) WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movement_lines_with_batch_uq` ON `stock_movement_lines` (`hospital_id`,`movement_id`,`item_id`,`batch_id`) WHERE batch_id is not null;--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`movement_type` text NOT NULL,
	`source_location_id` text,
	`destination_location_id` text,
	`idempotency_key` text NOT NULL,
	`request_hash` text NOT NULL,
	`reference` text,
	`reason` text NOT NULL,
	`status` text DEFAULT 'posted' NOT NULL,
	`created_by` text NOT NULL,
	`posted_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`source_location_id`) REFERENCES `storage_locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`destination_location_id`) REFERENCES `storage_locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_movements_type_check" CHECK(movement_type in ('receipt','issue','transfer','adjustment','return')),
	CONSTRAINT "stock_movements_status_check" CHECK(status = 'posted'),
	CONSTRAINT "stock_movements_locations_check" CHECK((movement_type in ('receipt','return','adjustment') and source_location_id is null and destination_location_id is not null) or (movement_type = 'issue' and source_location_id is not null and destination_location_id is null) or (movement_type = 'transfer' and source_location_id is not null and destination_location_id is not null and source_location_id <> destination_location_id))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movements_hospital_idempotency_uq` ON `stock_movements` (`hospital_id`,`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `stock_movements_hospital_id_uq` ON `stock_movements` (`hospital_id`,`id`);--> statement-breakpoint
CREATE INDEX `stock_movements_hospital_posted_idx` ON `stock_movements` (`hospital_id`,`posted_at`);--> statement-breakpoint
CREATE TABLE `stock_reorder_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`item_id` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`minimum_quantity_milli` integer DEFAULT 0 NOT NULL,
	`target_quantity_milli` integer NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`,`item_id`) REFERENCES `stock_items`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`warehouse_id`) REFERENCES `warehouses`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_reorder_rules_bounds_check" CHECK(minimum_quantity_milli >= 0 and target_quantity_milli >= minimum_quantity_milli)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_reorder_rules_item_warehouse_uq` ON `stock_reorder_rules` (`hospital_id`,`item_id`,`warehouse_id`);--> statement-breakpoint
CREATE TABLE `storage_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`parent_id` text,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`location_type` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`,`warehouse_id`) REFERENCES `warehouses`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hospital_id`,`warehouse_id`,`parent_id`) REFERENCES `storage_locations`(`hospital_id`,`warehouse_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "storage_locations_type_check" CHECK(location_type in ('store','room','shelf','bin','other'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_warehouse_code_uq` ON `storage_locations` (`hospital_id`,`warehouse_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_warehouse_id_uq` ON `storage_locations` (`hospital_id`,`warehouse_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_id_uq` ON `storage_locations` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role_id` text NOT NULL,
	`scope_type` text DEFAULT 'hospital' NOT NULL,
	`scope_id` text,
	`assigned_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`assigned_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "user_roles_scope_check" CHECK((scope_type = 'hospital' and scope_id is null) or (scope_type <> 'hospital' and scope_id is not null)),
	CONSTRAINT "user_roles_scope_type_check" CHECK(scope_type in ('hospital','department','location'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_roles_hospital_scope_uq` ON `user_roles` (`hospital_id`,`user_id`,`role_id`) WHERE scope_type = 'hospital';--> statement-breakpoint
CREATE UNIQUE INDEX `user_roles_entity_scope_uq` ON `user_roles` (`hospital_id`,`user_id`,`role_id`,`scope_type`,`scope_id`) WHERE scope_type <> 'hospital';--> statement-breakpoint
CREATE INDEX `user_roles_user_hospital_idx` ON `user_roles` (`user_id`,`hospital_id`);--> statement-breakpoint
CREATE TABLE `warehouses` (
	`id` text PRIMARY KEY NOT NULL,
	`hospital_id` text NOT NULL,
	`code` text NOT NULL,
	`name_ar` text NOT NULL,
	`name_en` text NOT NULL,
	`base_location_id` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hospital_id`) REFERENCES `hospitals`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`hospital_id`,`base_location_id`) REFERENCES `locations`(`hospital_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `warehouses_hospital_code_uq` ON `warehouses` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `warehouses_hospital_id_uq` ON `warehouses` (`hospital_id`,`id`);