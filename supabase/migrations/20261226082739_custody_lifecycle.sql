-- Custody records are immutable to clients. All state changes run through
-- authenticated RPC wrappers and private, permission-checked transactions.
alter table public.assets
  add column current_custodian_user_id uuid references public.profiles(id) on delete restrict;
alter table public.asset_events drop constraint asset_events_event_type_check;
alter table public.asset_events add constraint asset_events_event_type_check
  check (event_type in ('created','updated','status_changed','location_changed','condition_changed',
    'custody_requested','custody_acknowledged','custody_returned','custody_cancelled'));

create table public.custody_assignments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  asset_id uuid not null,
  recipient_user_id uuid not null references public.profiles(id) on delete restrict,
  recipient_department_id uuid,
  status text not null default 'pending_acknowledgment'
    check (status in ('pending_acknowledgment','active','superseded','returned','cancelled')),
  reason text not null check (length(trim(reason)) between 1 and 500),
  issued_by uuid not null references public.profiles(id) on delete restrict,
  issued_at timestamptz not null default now(),
  acknowledged_by uuid references public.profiles(id) on delete restrict,
  acknowledged_at timestamptz,
  returned_by uuid references public.profiles(id) on delete restrict,
  returned_at timestamptz,
  return_reason text,
  cancelled_by uuid references public.profiles(id) on delete restrict,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, id),
  foreign key (hospital_id, asset_id) references public.assets(hospital_id, id) on delete restrict,
  foreign key (hospital_id, recipient_department_id) references public.departments(hospital_id, id) on delete restrict,
  check ((status in ('pending_acknowledgment','cancelled') and acknowledged_by is null and acknowledged_at is null)
    or (status in ('active','superseded','returned') and acknowledged_by is not null and acknowledged_at is not null)),
  check ((status = 'returned') = (returned_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check ((status = 'returned') = (return_reason is not null)),
  check ((status = 'cancelled') = (cancel_reason is not null))
);
create unique index custody_one_pending_per_asset on public.custody_assignments(hospital_id,asset_id)
  where status = 'pending_acknowledgment';
create unique index custody_one_active_per_asset on public.custody_assignments(hospital_id,asset_id)
  where status = 'active';
create index custody_recipient_status_idx on public.custody_assignments(hospital_id,recipient_user_id,status,created_at desc);
create index custody_asset_history_idx on public.custody_assignments(hospital_id,asset_id,created_at desc);

insert into public.permissions(code,description) values
  ('custody.read','Read custody assignments'),
  ('custody.manage','Create, cancel, and manage custody assignments')
on conflict (code) do update set description = excluded.description;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r join public.permissions p on p.code in ('custody.read','custody.manage')
where r.code in ('hospital_admin','asset_manager') on conflict do nothing;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r join public.permissions p on p.code='custody.read'
where r.code in ('department_manager','auditor') on conflict do nothing;

-- Keep custody projection and asset identity fields server-controlled.
revoke all on table public.assets from public,anon,authenticated;
grant select on public.assets to authenticated;
grant insert(hospital_id,asset_tag,category_id,description,manufacturer,model,serial_number,
  acquisition_date,acquisition_cost,condition,status,location_id) on public.assets to authenticated;
grant update(asset_tag,category_id,description,manufacturer,model,serial_number,
  acquisition_date,acquisition_cost,condition,status,location_id) on public.assets to authenticated;

alter table public.custody_assignments enable row level security;
revoke all on table public.custody_assignments from public,anon,authenticated;
grant select on public.custody_assignments to authenticated;
create policy "custody_read_scoped_or_recipient" on public.custody_assignments for select to authenticated
  using (private.has_hospital_permission(hospital_id,'custody.read') or recipient_user_id=(select auth.uid()));

create or replace function private.create_custody_handover(
  p_hospital_id uuid,p_asset_id uuid,p_recipient_user_id uuid,p_recipient_department_id uuid,p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_asset_status text;
  v_assignment_id uuid;
begin
  if v_actor is null or not private.has_hospital_permission(p_hospital_id,'custody.manage') then
    raise exception 'Not authorized to manage custody in this hospital' using errcode='42501';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 500 then
    raise exception 'Custody handover reason must be 1–500 characters' using errcode='22023';
  end if;
  if not exists (select 1 from public.user_roles ur join public.profiles pr on pr.id=ur.user_id and pr.is_active
    where ur.hospital_id=p_hospital_id and ur.user_id=p_recipient_user_id) then
    raise exception 'Recipient is not an active member of this hospital' using errcode='42501';
  end if;
  if p_recipient_department_id is not null and not exists (
    select 1 from public.departments d where d.id=p_recipient_department_id and d.hospital_id=p_hospital_id and d.is_active
  ) then raise exception 'Recipient department is not active in this hospital' using errcode='23503'; end if;
  -- Every transition locks the asset first, serializing concurrent handovers.
  select a.status into v_asset_status from public.assets a
    where a.id=p_asset_id and a.hospital_id=p_hospital_id for update;
  if not found then raise exception 'Asset does not exist in this hospital' using errcode='23503'; end if;
  if v_asset_status in ('retired','disposed') then
    raise exception 'Retired or disposed assets cannot be assigned' using errcode='23514';
  end if;
  if exists (select 1 from public.custody_assignments ca where ca.hospital_id=p_hospital_id
    and ca.asset_id=p_asset_id and ca.status='pending_acknowledgment') then
    raise exception 'An asset already has a pending handover' using errcode='23505';
  end if;
  insert into public.custody_assignments(hospital_id,asset_id,recipient_user_id,recipient_department_id,status,reason,issued_by)
    values (p_hospital_id,p_asset_id,p_recipient_user_id,p_recipient_department_id,'pending_acknowledgment',trim(p_reason),v_actor)
    returning id into v_assignment_id;
  insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
    values (p_hospital_id,p_asset_id,'custody_requested',jsonb_build_object('assignment_id',v_assignment_id,
      'recipient_user_id',p_recipient_user_id,'recipient_department_id',p_recipient_department_id,'reason',trim(p_reason)),v_actor);
  return v_assignment_id;
end;
$$;

create or replace function private.acknowledge_custody_handover(p_assignment_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_hospital_id uuid;
  v_asset_id uuid;
  v_recipient_user_id uuid;
  v_status text;
  v_previous_user_id uuid;
  v_previous_assignment_id uuid;
begin
  if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
  select ca.hospital_id,ca.asset_id into v_hospital_id,v_asset_id
    from public.custody_assignments ca where ca.id=p_assignment_id;
  if not found then raise exception 'Custody assignment not found' using errcode='P0002'; end if;
  perform 1 from public.assets a where a.id=v_asset_id and a.hospital_id=v_hospital_id for update;
  if not found then raise exception 'Asset not found' using errcode='P0002'; end if;
  select ca.status,ca.recipient_user_id into v_status,v_recipient_user_id
    from public.custody_assignments ca where ca.id=p_assignment_id for update;
  if v_status <> 'pending_acknowledgment' then
    raise exception 'Only a pending handover can be acknowledged' using errcode='23514';
  end if;
  if v_recipient_user_id <> v_actor and not private.has_hospital_permission(v_hospital_id,'custody.manage') then
    raise exception 'Only the assigned recipient or a custody manager can acknowledge' using errcode='42501';
  end if;
  select ca.id,ca.recipient_user_id into v_previous_assignment_id,v_previous_user_id
    from public.custody_assignments ca
    where ca.hospital_id=v_hospital_id and ca.asset_id=v_asset_id and ca.status='active'
    order by ca.id for update;
  update public.custody_assignments set status='superseded',updated_at=now()
    where hospital_id=v_hospital_id and asset_id=v_asset_id and status='active';
  update public.custody_assignments set status='active',acknowledged_by=v_actor,acknowledged_at=now(),updated_at=now()
    where id=p_assignment_id;
  update public.assets set current_custodian_user_id=v_recipient_user_id
    where id=v_asset_id and hospital_id=v_hospital_id;
  insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
    values (v_hospital_id,v_asset_id,'custody_acknowledged',jsonb_build_object(
      'assignment_id',p_assignment_id,'previous_assignment_id',v_previous_assignment_id,
      'previous_custodian_user_id',v_previous_user_id,'current_custodian_user_id',v_recipient_user_id),v_actor);
  return p_assignment_id;
end;
$$;

create or replace function private.return_custody_assignment(p_assignment_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_hospital_id uuid;
  v_asset_id uuid;
  v_recipient_user_id uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 500 then
    raise exception 'Return reason must be 1–500 characters' using errcode='22023';
  end if;
  select ca.hospital_id,ca.asset_id into v_hospital_id,v_asset_id
    from public.custody_assignments ca where ca.id=p_assignment_id;
  if not found then raise exception 'Custody assignment not found' using errcode='P0002'; end if;
  perform 1 from public.assets a where a.id=v_asset_id and a.hospital_id=v_hospital_id for update;
  if not found then raise exception 'Asset not found' using errcode='P0002'; end if;
  select ca.status,ca.recipient_user_id into v_status,v_recipient_user_id
    from public.custody_assignments ca where ca.id=p_assignment_id for update;
  if v_status <> 'active' then raise exception 'Only active custody can be returned' using errcode='23514'; end if;
  if v_recipient_user_id <> v_actor and not private.has_hospital_permission(v_hospital_id,'custody.manage') then
    raise exception 'Only the current custodian or a custody manager can return this asset' using errcode='42501';
  end if;
  update public.custody_assignments set status='returned',returned_by=v_actor,returned_at=now(),
    return_reason=trim(p_reason),updated_at=now() where id=p_assignment_id;
  update public.assets set current_custodian_user_id=null where id=v_asset_id and hospital_id=v_hospital_id;
  insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
    values (v_hospital_id,v_asset_id,'custody_returned',jsonb_build_object(
      'assignment_id',p_assignment_id,'recipient_user_id',v_recipient_user_id,'reason',trim(p_reason)),v_actor);
  return p_assignment_id;
end;
$$;

create or replace function private.cancel_custody_handover(p_assignment_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_hospital_id uuid;
  v_asset_id uuid;
  v_issuer_id uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 500 then
    raise exception 'Cancellation reason must be 1–500 characters' using errcode='22023';
  end if;
  select ca.hospital_id,ca.asset_id into v_hospital_id,v_asset_id
    from public.custody_assignments ca where ca.id=p_assignment_id;
  if not found then raise exception 'Custody assignment not found' using errcode='P0002'; end if;
  perform 1 from public.assets a where a.id=v_asset_id and a.hospital_id=v_hospital_id for update;
  if not found then raise exception 'Asset not found' using errcode='P0002'; end if;
  select ca.status,ca.issued_by into v_status,v_issuer_id
    from public.custody_assignments ca where ca.id=p_assignment_id for update;
  if v_status <> 'pending_acknowledgment' then
    raise exception 'Only a pending handover can be cancelled' using errcode='23514';
  end if;
  if v_issuer_id <> v_actor and not private.has_hospital_permission(v_hospital_id,'custody.manage') then
    raise exception 'Only the issuer or a custody manager can cancel this handover' using errcode='42501';
  end if;
  update public.custody_assignments set status='cancelled',cancelled_by=v_actor,cancelled_at=now(),
    cancel_reason=trim(p_reason),updated_at=now() where id=p_assignment_id;
  insert into public.asset_events(hospital_id,asset_id,event_type,event_data,actor_id)
    values (v_hospital_id,v_asset_id,'custody_cancelled',
      jsonb_build_object('assignment_id',p_assignment_id,'reason',trim(p_reason)),v_actor);
  return p_assignment_id;
end;
$$;

-- Public RPC wrappers are invoker-rights. They only delegate to private
-- transaction helpers that independently validate the authenticated actor.
create or replace function public.create_custody_handover(
  p_hospital_id uuid,p_asset_id uuid,p_recipient_user_id uuid,p_recipient_department_id uuid,p_reason text
) returns uuid language sql security invoker set search_path = ''
as $$ select private.create_custody_handover($1,$2,$3,$4,$5); $$;
create or replace function public.acknowledge_custody_handover(p_assignment_id uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select private.acknowledge_custody_handover($1); $$;
create or replace function public.return_custody_assignment(p_assignment_id uuid,p_reason text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.return_custody_assignment($1,$2); $$;
create or replace function public.cancel_custody_handover(p_assignment_id uuid,p_reason text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.cancel_custody_handover($1,$2); $$;

revoke all on function private.create_custody_handover(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.acknowledge_custody_handover(uuid) from public,anon,authenticated;
revoke all on function private.return_custody_assignment(uuid,text) from public,anon,authenticated;
revoke all on function private.cancel_custody_handover(uuid,text) from public,anon,authenticated;
grant execute on function private.create_custody_handover(uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function private.acknowledge_custody_handover(uuid) to authenticated;
grant execute on function private.return_custody_assignment(uuid,text) to authenticated;
grant execute on function private.cancel_custody_handover(uuid,text) to authenticated;

revoke all on function public.create_custody_handover(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.acknowledge_custody_handover(uuid) from public,anon,authenticated;
revoke all on function public.return_custody_assignment(uuid,text) from public,anon,authenticated;
revoke all on function public.cancel_custody_handover(uuid,text) from public,anon,authenticated;
grant execute on function public.create_custody_handover(uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.acknowledge_custody_handover(uuid) to authenticated;
grant execute on function public.return_custody_assignment(uuid,text) to authenticated;
grant execute on function public.cancel_custody_handover(uuid,text) to authenticated;
