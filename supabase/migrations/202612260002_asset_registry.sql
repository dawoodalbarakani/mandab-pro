create table public.asset_categories (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  code text not null,
  name_ar text not null,
  name_en text not null,
  is_active boolean not null default true,
  unique (hospital_id, id), unique (hospital_id, code)
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  asset_tag text not null check (asset_tag = upper(trim(asset_tag)) and asset_tag ~ '^[A-Z0-9][A-Z0-9._/-]{1,63}$'),
  category_id uuid not null,
  description text not null check (length(trim(description)) between 1 and 500),
  manufacturer text,
  model text,
  serial_number text,
  acquisition_date date,
  acquisition_cost numeric(14,2) check (acquisition_cost is null or acquisition_cost >= 0),
  condition text not null check (condition in ('new','good','fair','poor','unusable')),
  status text not null check (status in ('active','in_storage','under_maintenance','retired','disposed')),
  location_id uuid not null,
  qr_lookup_id uuid not null default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, id), unique (hospital_id, asset_tag), unique (qr_lookup_id),
  foreign key (hospital_id, category_id) references public.asset_categories(hospital_id, id),
  foreign key (hospital_id, location_id) references public.locations(hospital_id, id)
);

create table public.asset_events (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  asset_id uuid not null,
  event_type text not null check (event_type in ('created','updated','status_changed','location_changed','condition_changed')),
  event_data jsonb not null default '{}'::jsonb,
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (hospital_id, asset_id) references public.assets(hospital_id, id)
);

create index assets_hospital_status_idx on public.assets(hospital_id,status);
create index assets_hospital_location_idx on public.assets(hospital_id,location_id);
create index assets_hospital_category_idx on public.assets(hospital_id,category_id);
create index asset_events_asset_created_idx on public.asset_events(asset_id,created_at desc);

create or replace function private.enforce_asset_identity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id
    or new.hospital_id is distinct from old.hospital_id
    or new.qr_lookup_id is distinct from old.qr_lookup_id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Asset identity and origin fields are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger assets_enforce_identity before update on public.assets
for each row execute function private.enforce_asset_identity();

create or replace function private.touch_asset_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger assets_touch_updated_at before update on public.assets
for each row execute function private.touch_asset_updated_at();

create or replace function private.record_asset_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_type text;
begin
  if tg_op = 'INSERT' then
    insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
    values(new.hospital_id,new.id,'created',jsonb_build_object('asset_tag',new.asset_tag,'status',new.status,'location_id',new.location_id),auth.uid());
    return new;
  end if;
  v_type := case
    when old.status is distinct from new.status then 'status_changed'
    when old.location_id is distinct from new.location_id then 'location_changed'
    when old.condition is distinct from new.condition then 'condition_changed'
    else 'updated' end;
  insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
  values(new.hospital_id,new.id,v_type,jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new)),auth.uid());
  return new;
end;
$$;
create trigger assets_record_event after insert or update on public.assets
for each row execute function private.record_asset_event();

alter table public.asset_categories enable row level security;
alter table public.assets enable row level security;
alter table public.asset_events enable row level security;

revoke all on table public.asset_categories, public.assets, public.asset_events
  from public, anon, authenticated;
grant select, insert, update, delete on public.asset_categories to authenticated;
grant select, insert, update on public.assets to authenticated;
grant select on public.asset_events to authenticated;

create policy "asset_categories_read" on public.asset_categories for select to authenticated using (private.has_hospital_permission(hospital_id,'assets.read'));
create policy "asset_categories_manage" on public.asset_categories for all to authenticated using (private.has_hospital_permission(hospital_id,'assets.manage')) with check (private.has_hospital_permission(hospital_id,'assets.manage'));
create policy "assets_read" on public.assets for select to authenticated using (private.has_hospital_permission(hospital_id,'assets.read'));
create policy "assets_insert" on public.assets for insert to authenticated with check (private.has_hospital_permission(hospital_id,'assets.manage'));
create policy "assets_update" on public.assets for update to authenticated using (private.has_hospital_permission(hospital_id,'assets.manage')) with check (private.has_hospital_permission(hospital_id,'assets.manage'));
create policy "asset_events_read" on public.asset_events for select to authenticated using (private.has_hospital_permission(hospital_id,'assets.read'));
