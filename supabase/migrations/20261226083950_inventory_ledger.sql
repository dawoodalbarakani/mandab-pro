-- Hospital-scoped catalogue and atomic, idempotent stock ledger.
create table public.item_categories (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null references public.hospitals(id) on delete restrict,
 code text not null check (code=upper(trim(code)) and code ~ '^[A-Z0-9][A-Z0-9._/-]{0,31}$'),
 name_ar text not null check(length(trim(name_ar)) between 1 and 120), name_en text not null check(length(trim(name_en)) between 1 and 120),
 is_active boolean not null default true, created_at timestamptz not null default now(),
 unique(hospital_id,id), unique(hospital_id,code)
);
create table public.stock_items (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null references public.hospitals(id) on delete restrict,
 sku text not null check(sku=upper(trim(sku)) and sku ~ '^[A-Z0-9][A-Z0-9._/-]{0,63}$'), category_id uuid not null,
 name_ar text not null check(length(trim(name_ar)) between 1 and 160), name_en text not null check(length(trim(name_en)) between 1 and 160),
 unit_code text not null check(length(trim(unit_code)) between 1 and 24), reorder_level numeric(14,3) not null default 0 check(reorder_level>=0),
 is_active boolean not null default true, created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 updated_by uuid references public.profiles(id) on delete restrict, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(hospital_id,id), unique(hospital_id,sku),
 foreign key(hospital_id,category_id) references public.item_categories(hospital_id,id) on delete restrict
);
create table public.warehouses (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null references public.hospitals(id) on delete restrict,
 code text not null check(code=upper(trim(code)) and code ~ '^[A-Z0-9][A-Z0-9._/-]{0,31}$'),
 name_ar text not null check(length(trim(name_ar)) between 1 and 120), name_en text not null check(length(trim(name_en)) between 1 and 120),
 base_location_id uuid not null, is_active boolean not null default true, created_at timestamptz not null default now(),
 unique(hospital_id,id), unique(hospital_id,code),
 foreign key(hospital_id,base_location_id) references public.locations(hospital_id,id) on delete restrict
);
create table public.storage_locations (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, warehouse_id uuid not null, parent_id uuid,
 code text not null check(code=upper(trim(code)) and code ~ '^[A-Z0-9][A-Z0-9._/-]{0,31}$'),
 name_ar text not null check(length(trim(name_ar)) between 1 and 120), name_en text not null check(length(trim(name_en)) between 1 and 120),
 location_type text not null check(location_type in ('store','room','shelf','bin','other')), is_active boolean not null default true,
 created_at timestamptz not null default now(), unique(hospital_id,id), unique(hospital_id,warehouse_id,id), unique(hospital_id,warehouse_id,code),
 foreign key(hospital_id,warehouse_id) references public.warehouses(hospital_id,id) on delete restrict,
 foreign key(hospital_id,warehouse_id,parent_id) references public.storage_locations(hospital_id,warehouse_id,id) on delete restrict
);
create table public.stock_batches (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, item_id uuid not null,
 batch_number text not null check(length(trim(batch_number)) between 1 and 80), manufactured_on date, expires_on date,
 is_active boolean not null default true, created_at timestamptz not null default now(),
 unique(hospital_id,item_id,id), unique(hospital_id,item_id,batch_number),
 foreign key(hospital_id,item_id) references public.stock_items(hospital_id,id) on delete restrict,
 check(manufactured_on is null or expires_on is null or expires_on>=manufactured_on)
);
create table public.stock_balances (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, item_id uuid not null, storage_location_id uuid not null,
 batch_id uuid, quantity numeric(14,3) not null default 0 check(quantity>=0), updated_at timestamptz not null default now(),
 constraint stock_balances_unique_location_batch unique nulls not distinct(hospital_id,item_id,storage_location_id,batch_id),
 foreign key(hospital_id,item_id) references public.stock_items(hospital_id,id) on delete restrict,
 foreign key(hospital_id,storage_location_id) references public.storage_locations(hospital_id,id) on delete restrict,
 foreign key(hospital_id,item_id,batch_id) references public.stock_batches(hospital_id,item_id,id) on delete restrict
);
create table public.stock_movements (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null references public.hospitals(id) on delete restrict,
 movement_type text not null check(movement_type in ('receipt','issue','transfer','adjustment','return')),
 source_location_id uuid, destination_location_id uuid,
 idempotency_key text not null check(length(idempotency_key) between 8 and 120), request_hash text not null check(request_hash ~ '^[a-f0-9]{64}$'),
 reference text check(reference is null or length(reference)<=100), reason text not null check(length(trim(reason)) between 1 and 500),
 status text not null default 'posted' check(status='posted'), created_by uuid not null references public.profiles(id) on delete restrict,
 posted_at timestamptz not null default now(), created_at timestamptz not null default now(),
 unique(hospital_id,id), unique(hospital_id,idempotency_key),
 foreign key(hospital_id,source_location_id) references public.storage_locations(hospital_id,id) on delete restrict,
 foreign key(hospital_id,destination_location_id) references public.storage_locations(hospital_id,id) on delete restrict,
 check((movement_type in ('receipt','return','adjustment') and source_location_id is null and destination_location_id is not null)
  or (movement_type='issue' and source_location_id is not null and destination_location_id is null)
  or (movement_type='transfer' and source_location_id is not null and destination_location_id is not null and source_location_id<>destination_location_id))
);
create table public.stock_movement_lines (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, movement_id uuid not null,
 line_number integer not null check(line_number between 1 and 100), item_id uuid not null, batch_id uuid,
 quantity numeric(14,3) not null check(quantity>0), created_at timestamptz not null default now(),
 unique(hospital_id,movement_id,line_number), unique nulls not distinct(hospital_id,movement_id,item_id,batch_id),
 foreign key(hospital_id,movement_id) references public.stock_movements(hospital_id,id) on delete restrict,
 foreign key(hospital_id,item_id) references public.stock_items(hospital_id,id) on delete restrict,
 foreign key(hospital_id,item_id,batch_id) references public.stock_batches(hospital_id,item_id,id) on delete restrict
);
create index stock_items_hospital_category_idx on public.stock_items(hospital_id,category_id) where is_active;
create index warehouses_hospital_active_idx on public.warehouses(hospital_id,code) where is_active;
create index storage_locations_warehouse_parent_idx on public.storage_locations(hospital_id,warehouse_id,parent_id);
create index stock_batches_expiry_idx on public.stock_batches(hospital_id,expires_on) where is_active and expires_on is not null;
create index stock_balances_item_location_idx on public.stock_balances(hospital_id,item_id,storage_location_id);
create index stock_movements_hospital_posted_idx on public.stock_movements(hospital_id,posted_at desc);
create index stock_movement_lines_item_idx on public.stock_movement_lines(hospital_id,item_id,movement_id);

create or replace function private.touch_stock_item_updated_at()
returns trigger language plpgsql set search_path='' as $$ begin new.updated_at:=now(); new.updated_by:=auth.uid(); return new; end; $$;
revoke all on function private.touch_stock_item_updated_at() from public,anon,authenticated;
create trigger stock_items_touch_updated_at before update on public.stock_items for each row execute function private.touch_stock_item_updated_at();

alter table public.item_categories enable row level security;
alter table public.stock_items enable row level security;
alter table public.warehouses enable row level security;
alter table public.storage_locations enable row level security;
alter table public.stock_batches enable row level security;
alter table public.stock_balances enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_movement_lines enable row level security;
revoke all on table public.item_categories,public.stock_items,public.warehouses,public.storage_locations,public.stock_batches,public.stock_balances,public.stock_movements,public.stock_movement_lines from public,anon,authenticated;
grant select on public.item_categories,public.stock_items,public.warehouses,public.storage_locations,public.stock_batches,public.stock_balances,public.stock_movements,public.stock_movement_lines to authenticated;
grant insert(hospital_id,code,name_ar,name_en) on public.item_categories to authenticated;
grant update(code,name_ar,name_en,is_active) on public.item_categories to authenticated;
grant insert(hospital_id,sku,category_id,name_ar,name_en,unit_code,reorder_level) on public.stock_items to authenticated;
grant update(sku,category_id,name_ar,name_en,unit_code,reorder_level,is_active) on public.stock_items to authenticated;
grant insert(hospital_id,code,name_ar,name_en,base_location_id) on public.warehouses to authenticated;
grant update(code,name_ar,name_en,base_location_id,is_active) on public.warehouses to authenticated;
grant insert(hospital_id,warehouse_id,parent_id,code,name_ar,name_en,location_type) on public.storage_locations to authenticated;
grant update(parent_id,code,name_ar,name_en,location_type,is_active) on public.storage_locations to authenticated;
grant insert(hospital_id,item_id,batch_number,manufactured_on,expires_on) on public.stock_batches to authenticated;

create policy "item_categories_read" on public.item_categories for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "item_categories_manage" on public.item_categories for all to authenticated using(private.has_hospital_permission(hospital_id,'inventory.manage')) with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy "stock_items_read" on public.stock_items for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "stock_items_manage" on public.stock_items for all to authenticated using(private.has_hospital_permission(hospital_id,'inventory.manage')) with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy "warehouses_read" on public.warehouses for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "warehouses_manage" on public.warehouses for all to authenticated using(private.has_hospital_permission(hospital_id,'inventory.manage')) with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy "storage_locations_read" on public.storage_locations for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "storage_locations_manage" on public.storage_locations for all to authenticated using(private.has_hospital_permission(hospital_id,'inventory.manage')) with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy "stock_batches_read" on public.stock_batches for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "stock_batches_manage" on public.stock_batches for insert to authenticated with check(private.has_hospital_permission(hospital_id,'inventory.manage'));
create policy "stock_balances_read" on public.stock_balances for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "stock_movements_read" on public.stock_movements for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));
create policy "stock_movement_lines_read" on public.stock_movement_lines for select to authenticated using(private.has_hospital_permission(hospital_id,'inventory.read'));

create or replace function private.post_stock_movement(
 p_hospital_id uuid,p_movement_type text,p_source_location_id uuid,p_destination_location_id uuid,
 p_idempotency_key text,p_reference text,p_reason text,p_lines jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid(); v_hash text; v_movement_id uuid; v_existing_hash text;
 v_line jsonb; v_item_id uuid; v_batch_id uuid; v_quantity numeric; v_line_number integer:=0; v_new_quantity numeric(14,3);
begin
 if v_actor is null or not private.has_hospital_permission(p_hospital_id,'inventory.manage') then
  raise exception 'Not authorized to manage inventory in this hospital' using errcode='42501';
 end if;
 if p_movement_type is null or p_movement_type not in ('receipt','issue','transfer','adjustment','return') then raise exception 'Invalid stock movement type' using errcode='22023'; end if;
 if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$' then raise exception 'Invalid idempotency key' using errcode='22023'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Movement reason must be 1–500 characters' using errcode='22023'; end if;
 if p_reference is not null and length(p_reference)>100 then raise exception 'Movement reference must not exceed 100 characters' using errcode='22023'; end if;
 if p_lines is null or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'A stock movement must contain a JSON array of lines' using errcode='22023'; end if;
 if jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'A stock movement must contain 1–100 lines' using errcode='22023'; end if;
 if (p_movement_type in ('receipt','return','adjustment') and (p_source_location_id is not null or p_destination_location_id is null))
  or (p_movement_type='issue' and (p_source_location_id is null or p_destination_location_id is not null))
  or (p_movement_type='transfer' and (p_source_location_id is null or p_destination_location_id is null or p_source_location_id=p_destination_location_id)) then
  raise exception 'Invalid source/destination for movement type' using errcode='22023';
 end if;
 if p_source_location_id is not null and not exists(select 1 from public.storage_locations sl where sl.id=p_source_location_id and sl.hospital_id=p_hospital_id and sl.is_active) then raise exception 'Source location is not active in this hospital' using errcode='23503'; end if;
 if p_destination_location_id is not null and not exists(select 1 from public.storage_locations sl where sl.id=p_destination_location_id and sl.hospital_id=p_hospital_id and sl.is_active) then raise exception 'Destination location is not active in this hospital' using errcode='23503'; end if;
 if exists(select 1 from jsonb_array_elements(p_lines) e(value) group by e.value->>'item_id',coalesce(e.value->>'batch_id','') having count(*)>1) then raise exception 'Duplicate item/batch lines are not allowed' using errcode='22023'; end if;

 -- Validate the complete payload before creating a posted movement.
 for v_line in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(v_line->'item_id') is distinct from 'string' or jsonb_typeof(v_line->'quantity') is distinct from 'number' then raise exception 'Each line requires an item_id and numeric quantity' using errcode='22023'; end if;
  v_item_id:=(v_line->>'item_id')::uuid; v_batch_id:=nullif(v_line->>'batch_id','')::uuid; v_quantity:=(v_line->>'quantity')::numeric;
  if v_quantity<=0 or v_quantity>999999999 or v_quantity<>round(v_quantity,3) then raise exception 'Line quantity must be positive with at most three decimal places' using errcode='22023'; end if;
  if not exists(select 1 from public.stock_items si where si.id=v_item_id and si.hospital_id=p_hospital_id and si.is_active) then raise exception 'Stock item is not active in this hospital' using errcode='23503'; end if;
  if v_batch_id is not null and not exists(select 1 from public.stock_batches sb where sb.id=v_batch_id and sb.hospital_id=p_hospital_id and sb.item_id=v_item_id and sb.is_active) then raise exception 'Batch does not belong to this item and hospital' using errcode='23503'; end if;
  if v_batch_id is not null and p_movement_type in ('issue','transfer') and exists(select 1 from public.stock_batches sb where sb.id=v_batch_id and sb.expires_on<current_date) then raise exception 'Expired stock cannot be issued or transferred' using errcode='23514'; end if;
 end loop;

 v_hash:=encode(extensions.digest(jsonb_build_object('hospital_id',p_hospital_id,'movement_type',p_movement_type,
  'source_location_id',p_source_location_id,'destination_location_id',p_destination_location_id,
  'reference',p_reference,'reason',trim(p_reason),'lines',p_lines)::text,'sha256'),'hex');
 insert into public.stock_movements(hospital_id,movement_type,source_location_id,destination_location_id,idempotency_key,request_hash,reference,reason,created_by)
 values(p_hospital_id,p_movement_type,p_source_location_id,p_destination_location_id,p_idempotency_key,v_hash,nullif(trim(p_reference),''),trim(p_reason),v_actor)
 on conflict(hospital_id,idempotency_key) do nothing returning id into v_movement_id;
 if v_movement_id is null then
  select sm.id,sm.request_hash into v_movement_id,v_existing_hash from public.stock_movements sm where sm.hospital_id=p_hospital_id and sm.idempotency_key=p_idempotency_key;
  if v_existing_hash<>v_hash then raise exception 'Idempotency key was already used for a different movement' using errcode='23505'; end if;
  return v_movement_id;
 end if;

 -- Create inbound balance rows, then lock all affected rows in one global order.
 insert into public.stock_balances(hospital_id,item_id,storage_location_id,batch_id,quantity)
 select p_hospital_id,(e.value->>'item_id')::uuid,loc.location_id,nullif(e.value->>'batch_id','')::uuid,0
 from jsonb_array_elements(p_lines) e(value)
 cross join (select p_source_location_id as location_id where p_source_location_id is not null
             union select p_destination_location_id where p_destination_location_id is not null) loc
 order by (e.value->>'item_id'),coalesce(e.value->>'batch_id',''),loc.location_id
 on conflict(hospital_id,item_id,storage_location_id,batch_id) do nothing;
 perform sb.id from public.stock_balances sb
 join jsonb_array_elements(p_lines) e(value) on sb.item_id=(e.value->>'item_id')::uuid and sb.batch_id is not distinct from nullif(e.value->>'batch_id','')::uuid
 where sb.hospital_id=p_hospital_id and (sb.storage_location_id=p_source_location_id or sb.storage_location_id=p_destination_location_id)
 order by sb.item_id,sb.batch_id nulls first,sb.storage_location_id for update of sb;

 for v_line in select value from jsonb_array_elements(p_lines) order by value->>'item_id',coalesce(value->>'batch_id','') loop
  v_line_number:=v_line_number+1; v_item_id:=(v_line->>'item_id')::uuid; v_batch_id:=nullif(v_line->>'batch_id','')::uuid; v_quantity:=(v_line->>'quantity')::numeric;
  insert into public.stock_movement_lines(hospital_id,movement_id,line_number,item_id,batch_id,quantity) values(p_hospital_id,v_movement_id,v_line_number,v_item_id,v_batch_id,v_quantity);
  if p_source_location_id is not null then
   update public.stock_balances set quantity=quantity-v_quantity,updated_at=now()
   where hospital_id=p_hospital_id and item_id=v_item_id and storage_location_id=p_source_location_id and batch_id is not distinct from v_batch_id and quantity>=v_quantity
   returning quantity into v_new_quantity;
   if not found then raise exception 'Insufficient stock for item % at source location',v_item_id using errcode='23514'; end if;
  end if;
  if p_destination_location_id is not null then
   update public.stock_balances set quantity=quantity+v_quantity,updated_at=now()
   where hospital_id=p_hospital_id and item_id=v_item_id and storage_location_id=p_destination_location_id and batch_id is not distinct from v_batch_id
   returning quantity into v_new_quantity;
   if not found then raise exception 'Destination balance could not be updated' using errcode='23514'; end if;
  end if;
 end loop;
 return v_movement_id;
end;
$$;

create or replace function public.post_stock_movement(
 p_hospital_id uuid,p_movement_type text,p_source_location_id uuid,p_destination_location_id uuid,
 p_idempotency_key text,p_reference text,p_reason text,p_lines jsonb
) returns uuid language sql security invoker set search_path='' as $$ select private.post_stock_movement($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function private.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb) to authenticated;
revoke all on function public.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb) to authenticated;
