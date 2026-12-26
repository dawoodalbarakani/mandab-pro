begin;
select plan(25);
select has_table('public','audit_sessions','audit sessions table exists');
select has_table('public','audit_count_lines','audit count lines table exists');
select has_table('public','audit_dispositions','audit dispositions table exists');
select ok((select relrowsecurity from pg_class where oid='public.audit_sessions'::regclass),'audit session RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.audit_count_lines'::regclass),'audit count RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.audit_dispositions'::regclass),'audit disposition RLS enabled');
select ok(not has_table_privilege('anon','public.audit_sessions','SELECT'),'anonymous users cannot read audits');
select ok(not has_table_privilege('authenticated','public.audit_count_lines','INSERT'),'clients cannot create audit lines directly');
select ok(not has_table_privilege('authenticated','public.audit_dispositions','UPDATE'),'clients cannot alter audit decisions directly');
select ok(has_function_privilege('authenticated','public.create_stock_audit_session(uuid,uuid,uuid,text)','EXECUTE'),'authenticated users can open audits through RPC');
select ok(not has_function_privilege('anon','public.approve_stock_audit_line(uuid,text,text)','EXECUTE'),'anonymous users cannot approve audit lines');
select ok(exists(select 1 from public.role_permissions rp join public.roles r on r.id=rp.role_id join public.permissions p on p.id=rp.permission_id where r.code='inventory_manager' and p.code='audit.reconcile'),'inventory managers have the reconciliation permission');

insert into public.hospitals(id,code,name_ar,name_en) values
 ('53000000-0000-4000-8000-000000000001','AUDIT-A','مستشفى الجرد','Audit Hospital');
insert into auth.users(id,email) values
 ('63000000-0000-4000-8000-000000000001','auditor@example.test'),
 ('63000000-0000-4000-8000-000000000002','inventory-manager@example.test'),
 ('63000000-0000-4000-8000-000000000003','audit-outsider@example.test');
insert into public.departments(id,hospital_id,code,name_ar,name_en) values
 ('73000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','AUDIT','الجرد','Audit');
insert into public.locations(id,hospital_id,department_id,code,name_ar,name_en,location_type) values
 ('83000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','AUDIT-BASE','موقع الجرد','Audit base','store');
insert into public.user_roles(hospital_id,user_id,role_id,scope_type) values
 ('53000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',(select id from public.roles where code='auditor'),'hospital'),
 ('53000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000002',(select id from public.roles where code='inventory_manager'),'hospital');
insert into public.item_categories(id,hospital_id,code,name_ar,name_en) values
 ('93000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','AUD-CAT','مستهلكات','Consumables');
insert into public.stock_items(id,hospital_id,sku,category_id,name_ar,name_en,unit_code,created_by) values
 ('a3000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','AUD-ITEM','93000000-0000-4000-8000-000000000001','كمامات','Masks','box','63000000-0000-4000-8000-000000000002');
insert into public.warehouses(id,hospital_id,code,name_ar,name_en,base_location_id) values
 ('b3000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','AUD-WH','مستودع الجرد','Audit warehouse','83000000-0000-4000-8000-000000000001');
insert into public.storage_locations(id,hospital_id,warehouse_id,code,name_ar,name_en,location_type) values
 ('c3000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','AUD-A','رف أ','Shelf A','shelf'),
 ('c4000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','AUD-B','رف ب','Shelf B','shelf');
insert into public.stock_balances(hospital_id,item_id,storage_location_id,quantity) values
 ('53000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',5);
create temporary table audit_test_refs(key text primary key,id uuid not null);
grant select,insert on audit_test_refs to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000001',true);
insert into audit_test_refs values('session',public.create_stock_audit_session(
 '53000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001',null,'Quarterly store count'));
select is((select count(*) from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),1::bigint,'audit opens with a snapshot of positive stock balances');
select throws_ok($$select public.submit_stock_audit_session((select id from audit_test_refs where key='session'))$$,'23514',null,'audit cannot be submitted before all expected lines are counted');
select throws_ok($$select public.record_stock_audit_count((select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),-1,null,null,null)$$,'22023',null,'negative counts are rejected');
select public.record_stock_audit_count((select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),3,'c4000000-0000-4000-8000-000000000001','AUD-ITEM','Found on shelf B');
select public.submit_stock_audit_session((select id from audit_test_refs where key='session'));
select is((select status from public.audit_sessions where id=(select id from audit_test_refs where key='session')),'submitted','completed counts move the session to submitted');
select is((select quantity from public.stock_balances where item_id='a3000000-0000-4000-8000-000000000001' and storage_location_id='c3000000-0000-4000-8000-000000000001'),5::numeric,'counting does not mutate stock before approval');
select throws_ok($$select public.approve_stock_audit_line((select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),'reconcile','Reconcile count')$$,'42501',null,'auditor cannot reconcile stock without inventory reconciliation permission');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000002',true);
select public.approve_stock_audit_line((select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),'reconcile','Approved physical count');
select public.approve_stock_audit_line((select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session')),'reconcile','Approved physical count');
reset role;
select is((select status from public.audit_sessions where id=(select id from audit_test_refs where key='session')),'completed','approved dispositions complete the audit session');
select is((select quantity from public.stock_balances where item_id='a3000000-0000-4000-8000-000000000001' and storage_location_id='c3000000-0000-4000-8000-000000000001'),0::numeric,'quantity discrepancy is reconciled from the expected location');
select is((select quantity from public.stock_balances where item_id='a3000000-0000-4000-8000-000000000001' and storage_location_id='c4000000-0000-4000-8000-000000000001'),3::numeric,'misplaced counted stock is transferred to the observed location');
select ok((select quantity_movement_id is not null and location_movement_id is not null from public.audit_dispositions where line_id=(select id from public.audit_count_lines where session_id=(select id from audit_test_refs where key='session'))),'disposition links both stock reconciliation movements');
select is((select count(*) from public.stock_movements where hospital_id='53000000-0000-4000-8000-000000000001'),2::bigint,'audit reconciliation creates normal immutable stock movements');
select ok(not exists(select 1 from public.stock_balances where hospital_id='53000000-0000-4000-8000-000000000001' and quantity<0),'audit reconciliation preserves non-negative balances');
set local role authenticated;
select set_config('request.jwt.claim.sub','63000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.audit_sessions where hospital_id='53000000-0000-4000-8000-000000000001'),0::bigint,'users without audit permissions cannot read audit sessions');
reset role;
select * from finish();
rollback;
