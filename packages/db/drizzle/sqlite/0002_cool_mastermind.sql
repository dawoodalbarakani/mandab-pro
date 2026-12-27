PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_locations` (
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
INSERT INTO `__new_locations`("id", "hospital_id", "department_id", "parent_id", "code", "name_ar", "name_en", "location_type", "is_active", "created_at") SELECT "id", "hospital_id", "department_id", "parent_id", "code", "name_ar", "name_en", "location_type", "is_active", "created_at" FROM `locations`;--> statement-breakpoint
DROP TABLE `locations`;--> statement-breakpoint
ALTER TABLE `__new_locations` RENAME TO `locations`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `locations_hospital_code_uq` ON `locations` (`hospital_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `locations_hospital_id_uq` ON `locations` (`hospital_id`,`id`);--> statement-breakpoint
CREATE TABLE `__new_storage_locations` (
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
INSERT INTO `__new_storage_locations`("id", "hospital_id", "warehouse_id", "parent_id", "code", "name_ar", "name_en", "location_type", "is_active", "created_at") SELECT "id", "hospital_id", "warehouse_id", "parent_id", "code", "name_ar", "name_en", "location_type", "is_active", "created_at" FROM `storage_locations`;--> statement-breakpoint
DROP TABLE `storage_locations`;--> statement-breakpoint
ALTER TABLE `__new_storage_locations` RENAME TO `storage_locations`;--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_warehouse_code_uq` ON `storage_locations` (`hospital_id`,`warehouse_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_warehouse_id_uq` ON `storage_locations` (`hospital_id`,`warehouse_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `storage_locations_hospital_id_uq` ON `storage_locations` (`hospital_id`,`id`);