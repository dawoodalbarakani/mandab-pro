CREATE TABLE "legacy_accounting_books" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"framework" text NOT NULL,
	"functional_currency" text DEFAULT 'YER' NOT NULL,
	"active" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "legacy_accounting_books_code_check_1" CHECK (code IN ('FINANCIAL', 'TAX'))
);
--> statement-breakpoint
CREATE TABLE "legacy_annual_campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"fiscal_year" integer NOT NULL,
	"sequence_number" integer NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"include_assets" integer DEFAULT 1 NOT NULL,
	"include_supplies" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"started_by_en" text NOT NULL,
	"started_by_ar" text NOT NULL,
	"started_at" text NOT NULL,
	"completed_at" text,
	"notes" text,
	CONSTRAINT "legacy_annual_campaigns_status_check_1" CHECK (status IN ('in_progress', 'pending_approval', 'completed', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "legacy_annual_count_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"code" text NOT NULL,
	"entity_type" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"building_id" text,
	"floor_id" text,
	"department_id" text,
	"location_id" text,
	"expected_location_en" text NOT NULL,
	"expected_location_ar" text NOT NULL,
	"actual_location_en" text NOT NULL,
	"actual_location_ar" text NOT NULL,
	"finding" text NOT NULL,
	"expected_qty" integer,
	"counted_qty" integer,
	"counted_by_en" text NOT NULL,
	"counted_by_ar" text NOT NULL,
	"timestamp" text NOT NULL,
	"notes" text,
	CONSTRAINT "legacy_annual_count_entries_entity_type_check_1" CHECK (entity_type IN ('asset', 'supply', 'unknown')),
	CONSTRAINT "legacy_annual_count_entries_finding_check_1" CHECK (finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered'))
);
--> statement-breakpoint
CREATE TABLE "legacy_asset_book_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"book_id" text NOT NULL,
	"depreciable_basis" double precision NOT NULL,
	"residual_value" double precision DEFAULT 0 NOT NULL,
	"useful_life_years" double precision NOT NULL,
	"accumulated_depreciation" double precision DEFAULT 0 NOT NULL,
	"current_book_value" double precision NOT NULL,
	"start_date" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_asset_categories_efam" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"parent_id" text,
	"useful_life_years" double precision DEFAULT 5 NOT NULL,
	"depreciation_method" text DEFAULT 'straight_line' NOT NULL,
	CONSTRAINT "legacy_asset_categories_efam_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_asset_classes_efam" (
	"id" text PRIMARY KEY NOT NULL,
	"category_id" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"default_useful_life" double precision DEFAULT 5 NOT NULL,
	CONSTRAINT "legacy_asset_classes_efam_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_asset_conditions_efam" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"is_operational" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_asset_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"content" "bytea" NOT NULL,
	"uploaded_by_en" text NOT NULL,
	"uploaded_by_ar" text NOT NULL,
	"uploaded_at" text NOT NULL,
	CONSTRAINT "legacy_asset_documents_size_bytes_check_1" CHECK (size_bytes > 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"description_en" text DEFAULT '' NOT NULL,
	"description_ar" text DEFAULT '' NOT NULL,
	"manufacturer" text NOT NULL,
	"model" text NOT NULL,
	"serial_number" text NOT NULL,
	"acquisition_date" text NOT NULL,
	"acquisition_cost" double precision NOT NULL,
	"warranty_until" text NOT NULL,
	"condition" text NOT NULL,
	"status" text NOT NULL,
	"department_id" text NOT NULL,
	"location_id" text,
	"building_en" text NOT NULL,
	"building_ar" text NOT NULL,
	"floor" text NOT NULL,
	"room" text NOT NULL,
	"custodian_id" text,
	"custodian_name_en" text,
	"custodian_name_ar" text,
	"last_maintenance_date" text NOT NULL,
	"notes" text,
	"last_seen_at" text,
	"last_seen_location_en" text,
	"last_seen_location_ar" text,
	"last_seen_by_en" text,
	"last_seen_by_ar" text,
	"is_kit" integer DEFAULT 0 NOT NULL,
	"kit_components_json" text,
	"parent_kit_id" text,
	CONSTRAINT "legacy_assets_serial_number_uq" UNIQUE("serial_number"),
	CONSTRAINT "legacy_assets_category_check_1" CHECK (category IN ('medical', 'non_medical', 'it_equipment', 'furniture')),
	CONSTRAINT "legacy_assets_acquisition_cost_check_1" CHECK (acquisition_cost >= 0),
	CONSTRAINT "legacy_assets_condition_check_1" CHECK (condition IN ('excellent', 'good', 'fair', 'poor')),
	CONSTRAINT "legacy_assets_status_check_1" CHECK (status IN ('active', 'in_maintenance', 'retired', 'deactivated'))
);
--> statement-breakpoint
CREATE TABLE "legacy_audit_items" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"code" text NOT NULL,
	"entity_type" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"expected_location_en" text NOT NULL,
	"expected_location_ar" text NOT NULL,
	"actual_location_en" text NOT NULL,
	"actual_location_ar" text NOT NULL,
	"finding" text NOT NULL,
	"expected_qty" integer,
	"counted_qty" integer,
	"counted_by_en" text NOT NULL,
	"counted_by_ar" text NOT NULL,
	"timestamp" text NOT NULL,
	"notes" text,
	CONSTRAINT "legacy_audit_items_entity_type_check_1" CHECK (entity_type IN ('asset', 'supply', 'unknown')),
	CONSTRAINT "legacy_audit_items_finding_check_1" CHECK (finding IN ('matched', 'misplaced', 'damaged', 'missing', 'unregistered'))
);
--> statement-breakpoint
CREATE TABLE "legacy_audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"timestamp" text NOT NULL,
	"actor_name_en" text NOT NULL,
	"actor_name_ar" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"summary_en" text NOT NULL,
	"summary_ar" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_audit_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"scope_type" text NOT NULL,
	"scope_id" text NOT NULL,
	"scope_name_en" text NOT NULL,
	"scope_name_ar" text NOT NULL,
	"status" text NOT NULL,
	"started_by_en" text NOT NULL,
	"started_by_ar" text NOT NULL,
	"started_at" text NOT NULL,
	"submitted_at" text,
	"approved_by_en" text,
	"approved_by_ar" text,
	"approved_at" text,
	"approval_note" text,
	CONSTRAINT "legacy_audit_sessions_scope_type_check_1" CHECK (scope_type IN ('department', 'warehouse')),
	CONSTRAINT "legacy_audit_sessions_status_check_1" CHECK (status IN ('in_progress', 'pending_approval', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "legacy_branches" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"branch_code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"country_code" text DEFAULT 'YE' NOT NULL,
	"city_id" text,
	"address_en" text NOT NULL,
	"address_ar" text NOT NULL,
	"is_headquarters" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_branches_branch_code_uq" UNIQUE("branch_code")
);
--> statement-breakpoint
CREATE TABLE "legacy_buildings" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_buildings_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_chart_of_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"type" text NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "legacy_chart_of_accounts_code_uq" UNIQUE("code"),
	CONSTRAINT "legacy_chart_of_accounts_type_check_1" CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense'))
);
--> statement-breakpoint
CREATE TABLE "legacy_cities" (
	"id" text PRIMARY KEY NOT NULL,
	"country_code" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	CONSTRAINT "legacy_cities_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_companies" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"tax_reference" text NOT NULL,
	"contact_person" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"city_en" text NOT NULL,
	"city_ar" text NOT NULL,
	"country_code" text DEFAULT 'YE' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "legacy_companies_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_cost_centers" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"manager_name" text NOT NULL,
	CONSTRAINT "legacy_cost_centers_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_countries" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"phone_code" text NOT NULL,
	"currency_code" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_currencies" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"symbol_en" text NOT NULL,
	"symbol_ar" text NOT NULL,
	"minor_unit" integer DEFAULT 2 NOT NULL,
	"is_functional" integer DEFAULT 0 NOT NULL,
	"active" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_custody_records" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"assignee_type" text NOT NULL,
	"assignee_id" text NOT NULL,
	"assignee_name_en" text NOT NULL,
	"assignee_name_ar" text NOT NULL,
	"department_id" text NOT NULL,
	"handed_over_by_en" text NOT NULL,
	"handed_over_by_ar" text NOT NULL,
	"handover_date" text NOT NULL,
	"due_ack_date" text NOT NULL,
	"acknowledged_date" text,
	"return_date" text,
	"status" text NOT NULL,
	"condition_at_handover" text NOT NULL,
	"condition_at_return" text,
	"notes" text,
	"recipient_signature" text,
	"signoff_role" text,
	"signoff_name" text,
	"signoff_badge" text,
	"signoff_signature" text,
	"signed_at" text,
	"checklist_json" text,
	CONSTRAINT "legacy_custody_records_assignee_type_check_1" CHECK (assignee_type IN ('employee', 'department')),
	CONSTRAINT "legacy_custody_records_status_check_1" CHECK (status IN ('pending_ack', 'acknowledged', 'returned', 'overdue')),
	CONSTRAINT "legacy_custody_records_condition_at_handover_check_1" CHECK (condition_at_handover IN ('excellent', 'good', 'fair', 'poor')),
	CONSTRAINT "legacy_custody_records_condition_at_return_check_1" CHECK (condition_at_return IN ('excellent', 'good', 'fair', 'poor'))
);
--> statement-breakpoint
CREATE TABLE "legacy_departments" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"building_en" text NOT NULL,
	"building_ar" text NOT NULL,
	"floor" text NOT NULL,
	"building_id" text,
	"floor_id" text,
	"room_count" integer NOT NULL,
	"head_name_en" text NOT NULL,
	"head_name_ar" text NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_departments_code_uq" UNIQUE("code"),
	CONSTRAINT "legacy_departments_room_count_check_1" CHECK (room_count >= 1)
);
--> statement-breakpoint
CREATE TABLE "legacy_depreciation_policies" (
	"id" text PRIMARY KEY NOT NULL,
	"book_id" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"method" text DEFAULT 'straight_line' NOT NULL,
	"useful_life_years" double precision NOT NULL,
	"rate_percent" double precision NOT NULL,
	"effective_from" text NOT NULL,
	CONSTRAINT "legacy_depreciation_policies_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_depreciation_run_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"opening_book_value" double precision NOT NULL,
	"depreciation_amount" double precision NOT NULL,
	"accumulated_depreciation" double precision NOT NULL,
	"closing_book_value" double precision NOT NULL,
	"method_applied" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_depreciation_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"book_id" text NOT NULL,
	"period_code" text NOT NULL,
	"total_depreciation" double precision NOT NULL,
	"assets_count" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"run_date" text NOT NULL,
	"journal_entry_id" text
);
--> statement-breakpoint
CREATE TABLE "legacy_exchange_rates" (
	"id" text PRIMARY KEY NOT NULL,
	"from_currency" text NOT NULL,
	"to_currency" text NOT NULL,
	"rate" double precision NOT NULL,
	"rate_date" text NOT NULL,
	"source" text NOT NULL,
	"approval_status" text DEFAULT 'approved' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_facility_locations" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"building_id" text NOT NULL,
	"floor_id" text NOT NULL,
	"department_id" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"type" text DEFAULT 'room' NOT NULL,
	CONSTRAINT "legacy_facility_locations_code_uq" UNIQUE("code"),
	CONSTRAINT "legacy_facility_locations_type_check_1" CHECK (type IN ('room', 'bay', 'zone', 'storage', 'office'))
);
--> statement-breakpoint
CREATE TABLE "legacy_floors" (
	"id" text PRIMARY KEY NOT NULL,
	"building_id" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_journal_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"book_id" text NOT NULL,
	"entry_number" text NOT NULL,
	"accounting_date" text NOT NULL,
	"description_en" text NOT NULL,
	"description_ar" text NOT NULL,
	"total_debit" double precision NOT NULL,
	"total_credit" double precision NOT NULL,
	"status" text DEFAULT 'posted' NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_journal_entries_entry_number_uq" UNIQUE("entry_number")
);
--> statement-breakpoint
CREATE TABLE "legacy_journal_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"entry_id" text NOT NULL,
	"account_id" text NOT NULL,
	"debit" double precision DEFAULT 0 NOT NULL,
	"credit" double precision DEFAULT 0 NOT NULL,
	"currency_code" text DEFAULT 'YER' NOT NULL,
	"functional_amount" double precision NOT NULL,
	"branch_id" text,
	"asset_id" text
);
--> statement-breakpoint
CREATE TABLE "legacy_languages" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"direction" text NOT NULL,
	"is_default" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "legacy_languages_direction_check_1" CHECK (direction IN ('rtl', 'ltr'))
);
--> statement-breakpoint
CREATE TABLE "legacy_location_supplies" (
	"id" text PRIMARY KEY NOT NULL,
	"location_id" text NOT NULL,
	"item_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"par_level" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"updated_at" text NOT NULL,
	CONSTRAINT "legacy_location_supplies_quantity_check_1" CHECK (quantity >= 0),
	CONSTRAINT "legacy_location_supplies_par_level_check_1" CHECK (par_level >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_maintenance_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"type" text NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"scheduled_date" text NOT NULL,
	"completed_date" text,
	"status" text NOT NULL,
	"technician_en" text NOT NULL,
	"technician_ar" text NOT NULL,
	"cost" double precision DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" text NOT NULL,
	CONSTRAINT "legacy_maintenance_orders_type_check_1" CHECK (type IN ('preventive', 'corrective', 'calibration')),
	CONSTRAINT "legacy_maintenance_orders_status_check_1" CHECK (status IN ('scheduled', 'in_progress', 'completed', 'overdue')),
	CONSTRAINT "legacy_maintenance_orders_cost_check_1" CHECK (cost >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_maintenance_parts" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"item_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" double precision NOT NULL,
	"deducted_movement_id" text NOT NULL,
	"added_by_en" text NOT NULL,
	"added_by_ar" text NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "legacy_maintenance_parts_quantity_check_1" CHECK (quantity >= 1),
	CONSTRAINT "legacy_maintenance_parts_unit_cost_check_1" CHECK (unit_cost >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"legal_name_en" text NOT NULL,
	"legal_name_ar" text NOT NULL,
	"registration_ref" text NOT NULL,
	"tax_number" text NOT NULL,
	"functional_currency_code" text DEFAULT 'YER' NOT NULL,
	"fiscal_year_start" text DEFAULT '01-01' NOT NULL,
	"country_code" text DEFAULT 'YE' NOT NULL,
	"city_en" text NOT NULL,
	"city_ar" text NOT NULL,
	"timezone" text DEFAULT 'Asia/Aden' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_organizations_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "legacy_people" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"branch_id" text NOT NULL,
	"department_id" text NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "legacy_people_employee_code_uq" UNIQUE("employee_code")
);
--> statement-breakpoint
CREATE TABLE "legacy_purchase_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_name_en" text NOT NULL,
	"supplier_name_ar" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"item_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" double precision NOT NULL,
	"status" text NOT NULL,
	"requisition_id" text,
	"expected_date" text,
	"received_date" text,
	"batch_number" text,
	"expiry_date" text,
	"created_by_en" text NOT NULL,
	"created_by_ar" text NOT NULL,
	"received_by_en" text,
	"received_by_ar" text,
	"notes" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	CONSTRAINT "legacy_purchase_orders_quantity_check_1" CHECK (quantity >= 1),
	CONSTRAINT "legacy_purchase_orders_unit_cost_check_1" CHECK (unit_cost >= 0),
	CONSTRAINT "legacy_purchase_orders_status_check_1" CHECK (status IN ('draft', 'ordered', 'received', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "legacy_requisitions" (
	"id" text PRIMARY KEY NOT NULL,
	"department_id" text NOT NULL,
	"location_id" text,
	"item_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"priority" text DEFAULT 'routine' NOT NULL,
	"status" text NOT NULL,
	"requested_by_en" text NOT NULL,
	"requested_by_ar" text NOT NULL,
	"requester_role" text,
	"requester_title_en" text,
	"requester_title_ar" text,
	"reviewed_by_en" text,
	"reviewed_by_ar" text,
	"reason" text,
	"review_note" text,
	"deducted_movement_id" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	CONSTRAINT "legacy_requisitions_quantity_check_1" CHECK (quantity >= 1),
	CONSTRAINT "legacy_requisitions_priority_check_1" CHECK (priority IN ('routine', 'urgent', 'critical')),
	CONSTRAINT "legacy_requisitions_status_check_1" CHECK (status IN ('pending', 'approved', 'rejected', 'fulfilled'))
);
--> statement-breakpoint
CREATE TABLE "legacy_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" text NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_staff" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"department_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "legacy_staff_employee_code_uq" UNIQUE("employee_code"),
	CONSTRAINT "legacy_staff_role_check_1" CHECK (role IN ( 'system_admin', 'executive_readonly', 'asset_manager', 'warehouse_manager', 'department_custodian', 'biomedical_staff', 'auditor' ))
);
--> statement-breakpoint
CREATE TABLE "legacy_stock_movements" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"type" text NOT NULL,
	"quantity" integer NOT NULL,
	"delta" integer,
	"from_warehouse_id" text,
	"to_warehouse_id" text,
	"department_id" text,
	"reference" text NOT NULL,
	"performed_by_en" text NOT NULL,
	"performed_by_ar" text NOT NULL,
	"performed_role" text NOT NULL,
	"timestamp" text NOT NULL,
	"notes" text,
	CONSTRAINT "legacy_stock_movements_type_check_1" CHECK (type IN ('receipt', 'issue', 'return', 'transfer', 'adjustment')),
	CONSTRAINT "legacy_stock_movements_quantity_check_1" CHECK (quantity >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_supply_items" (
	"id" text PRIMARY KEY NOT NULL,
	"sku" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"category" text NOT NULL,
	"unit_en" text NOT NULL,
	"unit_ar" text NOT NULL,
	"min_stock" integer NOT NULL,
	"batch_number" text NOT NULL,
	"expiry_date" text,
	"unit_cost" double precision NOT NULL,
	CONSTRAINT "legacy_supply_items_sku_uq" UNIQUE("sku"),
	CONSTRAINT "legacy_supply_items_category_check_1" CHECK (category IN ('consumables', 'surgical', 'diagnostic', 'ppe', 'biomedical_parts')),
	CONSTRAINT "legacy_supply_items_min_stock_check_1" CHECK (min_stock >= 0),
	CONSTRAINT "legacy_supply_items_unit_cost_check_1" CHECK (unit_cost >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_supply_lots" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"batch_number" text NOT NULL,
	"expiry_date" text,
	"quantity" integer NOT NULL,
	"received_at" text NOT NULL,
	"quarantined" integer DEFAULT 0 NOT NULL,
	"quarantine_reason" text,
	CONSTRAINT "legacy_supply_lots_quantity_check_1" CHECK (quantity >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_system_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"default_language" text DEFAULT 'ar' NOT NULL,
	"default_currency" text DEFAULT 'YER' NOT NULL,
	"fiscal_year_start_month" integer DEFAULT 1 NOT NULL,
	"date_format" text DEFAULT 'YYYY-MM-DD' NOT NULL,
	"asset_tag_prefix" text DEFAULT 'MND-AST' NOT NULL,
	"supply_sku_prefix" text DEFAULT 'MND-SKU' NOT NULL,
	"auto_generate_tags" integer DEFAULT 1 NOT NULL,
	"warranty_alert_days" integer DEFAULT 60 NOT NULL,
	"expiry_alert_days" integer DEFAULT 45 NOT NULL,
	"low_stock_threshold_percent" integer DEFAULT 100 NOT NULL,
	"enforce_fefo_issue" integer DEFAULT 1 NOT NULL,
	"require_po_approval_above" double precision DEFAULT 50000 NOT NULL,
	"require_custody_checklist" integer DEFAULT 1 NOT NULL,
	"custody_ack_sla_days" integer DEFAULT 3 NOT NULL,
	"allow_unregistered_audit_tags" integer DEFAULT 1 NOT NULL,
	"continuous_barcode_scan_default" integer DEFAULT 1 NOT NULL,
	"annual_fiscal_year" integer DEFAULT 2026 NOT NULL,
	"session_timeout_minutes" integer DEFAULT 480 NOT NULL,
	"audit_log_retention_days" integer DEFAULT 365 NOT NULL,
	"updated_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_system_settings_default_language_check_1" CHECK (default_language IN ('en', 'ar')),
	CONSTRAINT "legacy_system_settings_date_format_check_1" CHECK (date_format IN ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'))
);
--> statement-breakpoint
CREATE TABLE "legacy_timezones" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"offset_str" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_users" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name_en" text NOT NULL,
	"display_name_ar" text NOT NULL,
	"role" text NOT NULL,
	"department_id" text,
	"active" integer DEFAULT 1 NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_users_username_uq" UNIQUE("username"),
	CONSTRAINT "legacy_users_role_check_1" CHECK (role IN ( 'system_admin', 'executive_readonly', 'asset_manager', 'warehouse_manager', 'department_custodian', 'biomedical_staff', 'auditor' ))
);
--> statement-breakpoint
CREATE TABLE "legacy_warehouse_stock" (
	"item_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "legacy_warehouse_stock_pk" PRIMARY KEY("item_id","warehouse_id"),
	CONSTRAINT "legacy_warehouse_stock_quantity_check_1" CHECK (quantity >= 0)
);
--> statement-breakpoint
CREATE TABLE "legacy_warehouses" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"building_en" text NOT NULL,
	"building_ar" text NOT NULL,
	"type" text NOT NULL,
	"manager_name_en" text NOT NULL,
	"manager_name_ar" text NOT NULL,
	"created_at" text DEFAULT now()::text NOT NULL,
	CONSTRAINT "legacy_warehouses_code_uq" UNIQUE("code"),
	CONSTRAINT "legacy_warehouses_type_check_1" CHECK (type IN ('medical', 'consumables', 'surgical', 'pharmacy'))
);
--> statement-breakpoint
ALTER TABLE "legacy_annual_count_entries" ADD CONSTRAINT "legacy_annual_count_entries_campaign_id_legacy_annual_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."legacy_annual_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_asset_documents" ADD CONSTRAINT "legacy_asset_documents_asset_id_legacy_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."legacy_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_assets" ADD CONSTRAINT "legacy_assets_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_assets" ADD CONSTRAINT "legacy_assets_location_id_legacy_facility_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."legacy_facility_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_audit_items" ADD CONSTRAINT "legacy_audit_items_session_id_legacy_audit_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."legacy_audit_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_custody_records" ADD CONSTRAINT "legacy_custody_records_asset_id_legacy_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."legacy_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_custody_records" ADD CONSTRAINT "legacy_custody_records_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_departments" ADD CONSTRAINT "legacy_departments_building_id_legacy_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."legacy_buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_departments" ADD CONSTRAINT "legacy_departments_floor_id_legacy_floors_id_fk" FOREIGN KEY ("floor_id") REFERENCES "public"."legacy_floors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_depreciation_run_lines" ADD CONSTRAINT "legacy_depreciation_run_lines_run_id_legacy_depreciation_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."legacy_depreciation_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_facility_locations" ADD CONSTRAINT "legacy_facility_locations_building_id_legacy_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."legacy_buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_facility_locations" ADD CONSTRAINT "legacy_facility_locations_floor_id_legacy_floors_id_fk" FOREIGN KEY ("floor_id") REFERENCES "public"."legacy_floors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_facility_locations" ADD CONSTRAINT "legacy_facility_locations_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_floors" ADD CONSTRAINT "legacy_floors_building_id_legacy_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."legacy_buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_journal_lines" ADD CONSTRAINT "legacy_journal_lines_entry_id_legacy_journal_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."legacy_journal_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_location_supplies" ADD CONSTRAINT "legacy_location_supplies_location_id_legacy_facility_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."legacy_facility_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_location_supplies" ADD CONSTRAINT "legacy_location_supplies_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_maintenance_orders" ADD CONSTRAINT "legacy_maintenance_orders_asset_id_legacy_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."legacy_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_maintenance_parts" ADD CONSTRAINT "legacy_maintenance_parts_order_id_legacy_maintenance_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."legacy_maintenance_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_maintenance_parts" ADD CONSTRAINT "legacy_maintenance_parts_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_maintenance_parts" ADD CONSTRAINT "legacy_maintenance_parts_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_purchase_orders" ADD CONSTRAINT "legacy_purchase_orders_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_purchase_orders" ADD CONSTRAINT "legacy_purchase_orders_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_requisitions" ADD CONSTRAINT "legacy_requisitions_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_requisitions" ADD CONSTRAINT "legacy_requisitions_location_id_legacy_facility_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."legacy_facility_locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_requisitions" ADD CONSTRAINT "legacy_requisitions_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_requisitions" ADD CONSTRAINT "legacy_requisitions_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_sessions" ADD CONSTRAINT "legacy_sessions_user_id_legacy_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."legacy_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_staff" ADD CONSTRAINT "legacy_staff_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_stock_movements" ADD CONSTRAINT "legacy_stock_movements_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_stock_movements" ADD CONSTRAINT "legacy_stock_movements_from_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("from_warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_stock_movements" ADD CONSTRAINT "legacy_stock_movements_to_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("to_warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_stock_movements" ADD CONSTRAINT "legacy_stock_movements_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_supply_lots" ADD CONSTRAINT "legacy_supply_lots_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_supply_lots" ADD CONSTRAINT "legacy_supply_lots_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_users" ADD CONSTRAINT "legacy_users_department_id_legacy_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."legacy_departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_warehouse_stock" ADD CONSTRAINT "legacy_warehouse_stock_item_id_legacy_supply_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."legacy_supply_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_warehouse_stock" ADD CONSTRAINT "legacy_warehouse_stock_warehouse_id_legacy_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."legacy_warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_annual_count_entries_unique_1_uq" ON "legacy_annual_count_entries" USING btree ("campaign_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_asset_book_settings_unique_1_uq" ON "legacy_asset_book_settings" USING btree ("asset_id","book_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_asset_settings_asset" ON "legacy_asset_book_settings" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_assets_dept" ON "legacy_assets" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_audit_items_session" ON "legacy_audit_items" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_audit_logs_ts" ON "legacy_audit_logs" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "legacy_idx_branches_org" ON "legacy_branches" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_cost_centers_branch" ON "legacy_cost_centers" USING btree ("branch_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_custody_asset" ON "legacy_custody_records" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_locations_dept" ON "legacy_facility_locations" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_locations_floor" ON "legacy_facility_locations" USING btree ("floor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_floors_unique_1_uq" ON "legacy_floors" USING btree ("building_id","code");--> statement-breakpoint
CREATE INDEX "legacy_idx_floors_building" ON "legacy_floors" USING btree ("building_id");--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_location_supplies_unique_1_uq" ON "legacy_location_supplies" USING btree ("location_id","item_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_loc_supplies_loc" ON "legacy_location_supplies" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_maint_asset" ON "legacy_maintenance_orders" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_maint_parts_order" ON "legacy_maintenance_parts" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_people_branch" ON "legacy_people" USING btree ("branch_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_po_status" ON "legacy_purchase_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "legacy_idx_req_status" ON "legacy_requisitions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "legacy_idx_movements_item" ON "legacy_stock_movements" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "legacy_idx_lots_item" ON "legacy_supply_lots" USING btree ("item_id");