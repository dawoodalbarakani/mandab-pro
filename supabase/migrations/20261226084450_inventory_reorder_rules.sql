create table public.stock_reorder_rules (
 id uuid primary key default gen_random_uuid(),
 hospital_id uuid not null,
 item_id uuid not null,
 storage_location_id uuid not null,
 minimum_quantity numeric(14,3) not null check(minimum_quantity>=0),
 target_quantity numeric(14,3) not null check(target_quantity>=minimum_quantity),
 is_active boolean not null default true,
 created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 unique(hospital_id,item_id,storage_location_id),
 foreign key(hospital_id,item_id) references public.stock_items(hospital_id,id) on delete restrict,
 foreign key(hospital_id,storage_location_id) references public.storage_locations(hospital_id,id) on delete restrict
);
create index stock_reorder_rules_active_idx on public.stock_reorder_rules(hospital_id,storage_location_id,item_id) where is_active;
alter table public.stock_reorder_rules enable row level security;
revoke all on table public.stock_reorder_rules from public,anon,authenticated;
grant select on public.stock_reorder_rules to authenticated;
grant insert(hospital_id,item_id,storage_location_id,minimum_quantity,target_quantity) on public.stock_reorder_rules to authenticated;
grant update(minimum_quantity,target_quantity,is_active) on public.stock_reorder_rules to authenticated;
create policy "stock_reorder_rules_read" on public.stock_reorder_rules for select to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "stock_reorder_rules_manage" on public.stock_reorder_rules for all to authenticated
 using(private.has_hospital_permission(hospital_id,'inventory.manage'))
 with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
