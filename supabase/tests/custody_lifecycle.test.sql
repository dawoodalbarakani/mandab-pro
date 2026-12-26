begin;
select plan(26);

select has_table('public','custody_assignments','custody assignments table exists');
select ok((select relrowsecurity from pg_class where oid='public.custody_assignments'::regclass),'custody RLS enabled');
select ok(not has_table_privilege('authenticated','public.custody_assignments','INSERT'),'clients cannot insert custody rows directly');
select ok(not has_table_privilege('authenticated','public.custody_assignments','UPDATE'),'clients cannot update custody rows directly');
select ok(not has_function_privilege('anon','public.create_custody_handover(uuid,uuid,uuid,uuid,text)','EXECUTE'),'anonymous role cannot call custody RPCs');
select ok(has_function_privilege('authenticated','public.create_custody_handover(uuid,uuid,uuid,uuid,text)','EXECUTE'),'authenticated role can call custody RPCs');

insert into public.hospitals(id,code,name_ar,name_en) values
 ('50000000-0000-4000-8000-000000000001','CUSTODY-A','مستشفى اختبار أ','Custody Hospital A'),
 ('50000000-0000-4000-8000-000000000002','CUSTODY-B','مستشفى اختبار ب','Custody Hospital B');
insert into auth.users(id,email) values
 ('60000000-0000-4000-8000-000000000001','issuer@example.test'),
 ('60000000-0000-4000-8000-000000000002','recipient@example.test'),
 ('60000000-0000-4000-8000-000000000003','intruder@example.test'),
 ('60000000-0000-4000-8000-000000000004','outsider@example.test');
insert into public.departments(id,hospital_id,code,name_ar,name_en) values
 ('70000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','ICU','العناية المركزة','ICU');
insert into public.locations(id,hospital_id,department_id,code,name_ar,name_en,location_type) values
 ('80000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','ICU-STORE','مخزن العناية','ICU Store','store');
insert into public.asset_categories(id,hospital_id,code,name_ar,name_en) values
 ('90000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','MED-EQ','أجهزة طبية','Medical Equipment');
insert into public.assets(id,hospital_id,asset_tag,category_id,description,condition,status,location_id,created_by) values
 ('a0000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','CUST-001','90000000-0000-4000-8000-000000000001','Infusion pump','good','active','80000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001'),
 ('a0000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','CUST-002','90000000-0000-4000-8000-000000000001','Retired monitor','poor','retired','80000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001');
insert into public.user_roles(hospital_id,user_id,role_id,scope_type) values
 ('50000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',(select id from public.roles where code='hospital_admin'),'hospital'),
 ('50000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002',(select id from public.roles where code='staff'),'hospital'),
 ('50000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003',(select id from public.roles where code='staff'),'hospital'),
 ('50000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000004',(select id from public.roles where code='staff'),'hospital');
create temporary table custody_test_refs (key text primary key, id uuid not null);
grant select, insert on custody_test_refs to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
insert into custody_test_refs(key,id) values ('first', public.create_custody_handover(
 '50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 '60000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','Initial assignment'));
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='first')),'pending_acknowledgment','new handover starts pending');
select is((select current_custodian_user_id from public.assets where id='a0000000-0000-4000-8000-000000000001'),null::uuid,'pending handover does not replace current custodian');
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.custody_assignments where id=(select id from custody_test_refs where key='first')),1::bigint,'recipient can read their own pending assignment');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000002',true);
select public.acknowledge_custody_handover((select id from custody_test_refs where key='first'));
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='first')),'active','recipient acknowledgment activates assignment');
select is((select current_custodian_user_id from public.assets where id='a0000000-0000-4000-8000-000000000001'),'60000000-0000-4000-8000-000000000002'::uuid,'acknowledgment updates current custodian projection');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
insert into custody_test_refs(key,id) values ('second', public.create_custody_handover(
 '50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 '60000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000001','Shift handover'));
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='first')),'active','previous custodian remains active while next handover is pending');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.custody_assignments where id=(select id from custody_test_refs where key='second')),0::bigint,'recipient cannot read another user assignment');
select throws_ok($$select public.acknowledge_custody_handover((select id from custody_test_refs where key='second'))$$,'42501',null,'non-recipient cannot acknowledge another handover');
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='first')),'active','rejected acknowledgment leaves previous custody intact');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000003',true);
select public.acknowledge_custody_handover((select id from custody_test_refs where key='second'));
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='first')),'superseded','new acknowledgment supersedes prior assignment');
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='second')),'active','new recipient becomes active custodian');
select is((select count(*) from public.custody_assignments where asset_id='a0000000-0000-4000-8000-000000000001' and status='active'),1::bigint,'asset has exactly one active custodian');
select is((select current_custodian_user_id from public.assets where id='a0000000-0000-4000-8000-000000000001'),'60000000-0000-4000-8000-000000000003'::uuid,'current custodian changes only after acknowledgment');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000003',true);
select public.return_custody_assignment((select id from custody_test_refs where key='second'),'Returned to central store');
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='second')),'returned','active custodian can return the asset');
select is((select current_custodian_user_id from public.assets where id='a0000000-0000-4000-8000-000000000001'),null::uuid,'return clears current custodian projection');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
insert into custody_test_refs(key,id) values ('third', public.create_custody_handover(
 '50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 '60000000-0000-4000-8000-000000000002',null,'Cancelled handover'));
select public.cancel_custody_handover((select id from custody_test_refs where key='third'),'Shift plan changed');
reset role;
select is((select status from public.custody_assignments where id=(select id from custody_test_refs where key='third')),'cancelled','issuer can cancel a pending handover');

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
insert into custody_test_refs(key,id) values ('fourth', public.create_custody_handover(
 '50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 '60000000-0000-4000-8000-000000000002',null,'Pending handover'));
select throws_ok($$select public.create_custody_handover('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003',null,'Duplicate pending')$$,'23505',null,'only one pending handover is allowed per asset');
select public.cancel_custody_handover((select id from custody_test_refs where key='fourth'),'Test cleanup');
reset role;
select ok((select count(*) from public.asset_events where asset_id='a0000000-0000-4000-8000-000000000001' and event_type in ('custody_requested','custody_acknowledged','custody_returned','custody_cancelled')) >= 9,'custody transitions are recorded in asset event history');


set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
select throws_ok($$select public.create_custody_handover('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000004',null,'Cross hospital target')$$,'42501',null,'recipient must belong to the same hospital');
select throws_ok($$select public.create_custody_handover('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002',null,'Retired asset')$$,'23514',null,'retired assets cannot be assigned');
reset role;
select * from finish();
rollback;
