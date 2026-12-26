-- Keep read policies separate from write policies so SELECT does not evaluate
-- two permissive policies for the same role/action.

drop policy if exists asset_categories_manage on public.asset_categories;
create policy asset_categories_insert on public.asset_categories for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'assets.manage'));
create policy asset_categories_update on public.asset_categories for update to authenticated
 using(private.has_hospital_permission(hospital_id,'assets.manage'))
 with check(private.has_hospital_permission(hospital_id,'assets.manage'));
create policy asset_categories_delete on public.asset_categories for delete to authenticated
 using(private.has_hospital_permission(hospital_id,'assets.manage'));

drop policy if exists departments_manage_scoped on public.departments;
create policy departments_insert_scoped on public.departments for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'organization.manage'));
create policy departments_update_scoped on public.departments for update to authenticated
 using(private.has_hospital_permission(hospital_id,'organization.manage'))
 with check(private.has_hospital_permission(hospital_id,'organization.manage'));
create policy departments_delete_scoped on public.departments for delete to authenticated
 using(private.has_hospital_permission(hospital_id,'organization.manage'));

drop policy if exists locations_manage_scoped on public.locations;
create policy locations_insert_scoped on public.locations for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'organization.manage'));
create policy locations_update_scoped on public.locations for update to authenticated
 using(private.has_hospital_permission(hospital_id,'organization.manage'))
 with check(private.has_hospital_permission(hospital_id,'organization.manage'));
create policy locations_delete_scoped on public.locations for delete to authenticated
 using(private.has_hospital_permission(hospital_id,'organization.manage'));

drop policy if exists user_roles_manage_same_hospital on public.user_roles;
create policy user_roles_insert_same_hospital on public.user_roles for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'users.manage'));
create policy user_roles_update_same_hospital on public.user_roles for update to authenticated
 using(private.has_hospital_permission(hospital_id,'users.manage'))
 with check(private.has_hospital_permission(hospital_id,'users.manage'));
create policy user_roles_delete_same_hospital on public.user_roles for delete to authenticated
 using(private.has_hospital_permission(hospital_id,'users.manage'));

drop policy if exists item_categories_manage on public.item_categories;
create policy item_categories_insert on public.item_categories for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy item_categories_update on public.item_categories for update to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));

drop policy if exists stock_items_manage on public.stock_items;
create policy stock_items_insert on public.stock_items for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy stock_items_update on public.stock_items for update to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));

drop policy if exists warehouses_manage on public.warehouses;
create policy warehouses_insert on public.warehouses for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy warehouses_update on public.warehouses for update to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));

drop policy if exists storage_locations_manage on public.storage_locations;
create policy storage_locations_insert on public.storage_locations for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy storage_locations_update on public.storage_locations for update to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));

drop policy if exists stock_reorder_rules_manage on public.stock_reorder_rules;
create policy stock_reorder_rules_insert on public.stock_reorder_rules for insert to authenticated
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy stock_reorder_rules_update on public.stock_reorder_rules for update to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
