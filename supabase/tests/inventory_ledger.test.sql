begin;
select plan(44);
select has_table('public','item_categories','item categories table exists');
select has_table('public','stock_items','stock items table exists');
select has_table('public','warehouses','warehouses table exists');
select has_table('public','storage_locations','storage locations table exists');
select has_table('public','stock_batches','stock batches table exists');
select has_table('public','stock_balances','stock balances table exists');
select has_table('public','stock_movements','stock movements table exists');
select has_table('public','stock_movement_lines','stock movement lines table exists');
select has_table('public','stock_reorder_rules','stock reorder rules table exists');
select ok(not exists(select 1 from pg_policies where schemaname='public' and tablename in ('item_categories','stock_items','warehouses','storage_locations','stock_reorder_rules') and cmd='ALL'),'catalogue policies separate read and write actions');
select ok((select relrowsecurity from pg_class where oid='public.stock_items'::regclass),'stock items RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.stock_balances'::regclass),'stock balances RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.stock_movements'::regclass),'stock movements RLS enabled');
select ok((select relrowsecurity from pg_class where oid='public.stock_reorder_rules'::regclass),'stock reorder rules RLS enabled');
select ok(not has_table_privilege('anon','public.stock_items','SELECT'),'anonymous role cannot read stock catalogue');
select ok(not has_table_privilege('anon','public.stock_reorder_rules','SELECT'),'anonymous role cannot read reorder rules');
select ok(not has_table_privilege('authenticated','public.stock_balances','UPDATE'),'clients cannot directly update stock balances');
select ok(not has_table_privilege('authenticated','public.stock_movements','UPDATE'),'posted movement headers are immutable to clients');
select ok(not has_table_privilege('authenticated','public.stock_movement_lines','DELETE'),'posted movement lines are immutable to clients');
select ok(has_function_privilege('authenticated','public.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb)','EXECUTE'),'authenticated users can post through the stock RPC');
select ok(not has_function_privilege('anon','public.post_stock_movement(uuid,text,uuid,uuid,text,text,text,jsonb)','EXECUTE'),'anonymous users cannot post stock movements');
select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='stock_balances_unique_location_batch'),'stock balances have a unique location and batch key');
insert into public.hospitals(id,code,name_ar,name_en) values
 ('51000000-0000-4000-8000-000000000001','STOCK-A','مستشفى المخزون أ','Stock Hospital A'),
 ('52000000-0000-4000-8000-000000000001','STOCK-B','مستشفى المخزون ب','Stock Hospital B');
insert into auth.users(id,email) values
 ('61000000-0000-4000-8000-000000000001','stock-manager@example.test'),
 ('62000000-0000-4000-8000-000000000001','stock-outsider@example.test');
insert into public.departments(id,hospital_id,code,name_ar,name_en) values
 ('71000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','STORE','المستودعات','Stores');
insert into public.locations(id,hospital_id,department_id,code,name_ar,name_en,location_type) values
 ('81000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','MAIN','الموقع الرئيسي','Main location','store');
insert into public.user_roles(hospital_id,user_id,role_id,scope_type) values
 ('51000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001',(select id from public.roles where code='inventory_manager'),'hospital');
insert into public.item_categories(id,hospital_id,code,name_ar,name_en) values
 ('91000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','MED','مستهلكات طبية','Medical Consumables');
insert into public.item_categories(id,hospital_id,code,name_ar,name_en) values
 ('92000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000001','GEN','عام','General');
insert into public.stock_items(id,hospital_id,sku,category_id,name_ar,name_en,unit_code,reorder_level,created_by) values
 ('a1000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','GAUZE-001','91000000-0000-4000-8000-000000000001','شاش طبي','Medical gauze','box',5,'61000000-0000-4000-8000-000000000001'),
 ('a2000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000001','OTHER-001','92000000-0000-4000-8000-000000000001','صنف آخر','Other item','box',0,'62000000-0000-4000-8000-000000000001');
insert into public.warehouses(id,hospital_id,code,name_ar,name_en,base_location_id) values
 ('b1000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','MAIN-WH','المستودع الرئيسي','Main warehouse','81000000-0000-4000-8000-000000000001');
insert into public.storage_locations(id,hospital_id,warehouse_id,code,name_ar,name_en,location_type) values
 ('c1000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','A-01','رف أ١','Shelf A1','shelf'),
 ('c2000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','B-01','رف ب١','Shelf B1','shelf');
insert into public.stock_reorder_rules(hospital_id,item_id,storage_location_id,minimum_quantity,target_quantity,created_by) values
 ('51000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',5,12,'61000000-0000-4000-8000-000000000001');
insert into public.stock_batches(id,hospital_id,item_id,batch_number,expires_on) values
 ('d1000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','BATCH-2027',current_date+365),
 ('d2000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','BATCH-EXPIRED',current_date-1);
create temporary table stock_test_refs(key text primary key,id uuid not null);
grant select,insert on stock_test_refs to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
insert into stock_test_refs values('receipt',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001',
 'receipt-2026-0001','DEL-001','Initial stock',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":10}]'::jsonb));
reset role;
select is((select status from public.stock_movements where id=(select id from stock_test_refs where key='receipt')),'posted','receipt is posted atomically');
select is((select target_quantity from public.stock_reorder_rules where item_id='a1000000-0000-4000-8000-000000000001'),12::numeric,'reorder target is scoped to the stock item and location');
select is((select quantity from public.stock_balances where item_id='a1000000-0000-4000-8000-000000000001' and storage_location_id='c1000000-0000-4000-8000-000000000001'),10::numeric,'receipt increases destination balance');
set local role authenticated;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
insert into stock_test_refs values('receipt_retry',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001',
 'receipt-2026-0001','DEL-001','Initial stock',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":10}]'::jsonb));
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','receipt-2026-0001','DEL-001','Changed payload','[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":11}]'::jsonb)$$,'23505',null,'idempotency key cannot be reused for a different payload');
insert into stock_test_refs values('issue',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','issue','c1000000-0000-4000-8000-000000000001',null,
 'issue-2026-0001',null,'Ward supply issue',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":3}]'::jsonb));
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','issue','c1000000-0000-4000-8000-000000000001',null,'issue-2026-0002',null,'Over issue','[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":8}]'::jsonb)$$,'23514',null,'issue cannot make stock negative');
insert into stock_test_refs values('transfer',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','transfer','c1000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001',
 'transfer-2026-001',null,'Move between shelves',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb));
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','transfer','c1000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','transfer-2026-002',null,'Too much transfer','[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":99}]'::jsonb)$$,'23514',null,'transfer rolls back when source stock is insufficient');
insert into stock_test_refs values('return',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','return',null,'c1000000-0000-4000-8000-000000000001',
 'return-2026-0001',null,'Returned unused supplies',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb));
insert into stock_test_refs values('adjustment',public.post_stock_movement(
 '51000000-0000-4000-8000-000000000001','adjustment',null,'c1000000-0000-4000-8000-000000000001',
 'adjust-2026-0001',null,'Approved positive count correction',
 '[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d1000000-0000-4000-8000-000000000001","quantity":0.5}]'::jsonb));
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','issue','c1000000-0000-4000-8000-000000000001',null,'expired-2026-01',null,'Expired stock issue','[{"item_id":"a1000000-0000-4000-8000-000000000001","batch_id":"d2000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb)$$,'23514',null,'expired batches cannot be issued');
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','duplicate-2026-01',null,'Duplicate lines','[{"item_id":"a1000000-0000-4000-8000-000000000001","quantity":1},{"item_id":"a1000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb)$$,'22023',null,'duplicate item lines are rejected');
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','zero-qty-2026',null,'Zero quantity','[{"item_id":"a1000000-0000-4000-8000-000000000001","quantity":0}]'::jsonb)$$,'22023',null,'zero quantities are rejected');
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','precision-2026',null,'Bad precision','[{"item_id":"a1000000-0000-4000-8000-000000000001","quantity":1.0001}]'::jsonb)$$,'22023',null,'quantities over three decimal places are rejected');
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','missing-qty-2026',null,'Missing quantity','[{"item_id":"a1000000-0000-4000-8000-000000000001"}]'::jsonb)$$,'22023',null,'missing quantity fields are rejected');
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','null-lines-2026',null,'Null lines',null::jsonb)$$,'22023',null,'null movement line payloads are rejected');
reset role;
select is((select id from stock_test_refs where key='receipt'),(select id from stock_test_refs where key='receipt_retry'),'retry returns the original movement ID');
select is((select status from public.stock_movements where id=(select id from stock_test_refs where key='return')),'posted','returns add stock through the ledger');
select is((select status from public.stock_movements where id=(select id from stock_test_refs where key='adjustment')),'posted','positive adjustments are recorded as posted movements');
select is((select quantity from public.stock_balances where item_id='a1000000-0000-4000-8000-000000000001' and storage_location_id='c1000000-0000-4000-8000-000000000001'),6.5::numeric,'receipt, issue, transfer, return and adjustment balance correctly');
select is((select quantity from public.stock_balances where item_id='a1000000-0000-4000-8000-000000000001' and storage_location_id='c2000000-0000-4000-8000-000000000001'),2::numeric,'transfer credits destination balance');
select is((select count(*) from public.stock_movements where hospital_id='51000000-0000-4000-8000-000000000001'),5::bigint,'failed postings leave no partial movement headers');
select is((select count(*) from public.stock_movement_lines where hospital_id='51000000-0000-4000-8000-000000000001'),5::bigint,'posted movements retain their immutable lines');
select ok(not exists(select 1 from public.stock_balances where quantity<0),'no stock balance is negative');
set local role authenticated;
select set_config('request.jwt.claim.sub','62000000-0000-4000-8000-000000000001',true);
select throws_ok($$select public.post_stock_movement('51000000-0000-4000-8000-000000000001','receipt',null,'c1000000-0000-4000-8000-000000000001','unauthorized-2026',null,'Unauthorized','[{"item_id":"a1000000-0000-4000-8000-000000000001","quantity":1}]'::jsonb)$$,'42501',null,'users without inventory permission cannot post movements');
select is((select count(*) from public.stock_items where hospital_id='52000000-0000-4000-8000-000000000001'),0::bigint,'hospital data is isolated by RLS');
reset role;

select * from finish();
rollback;
