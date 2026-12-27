DROP INDEX "asset_categories_hospital_id_uq";--> statement-breakpoint
DROP INDEX "assets_hospital_id_uq";--> statement-breakpoint
DROP INDEX "audit_count_lines_hospital_id_uq";--> statement-breakpoint
DROP INDEX "audit_sessions_hospital_id_uq";--> statement-breakpoint
DROP INDEX "departments_hospital_id_uq";--> statement-breakpoint
DROP INDEX "item_categories_hospital_id_uq";--> statement-breakpoint
DROP INDEX "locations_hospital_id_uq";--> statement-breakpoint
DROP INDEX "stock_batches_hospital_item_id_uq";--> statement-breakpoint
DROP INDEX "stock_items_hospital_id_uq";--> statement-breakpoint
DROP INDEX "stock_movements_hospital_id_uq";--> statement-breakpoint
DROP INDEX "storage_locations_hospital_warehouse_id_uq";--> statement-breakpoint
DROP INDEX "storage_locations_hospital_id_uq";--> statement-breakpoint
DROP INDEX "warehouses_hospital_id_uq";--> statement-breakpoint
ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "audit_count_lines" ADD CONSTRAINT "audit_count_lines_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "audit_sessions" ADD CONSTRAINT "audit_sessions_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "item_categories" ADD CONSTRAINT "item_categories_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "stock_batches" ADD CONSTRAINT "stock_batches_hospital_item_id_uq" UNIQUE("hospital_id","item_id","id");--> statement-breakpoint
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_hospital_warehouse_id_uq" UNIQUE("hospital_id","warehouse_id","id");--> statement-breakpoint
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_hospital_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_hospital_id_uq" UNIQUE("hospital_id","id");