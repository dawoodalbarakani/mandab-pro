-- Stock physical counts are snapshots. They never change stock until a
-- reviewer explicitly approves a reconciliation disposition.
insert into public.permissions(code,description) values
 ('audit.reconcile','Approve stock audit reconciliation movements') on conflict(code) do update set description=excluded.description;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code in ('hospital_admin','inventory_manager') and p.code='audit.reconcile'
on conflict do nothing;

create table public.audit_sessions (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null,
 warehouse_id uuid not null, storage_location_id uuid,
 title text not null check(length(trim(title)) between 1 and 160),
 status text not null default 'open' check(status in ('open','submitted','completed','cancelled')),
 created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), opened_at timestamptz not null default now(),
 submitted_by uuid references public.profiles(id) on delete restrict, submitted_at timestamptz,
 completed_by uuid references public.profiles(id) on delete restrict, completed_at timestamptz,
 unique(hospital_id,id),
 foreign key(hospital_id,warehouse_id) references public.warehouses(hospital_id,id) on delete restrict,
 foreign key(hospital_id,warehouse_id,storage_location_id) references public.storage_locations(hospital_id,warehouse_id,id) on delete restrict,
 check((status in ('submitted','completed'))=(submitted_at is not null)),
 check((status='completed')=(completed_at is not null))
);
create table public.audit_count_lines (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, session_id uuid not null,
 item_id uuid not null, batch_id uuid, expected_location_id uuid not null,
 expected_quantity numeric(14,3) not null check(expected_quantity>=0), counted_quantity numeric(14,3) check(counted_quantity is null or counted_quantity>=0),
 observed_location_id uuid, scanned_identifier text check(scanned_identifier is null or length(scanned_identifier)<=120),
 notes text check(notes is null or length(notes)<=500), counted_by uuid references public.profiles(id) on delete restrict,
 counted_at timestamptz, created_at timestamptz not null default now(),
 unique(hospital_id,id), unique nulls not distinct(hospital_id,session_id,item_id,batch_id),
 foreign key(hospital_id,session_id) references public.audit_sessions(hospital_id,id) on delete restrict,
 foreign key(hospital_id,item_id) references public.stock_items(hospital_id,id) on delete restrict,
 foreign key(hospital_id,item_id,batch_id) references public.stock_batches(hospital_id,item_id,id) on delete restrict,
 foreign key(hospital_id,expected_location_id) references public.storage_locations(hospital_id,id) on delete restrict,
 foreign key(hospital_id,observed_location_id) references public.storage_locations(hospital_id,id) on delete restrict,
 check((counted_quantity is null and counted_by is null and counted_at is null)
    or (counted_quantity is not null and counted_by is not null and counted_at is not null))
);
create table public.audit_dispositions (
 id uuid primary key default gen_random_uuid(), hospital_id uuid not null, session_id uuid not null, line_id uuid not null,
 decision text not null check(decision in ('accept','reconcile','investigate')),
 reason text not null check(length(trim(reason)) between 1 and 500),
 approved_by uuid not null references public.profiles(id) on delete restrict, approved_at timestamptz not null default now(),
 quantity_movement_id uuid, location_movement_id uuid,
 unique(hospital_id,line_id),
 foreign key(hospital_id,session_id) references public.audit_sessions(hospital_id,id) on delete restrict,
 foreign key(hospital_id,line_id) references public.audit_count_lines(hospital_id,id) on delete restrict,
 foreign key(hospital_id,quantity_movement_id) references public.stock_movements(hospital_id,id) on delete restrict,
 foreign key(hospital_id,location_movement_id) references public.stock_movements(hospital_id,id) on delete restrict
);
create index audit_sessions_warehouse_status_idx on public.audit_sessions(hospital_id,warehouse_id,status,created_at desc);
create index audit_count_lines_session_idx on public.audit_count_lines(hospital_id,session_id,item_id);
create index audit_dispositions_session_idx on public.audit_dispositions(hospital_id,session_id,approved_at);

alter table public.audit_sessions enable row level security;
alter table public.audit_count_lines enable row level security;
alter table public.audit_dispositions enable row level security;
revoke all on table public.audit_sessions,public.audit_count_lines,public.audit_dispositions from public,anon,authenticated;
grant select on public.audit_sessions,public.audit_count_lines,public.audit_dispositions to authenticated;
create policy audit_sessions_read on public.audit_sessions for select to authenticated
 using(private.has_hospital_permission(hospital_id,'audit.manage') or private.has_hospital_permission(hospital_id,'inventory.read'));
create policy audit_count_lines_read on public.audit_count_lines for select to authenticated
 using(private.has_hospital_permission(hospital_id,'audit.manage') or private.has_hospital_permission(hospital_id,'inventory.read'));
create policy audit_dispositions_read on public.audit_dispositions for select to authenticated
 using(private.has_hospital_permission(hospital_id,'audit.manage') or private.has_hospital_permission(hospital_id,'inventory.read'));

create or replace function private.create_stock_audit_session(
 p_hospital_id uuid,p_warehouse_id uuid,p_storage_location_id uuid,p_title text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_session_id uuid;
begin
 if v_actor is null or not private.has_hospital_permission(p_hospital_id,'audit.manage') then raise exception 'Not authorized to open an audit in this hospital' using errcode='42501'; end if;
 if p_title is null or length(trim(p_title)) not between 1 and 160 then raise exception 'Audit title must be 1–160 characters' using errcode='22023'; end if;
 if not exists(select 1 from public.warehouses w where w.id=p_warehouse_id and w.hospital_id=p_hospital_id and w.is_active) then raise exception 'Warehouse is not active in this hospital' using errcode='23503'; end if;
 if p_storage_location_id is not null and not exists(select 1 from public.storage_locations sl where sl.id=p_storage_location_id and sl.hospital_id=p_hospital_id and sl.warehouse_id=p_warehouse_id and sl.is_active) then raise exception 'Audit location is not active in this warehouse' using errcode='23503'; end if;
 insert into public.audit_sessions(hospital_id,warehouse_id,storage_location_id,title,created_by)
 values(p_hospital_id,p_warehouse_id,p_storage_location_id,trim(p_title),v_actor) returning id into v_session_id;
 insert into public.audit_count_lines(hospital_id,session_id,item_id,batch_id,expected_location_id,expected_quantity)
 select p_hospital_id,v_session_id,sb.item_id,sb.batch_id,sb.storage_location_id,sb.quantity
 from public.stock_balances sb join public.storage_locations sl on sl.id=sb.storage_location_id and sl.hospital_id=sb.hospital_id
 where sb.hospital_id=p_hospital_id and sl.warehouse_id=p_warehouse_id and sb.quantity>0
  and (p_storage_location_id is null or sb.storage_location_id=p_storage_location_id);
 return v_session_id;
end;
$$;

create or replace function private.record_stock_audit_count(
 p_line_id uuid,p_counted_quantity numeric,p_observed_location_id uuid,p_scanned_identifier text,p_notes text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_hospital_id uuid; v_session_id uuid; v_warehouse_id uuid; v_status text; v_expected_location_id uuid;
begin
 if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
 select hospital_id,session_id,expected_location_id into v_hospital_id,v_session_id,v_expected_location_id from public.audit_count_lines where id=p_line_id;
 if not found then raise exception 'Audit count line not found' using errcode='P0002'; end if;
 if not private.has_hospital_permission(v_hospital_id,'audit.manage') then raise exception 'Not authorized to count this audit' using errcode='42501'; end if;
 select warehouse_id,status into v_warehouse_id,v_status from public.audit_sessions where id=v_session_id and hospital_id=v_hospital_id for update;
 if v_status<>'open' then raise exception 'Only open audits accept counts' using errcode='23514'; end if;
 perform 1 from public.audit_count_lines where id=p_line_id and hospital_id=v_hospital_id for update;
 if p_counted_quantity is null or p_counted_quantity<0 or p_counted_quantity>999999999 or p_counted_quantity<>round(p_counted_quantity,3) then raise exception 'Count must be non-negative with at most three decimal places' using errcode='22023'; end if;
 if p_scanned_identifier is not null and length(trim(p_scanned_identifier))>120 then raise exception 'Scanned identifier is too long' using errcode='22023'; end if;
 if p_notes is not null and length(trim(p_notes))>500 then raise exception 'Audit notes are too long' using errcode='22023'; end if;
 if p_observed_location_id is not null and not exists(select 1 from public.storage_locations sl where sl.id=p_observed_location_id and sl.hospital_id=v_hospital_id and sl.warehouse_id=v_warehouse_id and sl.is_active) then raise exception 'Observed location must be active in the audited warehouse' using errcode='23503'; end if;
 update public.audit_count_lines set counted_quantity=p_counted_quantity,observed_location_id=p_observed_location_id,
  scanned_identifier=nullif(trim(p_scanned_identifier),''),notes=nullif(trim(p_notes),''),counted_by=v_actor,counted_at=now()
 where id=p_line_id;
 return p_line_id;
end;
$$;

create or replace function private.submit_stock_audit_session(p_session_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_hospital_id uuid; v_status text;
begin
 if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
 select hospital_id,status into v_hospital_id,v_status from public.audit_sessions where id=p_session_id for update;
 if not found then raise exception 'Audit session not found' using errcode='P0002'; end if;
 if not private.has_hospital_permission(v_hospital_id,'audit.manage') then raise exception 'Not authorized to submit this audit' using errcode='42501'; end if;
 if v_status<>'open' then raise exception 'Only open audits can be submitted' using errcode='23514'; end if;
 if exists(select 1 from public.audit_count_lines where hospital_id=v_hospital_id and session_id=p_session_id and counted_quantity is null) then raise exception 'Every expected line must be counted before submission' using errcode='23514'; end if;
 update public.audit_sessions set status='submitted',submitted_by=v_actor,submitted_at=now() where id=p_session_id;
 return p_session_id;
end;
$$;

create or replace function private.approve_stock_audit_line(p_line_id uuid,p_decision text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid(); v_hospital_id uuid; v_session_id uuid; v_warehouse_id uuid; v_session_status text;
 v_item_id uuid; v_batch_id uuid; v_expected_location_id uuid; v_observed_location_id uuid;
 v_expected_quantity numeric(14,3); v_counted_quantity numeric(14,3); v_current_quantity numeric(14,3):=0; v_delta numeric(14,3);
 v_existing_decision text; v_quantity_movement_id uuid; v_location_movement_id uuid; v_location_id uuid;
 v_reason text;
begin
 if v_actor is null then raise exception 'Authentication is required' using errcode='42501'; end if;
 if p_decision not in ('accept','reconcile','investigate') then raise exception 'Invalid audit disposition' using errcode='22023'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Disposition reason must be 1–500 characters' using errcode='22023'; end if;
 select hospital_id,session_id into v_hospital_id,v_session_id from public.audit_count_lines where id=p_line_id;
 if not found then raise exception 'Audit count line not found' using errcode='P0002'; end if;
 if p_decision<>'reconcile' and not private.has_hospital_permission(v_hospital_id,'audit.manage') then raise exception 'Not authorized to approve this audit line' using errcode='42501'; end if;
 select warehouse_id,status into v_warehouse_id,v_session_status from public.audit_sessions where id=v_session_id and hospital_id=v_hospital_id for update;
 if v_session_status not in ('submitted','completed') then raise exception 'Audit session must be submitted before review' using errcode='23514'; end if;
 select item_id,batch_id,expected_location_id,coalesce(observed_location_id,expected_location_id),expected_quantity,counted_quantity
 into v_item_id,v_batch_id,v_expected_location_id,v_observed_location_id,v_expected_quantity,v_counted_quantity
 from public.audit_count_lines where id=p_line_id and hospital_id=v_hospital_id for update;
 if v_counted_quantity is null then raise exception 'Audit line has not been counted' using errcode='23514'; end if;
 select decision into v_existing_decision from public.audit_dispositions where hospital_id=v_hospital_id and line_id=p_line_id for update;
 if found then
  if v_existing_decision=p_decision then return p_line_id; end if;
  raise exception 'Audit line already has a different disposition' using errcode='23505';
 end if;
 if v_session_status='completed' then raise exception 'Audit session is already completed' using errcode='23514'; end if;
 if p_decision='reconcile' and (not private.has_hospital_permission(v_hospital_id,'audit.reconcile') or not private.has_hospital_permission(v_hospital_id,'inventory.manage')) then
  raise exception 'Reconciliation requires audit.reconcile and inventory.manage permissions' using errcode='42501';
 end if;
 v_reason:=left('Audit reconciliation: '||trim(p_reason),500);
 if p_decision='reconcile' then
  -- Lock the expected and observed balances in the same deterministic order as
  -- the stock ledger before comparing the live balance with the count.
  insert into public.stock_balances(hospital_id,item_id,storage_location_id,batch_id,quantity)
  select v_hospital_id,v_item_id,x.location_id,v_batch_id,0 from (values(v_expected_location_id),(v_observed_location_id)) x(location_id)
  order by x.location_id on conflict(hospital_id,item_id,storage_location_id,batch_id) do nothing;
  perform sb.id from public.stock_balances sb where sb.hospital_id=v_hospital_id and sb.item_id=v_item_id
   and sb.batch_id is not distinct from v_batch_id and sb.storage_location_id in (v_expected_location_id,v_observed_location_id)
  order by sb.item_id,sb.batch_id nulls first,sb.storage_location_id for update;
  select quantity into v_current_quantity from public.stock_balances where hospital_id=v_hospital_id and item_id=v_item_id
   and batch_id is not distinct from v_batch_id and storage_location_id=v_expected_location_id;
  v_delta:=v_counted_quantity-coalesce(v_current_quantity,0);
  if v_delta>0 then
   v_quantity_movement_id:=private.post_stock_movement(v_hospital_id,'adjustment',null,v_expected_location_id,
    'audit-'||p_line_id::text||'-qty-in',v_session_id::text,v_reason,
    jsonb_build_array(jsonb_build_object('item_id',v_item_id,'batch_id',v_batch_id,'quantity',v_delta)));
  elsif v_delta<0 then
   v_quantity_movement_id:=private.post_stock_movement(v_hospital_id,'issue',v_expected_location_id,null,
    'audit-'||p_line_id::text||'-qty-out',v_session_id::text,v_reason,
    jsonb_build_array(jsonb_build_object('item_id',v_item_id,'batch_id',v_batch_id,'quantity',abs(v_delta))));
  end if;
  if v_observed_location_id<>v_expected_location_id and v_counted_quantity>0 then
   v_location_movement_id:=private.post_stock_movement(v_hospital_id,'transfer',v_expected_location_id,v_observed_location_id,
    'audit-'||p_line_id::text||'-location',v_session_id::text,v_reason,
    jsonb_build_array(jsonb_build_object('item_id',v_item_id,'batch_id',v_batch_id,'quantity',v_counted_quantity)));
  end if;
 end if;
 insert into public.audit_dispositions(hospital_id,session_id,line_id,decision,reason,approved_by,quantity_movement_id,location_movement_id)
 values(v_hospital_id,v_session_id,p_line_id,p_decision,trim(p_reason),v_actor,v_quantity_movement_id,v_location_movement_id);
 if not exists(select 1 from public.audit_count_lines l left join public.audit_dispositions d on d.hospital_id=l.hospital_id and d.line_id=l.id
   where l.hospital_id=v_hospital_id and l.session_id=v_session_id and d.id is null) then
  update public.audit_sessions set status='completed',completed_by=v_actor,completed_at=now() where id=v_session_id;
 end if;
 return p_line_id;
end;
$$;

create or replace function public.create_stock_audit_session(p_hospital_id uuid,p_warehouse_id uuid,p_storage_location_id uuid,p_title text)
returns uuid language sql security invoker set search_path='' as $$ select private.create_stock_audit_session($1,$2,$3,$4); $$;
create or replace function public.record_stock_audit_count(p_line_id uuid,p_counted_quantity numeric,p_observed_location_id uuid,p_scanned_identifier text,p_notes text)
returns uuid language sql security invoker set search_path='' as $$ select private.record_stock_audit_count($1,$2,$3,$4,$5); $$;
create or replace function public.submit_stock_audit_session(p_session_id uuid)
returns uuid language sql security invoker set search_path='' as $$ select private.submit_stock_audit_session($1); $$;
create or replace function public.approve_stock_audit_line(p_line_id uuid,p_decision text,p_reason text)
returns uuid language sql security invoker set search_path='' as $$ select private.approve_stock_audit_line($1,$2,$3); $$;

revoke all on function private.create_stock_audit_session(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.record_stock_audit_count(uuid,numeric,uuid,text,text) from public,anon,authenticated;
revoke all on function private.submit_stock_audit_session(uuid) from public,anon,authenticated;
revoke all on function private.approve_stock_audit_line(uuid,text,text) from public,anon,authenticated;
grant execute on function private.create_stock_audit_session(uuid,uuid,uuid,text) to authenticated;
grant execute on function private.record_stock_audit_count(uuid,numeric,uuid,text,text) to authenticated;
grant execute on function private.submit_stock_audit_session(uuid) to authenticated;
grant execute on function private.approve_stock_audit_line(uuid,text,text) to authenticated;
revoke all on function public.create_stock_audit_session(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.record_stock_audit_count(uuid,numeric,uuid,text,text) from public,anon,authenticated;
revoke all on function public.submit_stock_audit_session(uuid) from public,anon,authenticated;
revoke all on function public.approve_stock_audit_line(uuid,text,text) from public,anon,authenticated;
grant execute on function public.create_stock_audit_session(uuid,uuid,uuid,text) to authenticated;
grant execute on function public.record_stock_audit_count(uuid,numeric,uuid,text,text) to authenticated;
grant execute on function public.submit_stock_audit_session(uuid) to authenticated;
grant execute on function public.approve_stock_audit_line(uuid,text,text) to authenticated;
