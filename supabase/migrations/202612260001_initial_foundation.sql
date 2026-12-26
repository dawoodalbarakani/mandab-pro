create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{2,24}$'),
  name_ar text not null,
  name_en text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar','en')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  code text not null,
  name_ar text not null,
  name_en text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (hospital_id, id), unique (hospital_id, code)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  department_id uuid,
  parent_id uuid,
  code text not null,
  name_ar text not null,
  name_en text not null,
  location_type text not null check (location_type in ('building','floor','room','store','other')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (hospital_id, id), unique (hospital_id, code),
  foreign key (hospital_id, department_id) references public.departments(hospital_id, id),
  foreign key (hospital_id, parent_id) references public.locations(hospital_id, id)
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text not null,
  is_system boolean not null default true
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  scope_type text not null default 'hospital' check (scope_type in ('hospital','department','location')),
  scope_id uuid,
  assigned_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check ((scope_type = 'hospital' and scope_id is null) or (scope_type <> 'hospital' and scope_id is not null)),
  unique (hospital_id, user_id, role_id, scope_type, scope_id)
);

create index departments_hospital_idx on public.departments(hospital_id);
create index locations_hospital_department_idx on public.locations(hospital_id, department_id);
create index user_roles_user_hospital_idx on public.user_roles(user_id, hospital_id);

create or replace function private.has_hospital_permission(p_hospital_id uuid, p_permission_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    join public.profiles pr on pr.id = ur.user_id and pr.is_active
    where ur.user_id = (select auth.uid()) and ur.hospital_id = p_hospital_id
      and ur.scope_type = 'hospital' and ur.scope_id is null
      and p.code = p_permission_code
  );
$$;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.has_hospital_permission(uuid, text) from public, anon, authenticated;
grant execute on function private.has_hospital_permission(uuid, text) to authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_locale text;
  v_display_name text;
begin
  v_locale := case
    when new.raw_user_meta_data ->> 'preferred_locale' in ('ar', 'en')
      then new.raw_user_meta_data ->> 'preferred_locale'
    else 'ar'
  end;
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Hospital User'
  );
  insert into public.profiles(id, display_name, preferred_locale)
  values (new.id, v_display_name, v_locale)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();


alter table public.hospitals enable row level security;
alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.locations enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;

-- Supabase projects may grant broad default table privileges to client roles.
-- Revoke first, then grant only the operations used by the policies below.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
revoke all on all tables in schema public from public, anon, authenticated;
grant select on public.hospitals, public.profiles, public.roles, public.permissions,
  public.role_permissions, public.user_roles to authenticated;
grant update(display_name, preferred_locale) on public.profiles to authenticated;
grant select, insert, update, delete on public.departments, public.locations to authenticated;
grant insert, update, delete on public.user_roles to authenticated;


create policy "profiles_select_self" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_update_self" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "hospitals_select_member" on public.hospitals for select to authenticated using (exists (select 1 from public.user_roles ur join public.profiles pr on pr.id = ur.user_id and pr.is_active where ur.hospital_id = hospitals.id and ur.user_id = (select auth.uid())));
create policy "departments_select_scoped" on public.departments for select to authenticated using (private.has_hospital_permission(hospital_id, 'organization.read'));
create policy "departments_manage_scoped" on public.departments for all to authenticated using (private.has_hospital_permission(hospital_id, 'organization.manage')) with check (private.has_hospital_permission(hospital_id, 'organization.manage'));
create policy "locations_select_scoped" on public.locations for select to authenticated using (private.has_hospital_permission(hospital_id, 'organization.read'));
create policy "locations_manage_scoped" on public.locations for all to authenticated using (private.has_hospital_permission(hospital_id, 'organization.manage')) with check (private.has_hospital_permission(hospital_id, 'organization.manage'));
create policy "roles_read_authenticated" on public.roles for select to authenticated using (true);
create policy "permissions_read_authenticated" on public.permissions for select to authenticated using (true);
create policy "role_permissions_read_authenticated" on public.role_permissions for select to authenticated using (true);
create policy "user_roles_read_same_hospital" on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or private.has_hospital_permission(hospital_id, 'users.manage'));
create policy "user_roles_manage_same_hospital" on public.user_roles for all to authenticated using (private.has_hospital_permission(hospital_id, 'users.manage')) with check (private.has_hospital_permission(hospital_id, 'users.manage'));

insert into public.roles(code,name_ar,name_en) values
 ('hospital_admin','مدير النظام','Hospital administrator'),
 ('asset_manager','مسؤول الأصول','Asset manager'),
 ('inventory_manager','مسؤول المخزون','Inventory manager'),
 ('department_manager','مدير قسم','Department manager'),
 ('auditor','مدقق','Auditor'),
 ('staff','موظف','Staff') on conflict (code) do nothing;
insert into public.permissions(code,description) values
 ('organization.read','Read departments and locations'),
 ('organization.manage','Manage departments and locations'),
 ('users.manage','Manage user role assignments'),
 ('assets.read','Read asset records'),('assets.manage','Manage asset records'),
 ('custody.manage','Manage custody assignments'),('inventory.read','Read inventory'),
 ('inventory.manage','Manage inventory'),('audit.manage','Manage physical audits')
on conflict (code) do nothing;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code='hospital_admin')
   or (r.code='asset_manager' and p.code in ('organization.read','assets.read','assets.manage','custody.manage'))
   or (r.code='inventory_manager' and p.code in ('organization.read','inventory.read','inventory.manage'))
   or (r.code='department_manager' and p.code in ('organization.read','assets.read','inventory.read'))
   or (r.code='auditor' and p.code in ('organization.read','assets.read','inventory.read','audit.manage'))
on conflict do nothing;
