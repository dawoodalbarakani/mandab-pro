CREATE TABLE "asset_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asset_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"event_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_events_type_check" CHECK (event_type in ('created','updated','status_changed','location_changed','condition_changed','custody_requested','custody_acknowledged','custody_returned','custody_cancelled'))
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"asset_tag" text NOT NULL,
	"category_id" uuid NOT NULL,
	"description" text NOT NULL,
	"manufacturer" text,
	"model" text,
	"serial_number" text,
	"acquisition_date" text,
	"acquisition_cost_cents" bigint,
	"condition" text NOT NULL,
	"status" text NOT NULL,
	"location_id" uuid NOT NULL,
	"qr_lookup_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"current_custodian_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_condition_check" CHECK (condition in ('new','good','fair','poor','unusable')),
	CONSTRAINT "assets_status_check" CHECK (status in ('active','in_storage','under_maintenance','retired','disposed'))
);
--> statement-breakpoint
CREATE TABLE "audit_count_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"batch_id" uuid,
	"expected_location_id" uuid NOT NULL,
	"expected_quantity_milli" bigint NOT NULL,
	"counted_quantity_milli" bigint,
	"observed_location_id" uuid,
	"scanned_identifier" text,
	"notes" text,
	"counted_by" uuid,
	"counted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_count_lines_quantity_check" CHECK (expected_quantity_milli >= 0 and (counted_quantity_milli is null or counted_quantity_milli >= 0)),
	CONSTRAINT "audit_count_lines_counted_by_check" CHECK ((counted_quantity_milli is null and counted_by is null and counted_at is null) or (counted_quantity_milli is not null and counted_by is not null and counted_at is not null)),
	CONSTRAINT "audit_count_lines_notes_check" CHECK (notes is null or length(notes) <= 500)
);
--> statement-breakpoint
CREATE TABLE "audit_dispositions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"reason" text NOT NULL,
	"approved_by" uuid NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quantity_movement_id" uuid,
	"location_movement_id" uuid,
	CONSTRAINT "audit_dispositions_decision_check" CHECK (decision in ('accept','reconcile','investigate')),
	CONSTRAINT "audit_dispositions_reason_check" CHECK (length(trim(reason)) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "audit_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"storage_location_id" uuid,
	"title" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"completed_by" uuid,
	"completed_at" timestamp with time zone,
	CONSTRAINT "audit_sessions_status_check" CHECK (status in ('open','submitted','completed','cancelled')),
	CONSTRAINT "audit_sessions_title_check" CHECK (length(trim(title)) between 1 and 160),
	CONSTRAINT "audit_sessions_submitted_check" CHECK ((status in ('submitted','completed')) = (submitted_at is not null)),
	CONSTRAINT "audit_sessions_completed_check" CHECK ((status = 'completed') = (completed_at is not null))
);
--> statement-breakpoint
CREATE TABLE "custody_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"recipient_department_id" uuid,
	"status" text DEFAULT 'pending_acknowledgment' NOT NULL,
	"reason" text NOT NULL,
	"issued_by" uuid NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"acknowledged_by" uuid,
	"acknowledged_at" timestamp with time zone,
	"returned_by" uuid,
	"returned_at" timestamp with time zone,
	"return_reason" text,
	"cancelled_by" uuid,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custody_status_check" CHECK (status in ('pending_acknowledgment','active','superseded','returned','cancelled')),
	CONSTRAINT "custody_reason_check" CHECK (length(trim(reason)) between 1 and 500),
	CONSTRAINT "custody_acknowledgment_state_check" CHECK ((status in ('pending_acknowledgment','cancelled') and acknowledged_by is null and acknowledged_at is null) or (status in ('active','superseded','returned') and acknowledged_by is not null and acknowledged_at is not null)),
	CONSTRAINT "custody_returned_at_check" CHECK ((status = 'returned') = (returned_at is not null)),
	CONSTRAINT "custody_return_reason_check" CHECK ((status = 'returned') = (return_reason is not null)),
	CONSTRAINT "custody_cancelled_at_check" CHECK ((status = 'cancelled') = (cancelled_at is not null)),
	CONSTRAINT "custody_cancel_reason_check" CHECK ((status = 'cancelled') = (cancel_reason is not null))
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hospitals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospitals_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "item_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"department_id" uuid,
	"parent_id" uuid,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"location_type" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "locations_type_check" CHECK (location_type in ('building','floor','room','store','other'))
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "permissions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"preferred_locale" text DEFAULT 'ar' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"is_system" boolean DEFAULT true NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "stock_balances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"storage_location_id" uuid NOT NULL,
	"batch_id" uuid,
	"quantity_milli" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_balances_nonnegative" CHECK (quantity_milli >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"batch_number" text NOT NULL,
	"manufactured_on" text,
	"expires_on" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_batches_date_check" CHECK (manufactured_on is null or expires_on is null or expires_on >= manufactured_on)
);
--> statement-breakpoint
CREATE TABLE "stock_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"category_id" uuid NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"unit_code" text NOT NULL,
	"reorder_level_milli" bigint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_items_reorder_nonnegative" CHECK (reorder_level_milli >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movement_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"movement_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"batch_id" uuid,
	"quantity_milli" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movement_lines_quantity_positive" CHECK (quantity_milli > 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"movement_type" text NOT NULL,
	"source_location_id" uuid,
	"destination_location_id" uuid,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"reference" text,
	"reason" text NOT NULL,
	"status" text DEFAULT 'posted' NOT NULL,
	"created_by" uuid NOT NULL,
	"posted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_type_check" CHECK (movement_type in ('receipt','issue','transfer','adjustment','return')),
	CONSTRAINT "stock_movements_status_check" CHECK (status = 'posted'),
	CONSTRAINT "stock_movements_locations_check" CHECK ((movement_type in ('receipt','return','adjustment') and source_location_id is null and destination_location_id is not null) or (movement_type = 'issue' and source_location_id is not null and destination_location_id is null) or (movement_type = 'transfer' and source_location_id is not null and destination_location_id is not null and source_location_id <> destination_location_id))
);
--> statement-breakpoint
CREATE TABLE "stock_reorder_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"minimum_quantity_milli" bigint DEFAULT 0 NOT NULL,
	"target_quantity_milli" bigint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_reorder_rules_bounds_check" CHECK (minimum_quantity_milli >= 0 and target_quantity_milli >= minimum_quantity_milli)
);
--> statement-breakpoint
CREATE TABLE "storage_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"parent_id" uuid,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"location_type" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_locations_type_check" CHECK (location_type in ('store','room','shelf','bin','other'))
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"scope_type" text DEFAULT 'hospital' NOT NULL,
	"scope_id" uuid,
	"assigned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_scope_check" CHECK ((scope_type = 'hospital' and scope_id is null) or (scope_type <> 'hospital' and scope_id is not null)),
	CONSTRAINT "user_roles_scope_type_check" CHECK (scope_type in ('hospital','department','location'))
);
--> statement-breakpoint
CREATE TABLE "warehouses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"base_location_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_hospital_id_asset_id_assets_hospital_id_id_fk" FOREIGN KEY ("hospital_id","asset_id") REFERENCES "public"."assets"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_current_custodian_user_id_profiles_id_fk" FOREIGN KEY ("current_custodian_user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_hospital_id_category_id_asset_categories_hospital_id_id_fk" FOREIGN KEY ("hospital_id","category_id") REFERENCES "public"."asset_categories"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_hospital_id_location_id_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","location_id") REFERENCES "public"."locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_counted_by_profiles_id_fk" FOREIGN KEY ("counted_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_session_id_audit_sessions_hospital_id_id_fk" FOREIGN KEY ("hospital_id","session_id") REFERENCES "public"."audit_sessions"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_item_id_stock_items_hospital_id_id_fk" FOREIGN KEY ("hospital_id","item_id") REFERENCES "public"."stock_items"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_item_id_batch_id_stock_batches_hospital_id_item_id_id_fk" FOREIGN KEY ("hospital_id","item_id","batch_id") REFERENCES "public"."stock_batches"("hospital_id","item_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_expected_location_id_storage_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","expected_location_id") REFERENCES "public"."storage_locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_observed_location_id_storage_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","observed_location_id") REFERENCES "public"."storage_locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_dispositions" ADD CONSTRAINT "audit_dispositions_approved_by_profiles_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_dispositions" ADD CONSTRAINT "audit_dispositions_hospital_id_session_id_audit_sessions_hospital_id_id_fk" FOREIGN KEY ("hospital_id","session_id") REFERENCES "public"."audit_sessions"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_dispositions" ADD CONSTRAINT "audit_dispositions_hospital_id_line_id_audit_count_lines_hospital_id_id_fk" FOREIGN KEY ("hospital_id","line_id") REFERENCES "public"."audit_count_lines"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_dispositions" ADD CONSTRAINT "audit_dispositions_hospital_id_quantity_movement_id_stock_movements_hospital_id_id_fk" FOREIGN KEY ("hospital_id","quantity_movement_id") REFERENCES "public"."stock_movements"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_dispositions" ADD CONSTRAINT "audit_dispositions_hospital_id_location_movement_id_stock_movements_hospital_id_id_fk" FOREIGN KEY ("hospital_id","location_movement_id") REFERENCES "public"."stock_movements"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_submitted_by_profiles_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_completed_by_profiles_id_fk" FOREIGN KEY ("completed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_hospital_id_warehouse_id_warehouses_hospital_id_id_fk" FOREIGN KEY ("hospital_id","warehouse_id") REFERENCES "public"."warehouses"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_hospital_id_warehouse_id_storage_location_id_storage_locations_hospital_id_warehouse_id_id_fk" FOREIGN KEY ("hospital_id","warehouse_id","storage_location_id") REFERENCES "public"."storage_locations"("hospital_id","warehouse_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_recipient_user_id_profiles_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_issued_by_profiles_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_acknowledged_by_profiles_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_returned_by_profiles_id_fk" FOREIGN KEY ("returned_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_cancelled_by_profiles_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_hospital_id_asset_id_assets_hospital_id_id_fk" FOREIGN KEY ("hospital_id","asset_id") REFERENCES "public"."assets"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custody_assignments" ADD CONSTRAINT "custody_assignments_hospital_id_recipient_department_id_departments_hospital_id_id_fk" FOREIGN KEY ("hospital_id","recipient_department_id") REFERENCES "public"."departments"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_categories" ADD CONSTRAINT "item_categories_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_hospital_id_department_id_departments_hospital_id_id_fk" FOREIGN KEY ("hospital_id","department_id") REFERENCES "public"."departments"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_hospital_parent_fk" FOREIGN KEY ("hospital_id","parent_id") REFERENCES "public"."locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_hospital_id_item_id_stock_items_hospital_id_id_fk" FOREIGN KEY ("hospital_id","item_id") REFERENCES "public"."stock_items"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_hospital_id_storage_location_id_storage_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","storage_location_id") REFERENCES "public"."storage_locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_hospital_id_item_id_batch_id_stock_batches_hospital_id_item_id_id_fk" FOREIGN KEY ("hospital_id","item_id","batch_id") REFERENCES "public"."stock_batches"("hospital_id","item_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_batches" ADD CONSTRAINT "stock_batches_hospital_id_item_id_stock_items_hospital_id_id_fk" FOREIGN KEY ("hospital_id","item_id") REFERENCES "public"."stock_items"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_hospital_id_category_id_item_categories_hospital_id_id_fk" FOREIGN KEY ("hospital_id","category_id") REFERENCES "public"."item_categories"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement_lines" ADD CONSTRAINT "stock_movement_lines_hospital_id_movement_id_stock_movements_hospital_id_id_fk" FOREIGN KEY ("hospital_id","movement_id") REFERENCES "public"."stock_movements"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement_lines" ADD CONSTRAINT "stock_movement_lines_hospital_id_item_id_stock_items_hospital_id_id_fk" FOREIGN KEY ("hospital_id","item_id") REFERENCES "public"."stock_items"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement_lines" ADD CONSTRAINT "stock_movement_lines_hospital_id_item_id_batch_id_stock_batches_hospital_id_item_id_id_fk" FOREIGN KEY ("hospital_id","item_id","batch_id") REFERENCES "public"."stock_batches"("hospital_id","item_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_hospital_id_source_location_id_storage_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","source_location_id") REFERENCES "public"."storage_locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_hospital_id_destination_location_id_storage_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","destination_location_id") REFERENCES "public"."storage_locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reorder_rules" ADD CONSTRAINT "stock_reorder_rules_hospital_id_item_id_stock_items_hospital_id_id_fk" FOREIGN KEY ("hospital_id","item_id") REFERENCES "public"."stock_items"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_reorder_rules" ADD CONSTRAINT "stock_reorder_rules_hospital_id_warehouse_id_warehouses_hospital_id_id_fk" FOREIGN KEY ("hospital_id","warehouse_id") REFERENCES "public"."warehouses"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_hospital_id_warehouse_id_warehouses_hospital_id_id_fk" FOREIGN KEY ("hospital_id","warehouse_id") REFERENCES "public"."warehouses"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_hospital_warehouse_parent_fk" FOREIGN KEY ("hospital_id","warehouse_id","parent_id") REFERENCES "public"."storage_locations"("hospital_id","warehouse_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_profiles_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_hospital_id_base_location_id_locations_hospital_id_id_fk" FOREIGN KEY ("hospital_id","base_location_id") REFERENCES "public"."locations"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_categories_hospital_code_uq" ON "asset_categories" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "asset_categories_hospital_id_uq" ON "asset_categories" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE INDEX "asset_events_asset_created_idx" ON "asset_events" USING btree ("asset_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_hospital_asset_tag_uq" ON "assets" USING btree ("hospital_id","asset_tag");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_hospital_id_uq" ON "assets" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_qr_lookup_id_uq" ON "assets" USING btree ("qr_lookup_id");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_count_lines_hospital_id_uq" ON "audit_count_lines" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_count_lines_session_item_no_batch_uq" ON "audit_count_lines" USING btree ("hospital_id","session_id","item_id") WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_count_lines_session_item_batch_uq" ON "audit_count_lines" USING btree ("hospital_id","session_id","item_id","batch_id") WHERE batch_id is not null;--> statement-breakpoint
CREATE INDEX "audit_count_lines_session_idx" ON "audit_count_lines" USING btree ("hospital_id","session_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_dispositions_hospital_line_uq" ON "audit_dispositions" USING btree ("hospital_id","line_id");--> statement-breakpoint
CREATE INDEX "audit_dispositions_session_idx" ON "audit_dispositions" USING btree ("hospital_id","session_id","approved_at");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_sessions_hospital_id_uq" ON "audit_sessions" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE INDEX "audit_sessions_warehouse_status_idx" ON "audit_sessions" USING btree ("hospital_id","warehouse_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "custody_one_pending_per_asset" ON "custody_assignments" USING btree ("hospital_id","asset_id") WHERE status = 'pending_acknowledgment';--> statement-breakpoint
CREATE UNIQUE INDEX "custody_one_active_per_asset" ON "custody_assignments" USING btree ("hospital_id","asset_id") WHERE status = 'active';--> statement-breakpoint
CREATE INDEX "custody_recipient_status_idx" ON "custody_assignments" USING btree ("hospital_id","recipient_user_id","status","created_at");--> statement-breakpoint
CREATE INDEX "custody_asset_history_idx" ON "custody_assignments" USING btree ("hospital_id","asset_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_hospital_code_uq" ON "departments" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_hospital_id_uq" ON "departments" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "item_categories_hospital_code_uq" ON "item_categories" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "item_categories_hospital_id_uq" ON "item_categories" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_hospital_code_uq" ON "locations" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_hospital_id_uq" ON "locations" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "role_permissions_role_permission_uq" ON "role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_balances_no_batch_uq" ON "stock_balances" USING btree ("hospital_id","item_id","storage_location_id") WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_balances_with_batch_uq" ON "stock_balances" USING btree ("hospital_id","item_id","storage_location_id","batch_id") WHERE batch_id is not null;--> statement-breakpoint
CREATE INDEX "stock_balances_item_location_idx" ON "stock_balances" USING btree ("hospital_id","item_id","storage_location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_batches_hospital_item_batch_uq" ON "stock_batches" USING btree ("hospital_id","item_id","batch_number");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_batches_hospital_item_id_uq" ON "stock_batches" USING btree ("hospital_id","item_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_hospital_sku_uq" ON "stock_items" USING btree ("hospital_id","sku");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_hospital_id_uq" ON "stock_items" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE INDEX "stock_items_hospital_category_idx" ON "stock_items" USING btree ("hospital_id","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movement_lines_number_uq" ON "stock_movement_lines" USING btree ("hospital_id","movement_id","line_number");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movement_lines_no_batch_uq" ON "stock_movement_lines" USING btree ("hospital_id","movement_id","item_id") WHERE batch_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movement_lines_with_batch_uq" ON "stock_movement_lines" USING btree ("hospital_id","movement_id","item_id","batch_id") WHERE batch_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_hospital_idempotency_uq" ON "stock_movements" USING btree ("hospital_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_hospital_id_uq" ON "stock_movements" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE INDEX "stock_movements_hospital_posted_idx" ON "stock_movements" USING btree ("hospital_id","posted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_reorder_rules_item_warehouse_uq" ON "stock_reorder_rules" USING btree ("hospital_id","item_id","warehouse_id");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_locations_hospital_warehouse_code_uq" ON "storage_locations" USING btree ("hospital_id","warehouse_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_locations_hospital_warehouse_id_uq" ON "storage_locations" USING btree ("hospital_id","warehouse_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_locations_hospital_id_uq" ON "storage_locations" USING btree ("hospital_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_hospital_scope_uq" ON "user_roles" USING btree ("hospital_id","user_id","role_id") WHERE scope_type = 'hospital';--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_entity_scope_uq" ON "user_roles" USING btree ("hospital_id","user_id","role_id","scope_type","scope_id") WHERE scope_type <> 'hospital';--> statement-breakpoint
CREATE INDEX "user_roles_user_hospital_idx" ON "user_roles" USING btree ("user_id","hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_hospital_code_uq" ON "warehouses" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_hospital_id_uq" ON "warehouses" USING btree ("hospital_id","id");