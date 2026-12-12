-- =============================================================================
-- End-to-end database workflow test.
-- Runs the full order lifecycle as the real demo users (via JWT claims + the
-- "authenticated" role), so Row Level Security and every RPC check is exercised.
-- Run with:  npm run test:db   (requires `supabase start` and seeded demo data)
-- The whole script runs in a transaction that is rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

create schema tests;
grant usage on schema tests to authenticated;

create table tests.ctx (k text primary key, v text);
grant select, insert, update on tests.ctx to authenticated;

create function tests.login(p_email text) returns void language plpgsql security definer as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_email;
  if v is null then raise exception 'test user % missing (run supabase db reset)', p_email; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, false);
end $$;

create function tests.put(p_k text, p_v text) returns void language sql as $$
  insert into tests.ctx values (p_k, p_v) on conflict (k) do update set v = excluded.v $$;
create function tests.get(p_k text) returns text language sql as $$ select v from tests.ctx where k = p_k $$;
create function tests.uid(p_k text) returns uuid language sql as $$ select v::uuid from tests.ctx where k = p_k $$;

create function tests.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'ASSERTION FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

-- Expects the SQL to raise an error containing p_fragment.
create function tests.throws(p_sql text, p_fragment text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(lower(p_fragment) in lower(sqlerrm)) > 0 then
      raise notice 'ok - % (error: %)', p_msg, sqlerrm;
      return;
    end if;
    raise exception 'ASSERTION FAILED: % — unexpected error: %', p_msg, sqlerrm;
  end;
  raise exception 'ASSERTION FAILED: % — no error raised', p_msg;
end $$;
grant execute on all functions in schema tests to authenticated;

-- Fixture lookups (as postgres)
select tests.put('colour', (select id::text from public.companies where name = 'Demo Anodizing & Coating'));
select tests.put('supA', (select id::text from public.companies where name = 'Demo Aluminium Supplier A'));
select tests.put('supB', (select id::text from public.companies where name = 'Demo Aluminium Supplier B'));
select tests.put('maker', (select id::text from public.companies where name = 'Demo Window Works'));
select tests.put('s_2tb', (select id::text from public.section_master where code = 'DEMO-01'));
select tests.put('s_2tt', (select id::text from public.section_master where code = 'DEMO-02'));
select tests.put('s_of',  (select id::text from public.section_master where code = 'DEMO-03'));
select tests.put('s_d04', (select id::text from public.section_master where code = 'DEMO-04'));
select tests.put('z60', (select id::text from public.size_master where size_mm = 60));
select tests.put('z75', (select id::text from public.size_master where size_mm = 75));

-- ---------------------------------------------------------------------------
-- 1. Window maker creates a draft with the sample bill and submits it
-- ---------------------------------------------------------------------------
select tests.login('maker@demo.local');
set role authenticated;

select tests.throws($$select public.save_order_draft(null, '{}'::jsonb,
  jsonb_build_array(jsonb_build_object('section_id', tests.get('s_d04'), 'size_id', tests.get('z75'),
                                       'length_feet', 10, 'pieces', 1)))$$,
  'not available in that size', 'unmapped item/size combination is rejected');

select tests.put('order', public.save_order_draft(null,
  jsonb_build_object('customer_name', 'Test Site', 'colour_party_company_id', tests.get('colour'),
                     'requested_processing_type', 'ANODIZING', 'requested_colour', 'Bronze'),
  jsonb_build_array(
    jsonb_build_object('section_id', tests.get('s_2tb'), 'size_id', tests.get('z60'), 'length_feet', 15, 'pieces', 3),
    jsonb_build_object('section_id', tests.get('s_2tb'), 'size_id', tests.get('z60'), 'length_feet', 12, 'pieces', 7),
    jsonb_build_object('section_id', tests.get('s_2tt'), 'size_id', tests.get('z60'), 'length_feet', 18, 'pieces', 5),
    jsonb_build_object('section_id', tests.get('s_of'),  'size_id', tests.get('z75'), 'length_feet', 15, 'pieces', 10)
  ), 'idem-order-1')::text);

-- Same idempotency key returns the same draft (duplicate submission protection)
select tests.check(public.save_order_draft(null, '{}'::jsonb, '[]'::jsonb, 'idem-order-1') = tests.uid('order'),
                   'repeated create with same idempotency key returns the same order');
-- ...but that call replaced the lines with an empty list, so save the bill again
select public.save_order_draft(tests.uid('order'),
  jsonb_build_object('customer_name', 'Test Site', 'colour_party_company_id', tests.get('colour'),
                     'requested_processing_type', 'ANODIZING', 'requested_colour', 'Bronze'),
  jsonb_build_array(
    jsonb_build_object('section_id', tests.get('s_2tb'), 'size_id', tests.get('z60'), 'length_feet', 15, 'pieces', 3),
    jsonb_build_object('section_id', tests.get('s_2tb'), 'size_id', tests.get('z60'), 'length_feet', 12, 'pieces', 7),
    jsonb_build_object('section_id', tests.get('s_2tt'), 'size_id', tests.get('z60'), 'length_feet', 18, 'pieces', 5),
    jsonb_build_object('section_id', tests.get('s_of'),  'size_id', tests.get('z75'), 'length_feet', 15, 'pieces', 10)
  ));

select tests.check((select count(*) = 4 from public.order_items where order_id = tests.uid('order')),
                   'same item + size with different lengths stored as separate lines');
select tests.check((select total_pieces = 25 and total_running_feet = 369 from public.order_overview where id = tests.uid('order')),
                   'totals: 25 pieces, 369 running feet');
select tests.check((select sum(running_feet) = 129 and sum(pieces) = 10 from public.order_item_progress
                     where order_id = tests.uid('order') and section_name = '2 Track Bottom'),
                   '2 Track Bottom summary: 10 pieces, 129 running feet');
select tests.put('L1', (select id::text from public.order_items where order_id = tests.uid('order') and line_no = 1));
select tests.put('L2', (select id::text from public.order_items where order_id = tests.uid('order') and line_no = 2));
select tests.put('L3', (select id::text from public.order_items where order_id = tests.uid('order') and line_no = 3));
select tests.put('L4', (select id::text from public.order_items where order_id = tests.uid('order') and line_no = 4));

reset role;
select tests.login('colour@demo.local');
set role authenticated;
select tests.check((select count(*) = 0 from public.orders where id = tests.uid('order')),
                   'colour party cannot see the order while it is a draft');

reset role;
select tests.login('maker@demo.local');
set role authenticated;
select public.submit_order(tests.uid('order'));
select tests.check((select status = 'SUBMITTED' from public.orders where id = tests.uid('order')), 'order submitted');
select tests.throws($$select public.submit_order(tests.uid('order'))$$, 'already been submitted',
                    'double submission is rejected');
select tests.throws($$select public.save_order_draft(tests.uid('order'), '{}'::jsonb, '[]'::jsonb)$$,
                    'only draft orders', 'submitted order lines can no longer be edited');

-- ---------------------------------------------------------------------------
-- 2. Multi-supplier allocation with over-allocation guard
-- ---------------------------------------------------------------------------
select public.allocate_order_items(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L1'), 'supplier_company_id', tests.get('supA'), 'pieces', 3),
  jsonb_build_object('order_item_id', tests.get('L2'), 'supplier_company_id', tests.get('supA'), 'pieces', 4),
  jsonb_build_object('order_item_id', tests.get('L2'), 'supplier_company_id', tests.get('supB'), 'pieces', 3),
  jsonb_build_object('order_item_id', tests.get('L3'), 'supplier_company_id', tests.get('supB'), 'pieces', 5),
  jsonb_build_object('order_item_id', tests.get('L4'), 'supplier_company_id', tests.get('supA'), 'pieces', 6),
  jsonb_build_object('order_item_id', tests.get('L4'), 'source', 'OWN_STOCK', 'pieces', 4)
), 'idem-alloc-1');
select tests.check(public.allocate_order_items(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L1'), 'supplier_company_id', tests.get('supA'), 'pieces', 3)), 'idem-alloc-1') = 0,
  'replayed allocation request is ignored');
select tests.throws($$select public.allocate_order_items(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L1'), 'supplier_company_id', tests.get('supB'), 'pieces', 1)))$$,
  'only 0 piece', 'over-allocation is rejected');
select tests.check((select status = 'SUPPLIER_REVIEW' from public.orders where id = tests.uid('order')), 'status SUPPLIER_REVIEW');

-- ---------------------------------------------------------------------------
-- 3. Supplier privacy and responses
-- ---------------------------------------------------------------------------
reset role;
select tests.login('supplier2@demo.local');
set role authenticated;
select tests.check((select count(*) = 2 from public.supplier_allocations where order_id = tests.uid('order')),
                   'supplier B sees only its own 2 allocations');
select tests.check((select count(*) = 2 from public.order_items where order_id = tests.uid('order')),
                   'supplier B sees only the 2 lines allocated to it');
select tests.check((select count(*) = 0 from public.order_status_history where order_id = tests.uid('order')),
                   'supplier cannot read order status history');
select tests.throws($$select public.allocate_order_items(tests.uid('order'), '[]'::jsonb)$$,
                    'not available for your company type', 'supplier cannot allocate');
reset role;
select tests.put('aB_L2', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L2') and supplier_company_id = tests.uid('supB')));
select tests.put('aB_L3', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L3') and supplier_company_id = tests.uid('supB')));
select tests.put('aA_L1', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L1') and supplier_company_id = tests.uid('supA')));
select tests.put('aA_L2', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L2') and supplier_company_id = tests.uid('supA')));
select tests.put('aA_L4', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L4') and supplier_company_id = tests.uid('supA')));
select tests.put('aOwn',  (select id::text from public.supplier_allocations where order_item_id = tests.uid('L4') and source = 'OWN_STOCK'));
select tests.login('supplier2@demo.local');
set role authenticated;
select tests.throws(format($$select public.respond_to_allocation(%L, 'ACCEPT')$$, tests.get('aA_L1')),
                    'not found', 'supplier B cannot answer supplier A''s allocation');
select public.respond_to_allocation(tests.uid('aB_L2'), 'ACCEPT', null, null, 250, 'PER_KG');
select tests.throws(format($$select public.respond_to_allocation(%L, 'REJECT')$$, tests.get('aB_L3')),
                    'reason', 'rejection requires a reason');
select public.respond_to_allocation(tests.uid('aB_L3'), 'REJECT', null, 'Out of stock');

reset role;
select tests.login('supplier1@demo.local');
set role authenticated;
select tests.check((select count(*) = 0 from public.supplier_allocation_rates where allocation_id = tests.uid('aB_L2')),
                   'supplier A cannot see supplier B''s rate');
select public.respond_to_allocations(jsonb_build_array(
  jsonb_build_object('allocation_id', tests.get('aA_L1'), 'decision', 'ACCEPT'),
  jsonb_build_object('allocation_id', tests.get('aA_L2'), 'decision', 'PARTIAL', 'confirmed_pieces', 2,
                     'remarks', 'Only 2 in stock'),
  jsonb_build_object('allocation_id', tests.get('aA_L4'), 'decision', 'ACCEPT')));
select tests.throws(format($$select public.respond_to_allocation(%L, 'ACCEPT')$$, tests.get('aA_L1')),
                    'already been answered', 'second response is rejected');

reset role;
select tests.check((select status = 'REQUIRES_REALLOCATION' from public.orders where id = tests.uid('order')),
                   'status REQUIRES_REALLOCATION after partial + rejection');

-- ---------------------------------------------------------------------------
-- 4. Reallocation of rejected / unfilled quantity
-- ---------------------------------------------------------------------------
select tests.login('maker@demo.local');
set role authenticated;
select tests.check((select unallocated_pieces = 2 from public.order_item_progress where order_item_id = tests.uid('L2')),
                   'line 2 shows 2 unallocated pieces');
select tests.check((select count(*) = 1 from public.supplier_allocation_rates where allocation_id = tests.uid('aB_L2')),
                   'window maker can see the rate entered by its supplier');
select public.allocate_order_items(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L2'), 'supplier_company_id', tests.get('supB'), 'pieces', 2,
                     'previous_allocation_id', tests.get('aA_L2')),
  jsonb_build_object('order_item_id', tests.get('L3'), 'supplier_company_id', tests.get('supA'), 'pieces', 5,
                     'previous_allocation_id', tests.get('aB_L3'))));
select tests.check((select status = 'PARTIALLY_ACCEPTED' from public.orders where id = tests.uid('order')), 'status PARTIALLY_ACCEPTED');
reset role;
select tests.put('aB_L2b', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L2') and supplier_company_id = tests.uid('supB') and status = 'PENDING'));
select tests.put('aA_L3', (select id::text from public.supplier_allocations where order_item_id = tests.uid('L3') and supplier_company_id = tests.uid('supA')));

select tests.login('supplier1@demo.local');
set role authenticated;
select public.respond_to_allocation(tests.uid('aA_L3'), 'ACCEPT');
reset role;
select tests.login('supplier2@demo.local');
set role authenticated;
select public.respond_to_allocation(tests.uid('aB_L2b'), 'ACCEPT');
reset role;
select tests.check((select status = 'SUPPLIER_CONFIRMED' from public.orders where id = tests.uid('order')), 'status SUPPLIER_CONFIRMED');
select tests.check((select count(*) = 2 from public.allocation_events where allocation_id = tests.uid('aB_L3')),
                   'allocation history kept for the rejected allocation');

-- ---------------------------------------------------------------------------
-- 5. Material ready and pickups (supplier warehouse + window maker workshop)
-- ---------------------------------------------------------------------------
select tests.login('supplier1@demo.local');
set role authenticated;
select public.mark_allocation_ready(tests.uid('aA_L1'), 3);
select public.mark_allocation_ready(tests.uid('aA_L2'), 2);
select public.mark_allocation_ready(tests.uid('aA_L3'), 5);
select public.mark_allocation_ready(tests.uid('aA_L4'), 6);
select tests.throws(format($$select public.mark_allocation_ready(%L, 7)$$, tests.get('aA_L4')),
                    'at most', 'cannot mark more than confirmed as ready');
reset role;
select tests.login('supplier2@demo.local');
set role authenticated;
select public.mark_allocation_ready(tests.uid('aB_L2'), 3);
select public.mark_allocation_ready(tests.uid('aB_L2b'), 2);

reset role;
select tests.login('colour@demo.local');
set role authenticated;
select tests.check((select count(*) = 7 from public.supplier_allocations where order_id = tests.uid('order')),
                   'colour party sees the 7 accepted allocations but not the rejected one');
select tests.throws(format($$select public.create_pickup_batch(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supA'),
    'items', jsonb_build_array(jsonb_build_object('allocation_id', tests.get('aB_L2'), 'expected_pieces', 1)))),
  'not held by the selected supplier', 'pickup source must hold the material');
select tests.put('P1', public.create_pickup_batch(tests.uid('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supA'),
    'assigned_person_name', 'Driver Ram', 'vehicle_number', 'GJ-01-0000',
    'items', jsonb_build_array(
      jsonb_build_object('allocation_id', tests.get('aA_L1'), 'expected_pieces', 3),
      jsonb_build_object('allocation_id', tests.get('aA_L2'), 'expected_pieces', 2),
      jsonb_build_object('allocation_id', tests.get('aA_L3'), 'expected_pieces', 5),
      jsonb_build_object('allocation_id', tests.get('aA_L4'), 'expected_pieces', 6))), 'idem-p1')::text);
select tests.check(public.create_pickup_batch(tests.uid('order'), '{}'::jsonb, 'idem-p1') = tests.uid('P1'),
                   'replayed pickup creation returns the same batch');
select tests.throws(format($$select public.create_pickup_batch(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supA'),
    'items', jsonb_build_array(jsonb_build_object('allocation_id', tests.get('aA_L1'), 'expected_pieces', 1)))),
  'only 0 piece', 'cannot schedule more than ready and unscheduled');
select tests.put('P2', public.create_pickup_batch(tests.uid('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supB'), 'otp_required', false,
    'items', jsonb_build_array(
      jsonb_build_object('allocation_id', tests.get('aB_L2'), 'expected_pieces', 3),
      jsonb_build_object('allocation_id', tests.get('aB_L2b'), 'expected_pieces', 2))))::text);
select tests.put('P3', public.create_pickup_batch(tests.uid('order'),
  jsonb_build_object('source_type', 'WINDOW_MAKER_WORKSHOP',
    'items', jsonb_build_array(jsonb_build_object('allocation_id', tests.get('aOwn'), 'expected_pieces', 4))))::text);
select tests.check((select count(*) = 0 from public.verification_codes where entity_id = tests.uid('P1')),
                   'colour party cannot read the pickup OTP');
reset role;
select tests.check((select status = 'PICKUP_IN_PROGRESS' from public.orders where id = tests.uid('order')), 'status PICKUP_IN_PROGRESS');
select tests.check((select material_owner_company_id = tests.uid('maker') and allocation_id = tests.uid('aA_L4')
                      from public.pickup_batch_items where pickup_batch_id = tests.uid('P1') and order_item_id = tests.uid('L4')),
                   'material owner (window maker) stored separately from pickup source (supplier A)');

select tests.login('supplier1@demo.local');
set role authenticated;
select tests.put('P1_otp', (select code from public.verification_codes where entity_id = tests.uid('P1')));
select tests.check(tests.get('P1_otp') ~ '^\d{6}$', 'supplier A (holder) can read the 6-digit pickup OTP');
select tests.check((select count(*) = 0 from public.pickup_batches where id = tests.uid('P2')),
                   'supplier A cannot see supplier B''s pickup');
reset role;

select tests.login('colour@demo.local');
set role authenticated;
select tests.put('P1_items', (select json_agg(json_build_object('item_id', id,
  'picked_pieces', case when order_item_id = tests.uid('L3') then 4 else expected_pieces end))::text
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P1')));
select tests.check((public.confirm_pickup(tests.uid('P1'), tests.get('P1_items')::jsonb, '000000x') ->> 'ok')::boolean = false,
                   'wrong OTP is refused');
reset role;
select tests.check((select attempts = 1 from public.verification_codes where entity_id = tests.uid('P1')),
                   'failed OTP attempt is persisted');
select tests.login('colour@demo.local');
set role authenticated;
select tests.check((public.confirm_pickup(tests.uid('P1'), tests.get('P1_items')::jsonb, tests.get('P1_otp')) ->> 'ok')::boolean,
                   'pickup confirmed with OTP (line 3 short by 1)');
reset role;
select tests.check((select status = 'PARTIALLY_PICKED' from public.supplier_allocations where id = tests.uid('aA_L3')),
                   'allocation with a short pickup is PARTIALLY_PICKED');

-- remaining 1 piece of line 3 in a second batch
select tests.login('colour@demo.local');
set role authenticated;
select tests.throws(format($$select public.create_pickup_batch(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supA'),
    'items', jsonb_build_array(jsonb_build_object('allocation_id', tests.get('aA_L3'), 'expected_pieces', 2)))),
  'only 1 piece', 'remaining pickup limited to unpicked quantity');
select tests.put('P4', public.create_pickup_batch(tests.uid('order'),
  jsonb_build_object('source_type', 'SUPPLIER_WAREHOUSE', 'source_company_id', tests.get('supA'), 'otp_required', false,
    'items', jsonb_build_array(jsonb_build_object('allocation_id', tests.get('aA_L3'), 'expected_pieces', 1))))::text);
reset role;

-- source companies confirm their own handover without OTP
select tests.login('supplier2@demo.local');
set role authenticated;
select public.confirm_pickup(tests.uid('P2'), (select json_agg(json_build_object('item_id', id, 'picked_pieces', expected_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P2'))::jsonb);
reset role;
select tests.login('maker@demo.local');
set role authenticated;
select tests.put('P3_otp', (select code from public.verification_codes where entity_id = tests.uid('P3')));
select public.confirm_pickup(tests.uid('P3'), (select json_agg(json_build_object('item_id', id, 'picked_pieces', expected_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P3'))::jsonb);
reset role;
select tests.login('colour@demo.local');
set role authenticated;
select public.confirm_pickup(tests.uid('P4'), (select json_agg(json_build_object('item_id', id, 'picked_pieces', 1))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P4'))::jsonb);

-- ---------------------------------------------------------------------------
-- 6. Material receipt (partial, then complete)
-- ---------------------------------------------------------------------------
select public.confirm_pickup_receipt(tests.uid('P1'), (select json_agg(json_build_object('item_id', id,
  'received_pieces', case when order_item_id = tests.uid('L4') then 5 else picked_pieces end))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P1'))::jsonb);
select tests.check((select status = 'PARTIALLY_RECEIVED' from public.pickup_batches where id = tests.uid('P1')),
                   'pickup partially received');
select tests.throws(format($$select public.confirm_pickup_receipt(%L, %L::jsonb)$$, tests.get('P1'),
  (select json_agg(json_build_object('item_id', id, 'received_pieces', 7)) from public.pickup_batch_items
    where pickup_batch_id = tests.uid('P1') and order_item_id = tests.uid('L4'))),
  'between', 'cannot receive more than picked');
select public.confirm_pickup_receipt(tests.uid('P1'), (select json_agg(json_build_object('item_id', id, 'received_pieces', picked_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P1'))::jsonb);
select public.confirm_pickup_receipt(tests.uid('P2'), (select json_agg(json_build_object('item_id', id, 'received_pieces', picked_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P2'))::jsonb);
select public.confirm_pickup_receipt(tests.uid('P3'), (select json_agg(json_build_object('item_id', id, 'received_pieces', picked_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P3'))::jsonb);
select public.confirm_pickup_receipt(tests.uid('P4'), (select json_agg(json_build_object('item_id', id, 'received_pieces', picked_pieces))
  from public.pickup_batch_items where pickup_batch_id = tests.uid('P4'))::jsonb);
reset role;
select tests.check((select status = 'MATERIAL_RECEIVED' from public.orders where id = tests.uid('order')), 'status MATERIAL_RECEIVED');
select tests.check((select count(*) = 0 from public.supplier_allocations
                     where order_id = tests.uid('order') and status not in ('CLOSED', 'REJECTED')),
                   'every non-rejected allocation is CLOSED after full receipt');

-- ---------------------------------------------------------------------------
-- 7. Processing: partial output, rejection, rework, completion
-- ---------------------------------------------------------------------------
select tests.login('colour@demo.local');
set role authenticated;
select public.start_processing(tests.uid('order'), 'ANODIZING', 'Bronze', 'AB-12', '15 micron');
select tests.throws($$select public.start_processing(tests.uid('order'), 'ANODIZING', 'Bronze')$$, 'already started',
                    'processing cannot be started twice');
select public.record_processing_output(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L1'), 'completed', 3),
  jsonb_build_object('order_item_id', tests.get('L2'), 'completed', 7)), null, 'idem-proc-1');
select public.record_processing_output(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L1'), 'completed', 3)), null, 'idem-proc-1');
select tests.check((select completed_pieces = 3 from public.order_item_processing where order_item_id = tests.uid('L1')),
                   'replayed processing output is not double counted');
select tests.throws(format($$select public.record_processing_output(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_array(jsonb_build_object('order_item_id', tests.get('L3'), 'completed', 6))),
  'waiting for processing', 'cannot process more than received');
select tests.throws(format($$select public.record_processing_output(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_array(jsonb_build_object('order_item_id', tests.get('L4'), 'completed', 8, 'rejected', 2))),
  'remarks', 'rejected pieces need remarks');
select public.record_processing_output(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L3'), 'completed', 5),
  jsonb_build_object('order_item_id', tests.get('L4'), 'completed', 8, 'rejected', 2, 'remarks', 'Scratched')));
reset role;
select tests.check((select status = 'PROCESSING_COMPLETED' from public.orders where id = tests.uid('order')),
                   'status PROCESSING_COMPLETED (rejected pieces counted as processed)');
select tests.login('colour@demo.local');
set role authenticated;
select public.mark_rework(tests.uid('L4'), 1, 'Re-anodize one scratched piece');
reset role;
select tests.check((select status = 'PROCESSING' from public.orders where id = tests.uid('order')),
                   'rework moves the order back to PROCESSING');
select tests.login('colour@demo.local');
set role authenticated;
select public.record_processing_output(tests.uid('order'), jsonb_build_array(
  jsonb_build_object('order_item_id', tests.get('L4'), 'completed', 1)));
reset role;
select tests.check((select status = 'COMPLETED' from public.processing_details where order_id = tests.uid('order')),
                   'processing COMPLETED');

-- ---------------------------------------------------------------------------
-- 8. Ready, dispatch, delivery with OTP, completion
-- ---------------------------------------------------------------------------
select tests.login('colour@demo.local');
set role authenticated;
select tests.throws(format($$select public.create_dispatch(%L, %L::jsonb)$$, tests.get('order'),
  jsonb_build_object('items', jsonb_build_array(jsonb_build_object('order_item_id', tests.get('L1'), 'pieces', 1)))),
  'only 0 ready', 'cannot dispatch before marking ready');
select public.mark_ready_for_delivery(tests.uid('order'), (select json_agg(json_build_object('order_item_id', order_item_id,
  'pieces', completed_pieces)) from public.order_item_processing where order_id = tests.uid('order'))::jsonb);
reset role;
select tests.check((select status = 'READY_FOR_DELIVERY' from public.orders where id = tests.uid('order')), 'status READY_FOR_DELIVERY');
select tests.login('colour@demo.local');
set role authenticated;
select tests.put('D1', public.create_dispatch(tests.uid('order'), jsonb_build_object('driver_name', 'Driver Shyam',
  'items', jsonb_build_array(
    jsonb_build_object('order_item_id', tests.get('L1'), 'pieces', 3),
    jsonb_build_object('order_item_id', tests.get('L2'), 'pieces', 7),
    jsonb_build_object('order_item_id', tests.get('L3'), 'pieces', 5))))::text);
select tests.put('D2', public.create_dispatch(tests.uid('order'), jsonb_build_object(
  'items', jsonb_build_array(jsonb_build_object('order_item_id', tests.get('L4'), 'pieces', 9))))::text);
reset role;
select tests.check((select status = 'DISPATCHED' from public.orders where id = tests.uid('order')), 'status DISPATCHED');

select tests.login('maker@demo.local');
set role authenticated;
select tests.put('D1_otp', (select code from public.verification_codes where entity_id = tests.uid('D1')));
reset role;
select tests.login('colour@demo.local');
set role authenticated;
select tests.check((public.confirm_delivery(tests.uid('D1'), '999999x') ->> 'ok')::boolean = false, 'wrong delivery OTP refused');
select tests.check((public.confirm_delivery(tests.uid('D1'), tests.get('D1_otp'), 'Site supervisor') ->> 'ok')::boolean,
                   'delivery 1 confirmed with OTP');
reset role;
select tests.check((select status = 'DISPATCHED' from public.orders where id = tests.uid('order')),
                   'order stays DISPATCHED while a delivery is outstanding');
select tests.login('maker@demo.local');
set role authenticated;
select tests.throws($$select public.complete_order(tests.uid('order'))$$, 'fully delivered', 'cannot complete before delivery');
select public.confirm_delivery(tests.uid('D2'), null, 'Self');
select tests.check((select status = 'DELIVERED' from public.orders where id = tests.uid('order')), 'status DELIVERED');
select public.complete_order(tests.uid('order'), 'All good');
select tests.check((select status = 'COMPLETED' from public.orders where id = tests.uid('order')), 'status COMPLETED');

-- ---------------------------------------------------------------------------
-- 9. Reconciliation and history
-- ---------------------------------------------------------------------------
select tests.check((select sum(pieces) filter (where movement_type = 'PICKED_UP') = 25
                       and sum(pieces) filter (where movement_type = 'RECEIVED') = 25
                       and sum(pieces) filter (where movement_type = 'DELIVERED') = 24
                      from public.material_movements where order_id = tests.uid('order')),
                   'ledger: 25 picked, 25 received, 24 delivered');
select tests.check((select received_pieces = 25 and completed_pieces = 24 and rejected_pieces = 1 and delivered_pieces = 24
                      from public.order_overview where id = tests.uid('order')),
                   'overview reconciles: 25 received = 24 delivered + 1 rejected');
select tests.check((select count(*) >= 10 and bool_and(changed_by is not null and actor_name is not null and actor_company_name is not null)
                      from public.order_status_history
                     where order_id = tests.uid('order')),
                   'every status change recorded with the user who caused it');
reset role;
select tests.check((select count(*) > 0 from public.notifications n
                      join public.user_profiles p on p.id = n.user_id
                     where p.email = 'supplier1@demo.local' and n.type = 'NEW_ALLOCATION'),
                   'supplier received new-allocation notification');
reset role;
select tests.login('maker@demo.local');
set role authenticated;
select tests.check((select count(*) = 0 from public.audit_logs), 'non-admin cannot read audit logs');
reset role;
select tests.login('admin@demo.local');
set role authenticated;
select tests.check((select count(*) > 0 from public.audit_logs where order_id = tests.uid('order')), 'admin reads audit logs');
select tests.check((select count(*) = 8 from public.supplier_allocations where order_id = tests.uid('order')),
                   'admin sees every allocation');
reset role;

select tests.check(not has_table_privilege('anon', 'public.orders', 'select'), 'anon has no access to orders');
reset role;

\echo ''
\echo 'ALL DATABASE WORKFLOW TESTS PASSED'
rollback;
