-- =============================================================================
-- Migration 4: order and supplier-allocation workflow (public RPC functions)
-- Every function authorises the caller, validates input and runs in a single
-- transaction with row locks to prevent over-allocation and double updates.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Draft orders
-- -----------------------------------------------------------------------------
create or replace function public.save_order_draft(
  p_order_id uuid,
  p_header jsonb,
  p_items jsonb,
  p_idempotency_key text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_order public.orders;
  v_item jsonb;
  v_line integer := 0;
  v_colour uuid;
  v_section uuid;
  v_size uuid;
  v_length numeric;
  v_pieces integer;
  v_type public.processing_type;
begin
  p_header := coalesce(p_header, '{}'::jsonb);
  p_items := coalesce(p_items, '[]'::jsonb);
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Order lines must be a list.';
  end if;
  if jsonb_array_length(p_items) > 500 then
    raise exception 'An order can contain at most 500 lines.';
  end if;

  v_colour := nullif(p_header ->> 'colour_party_company_id', '')::uuid;
  if v_colour is not null and not exists (
       select 1 from public.companies
        where id = v_colour and company_type = 'COLOUR_PARTY' and status = 'ACTIVE') then
    raise exception 'The selected colour / anodizing party is not available.';
  end if;
  v_type := nullif(p_header ->> 'requested_processing_type', '')::public.processing_type;

  if p_order_id is null then
    if p_idempotency_key is not null then
      select * into v_order from public.orders
       where created_by = v.user_id and idempotency_key = p_idempotency_key
       for update;
    end if;

    if v_order.id is null then
      insert into public.orders (order_number, window_maker_company_id, created_by, updated_by, idempotency_key)
      values (app_private.next_number('ORD', 'public.order_number_seq'), v.company_id, v.user_id, v.user_id,
              p_idempotency_key)
      returning * into v_order;

      insert into public.order_status_history (order_id, from_status, to_status, remarks, changed_by)
      values (v_order.id, null, 'DRAFT', 'Draft created', v.user_id);

      perform app_private.audit('ORDER_CREATED', 'order', v_order.id, v_order.id,
                                jsonb_build_object('order_number', v_order.order_number));
    end if;
  else
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or v_order.window_maker_company_id <> v.company_id then
      raise exception 'Order not found.' using errcode = 'P0002';
    end if;
  end if;

  if v_order.status <> 'DRAFT' then
    raise exception 'Only draft orders can be edited. Order % is %.', v_order.order_number, v_order.status;
  end if;

  update public.orders
     set colour_party_company_id = v_colour,
         customer_name = nullif(trim(p_header ->> 'customer_name'), ''),
         reference = nullif(trim(p_header ->> 'reference'), ''),
         delivery_address = nullif(trim(p_header ->> 'delivery_address'), ''),
         required_by_date = nullif(p_header ->> 'required_by_date', '')::date,
         requested_processing_type = v_type,
         requested_colour = nullif(trim(p_header ->> 'requested_colour'), ''),
         notes = nullif(trim(p_header ->> 'notes'), ''),
         updated_by = v.user_id
   where id = v_order.id;

  -- Bill lines are replaced as a whole while the order is a draft.
  delete from public.order_items where order_id = v_order.id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_line := v_line + 1;
    v_section := nullif(v_item ->> 'section_id', '')::uuid;
    v_size := nullif(v_item ->> 'size_id', '')::uuid;
    v_length := nullif(v_item ->> 'length_feet', '')::numeric;
    v_pieces := nullif(v_item ->> 'pieces', '')::integer;

    if v_section is null or v_size is null or v_length is null or v_pieces is null then
      raise exception 'Line %: item, size, length and pieces are required.', v_line;
    end if;
    if v_length <= 0 or v_length > 100 then
      raise exception 'Line %: length must be between 0 and 100 feet.', v_line;
    end if;
    if v_pieces <= 0 or v_pieces > 100000 then
      raise exception 'Line %: pieces must be between 1 and 100000.', v_line;
    end if;
    if not exists (
         select 1
           from public.section_size_mapping m
           join public.section_master s on s.id = m.section_id
           join public.size_master z on z.id = m.size_id
          where m.section_id = v_section and m.size_id = v_size
            and m.is_active and s.is_active and z.is_active) then
      raise exception 'Line %: the selected item is not available in that size.', v_line;
    end if;

    insert into public.order_items (order_id, line_no, section_id, size_id, length_feet, pieces, unit, remarks)
    values (v_order.id, v_line, v_section, v_size, round(v_length, 2), v_pieces, 'NUG',
            nullif(trim(v_item ->> 'remarks'), ''));
  end loop;

  return v_order.id;
end;
$$;

create or replace function public.submit_order(p_order_id uuid, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_order public.orders := app_private.lock_order(p_order_id);
  v_detail_id uuid;
  v_lines integer;
begin
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.status <> 'DRAFT' then
    raise exception 'Order % has already been submitted.', v_order.order_number;
  end if;

  select count(*) into v_lines from public.order_items where order_id = p_order_id;
  if v_lines = 0 then
    raise exception 'Add at least one material line before submitting.';
  end if;
  if v_order.colour_party_company_id is null then
    raise exception 'Select the colour / anodizing party before submitting.';
  end if;
  if not exists (select 1 from public.companies
                  where id = v_order.colour_party_company_id
                    and company_type = 'COLOUR_PARTY' and status = 'ACTIVE') then
    raise exception 'The selected colour / anodizing party is no longer active.';
  end if;

  insert into public.processing_details (order_id, colour_party_company_id, processing_type, colour_name)
  values (p_order_id, v_order.colour_party_company_id, v_order.requested_processing_type, v_order.requested_colour)
  returning id into v_detail_id;

  insert into public.order_item_processing (order_item_id, order_id, processing_detail_id)
  select i.id, p_order_id, v_detail_id from public.order_items i where i.order_id = p_order_id;

  perform app_private.set_order_status(p_order_id, 'SUBMITTED', coalesce(p_remarks, 'Order submitted'), false);

  perform app_private.notify_company(v_order.colour_party_company_id, p_order_id, 'ORDER_ASSIGNED',
    'New processing order ' || v_order.order_number,
    'You have been selected as the colour / anodizing party for this order.');

  perform app_private.audit('ORDER_SUBMITTED', 'order', p_order_id, p_order_id,
                            jsonb_build_object('lines', v_lines));
end;
$$;

create or replace function public.delete_draft_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_order public.orders := app_private.lock_order(p_order_id);
begin
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.status <> 'DRAFT' then
    raise exception 'Only draft orders can be deleted. Cancel submitted orders instead.';
  end if;
  perform app_private.audit('DRAFT_DELETED', 'order', p_order_id, null,
                            jsonb_build_object('order_number', v_order.order_number));
  delete from public.orders where id = p_order_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Order-level transitions: hold, resume, cancel, complete
-- -----------------------------------------------------------------------------
create or replace function app_private.notify_order_parties(
  p_order public.orders, p_type text, p_title text, p_body text, p_exclude_company uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid;
begin
  for v_company in
    select distinct c from (
      select p_order.window_maker_company_id as c
      union select p_order.colour_party_company_id
      union select a.supplier_company_id from public.supplier_allocations a
             where a.order_id = p_order.id and a.source = 'SUPPLIER'
               and a.status not in ('REJECTED', 'CANCELLED')
    ) s
    where c is not null and c is distinct from p_exclude_company
  loop
    perform app_private.notify_company(v_company, p_order.id, p_type, p_title, p_body);
  end loop;
end;
$$;

create or replace function public.hold_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order public.orders := app_private.lock_order(p_order_id);
begin
  if not (v.is_admin or v_order.window_maker_company_id = v.company_id) then
    raise exception 'Only the window maker or an administrator can put an order on hold.' using errcode = '42501';
  end if;
  perform app_private.assert_order_workable(v_order);
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Enter a reason for putting the order on hold.';
  end if;
  perform app_private.set_order_status(p_order_id, 'ON_HOLD', p_reason, false);
  perform app_private.notify_order_parties(v_order, 'ORDER_ON_HOLD', 'Order ' || v_order.order_number || ' is on hold',
                                           p_reason, v.company_id);
  perform app_private.audit('ORDER_ON_HOLD', 'order', p_order_id, p_order_id, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.resume_order(p_order_id uuid, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order public.orders := app_private.lock_order(p_order_id);
  v_new public.order_status;
begin
  if not (v.is_admin or v_order.window_maker_company_id = v.company_id) then
    raise exception 'Only the window maker or an administrator can resume an order.' using errcode = '42501';
  end if;
  if v_order.status <> 'ON_HOLD' then
    raise exception 'Order % is not on hold.', v_order.order_number;
  end if;
  v_new := app_private.derive_order_status(p_order_id);
  perform app_private.set_order_status(p_order_id, v_new, coalesce(p_remarks, 'Order resumed'), false);
  perform app_private.notify_order_parties(v_order, 'ORDER_RESUMED', 'Order ' || v_order.order_number || ' resumed',
                                           coalesce(p_remarks, 'Work on this order can continue.'), v.company_id);
  perform app_private.audit('ORDER_RESUMED', 'order', p_order_id, p_order_id, jsonb_build_object('status', v_new));
end;
$$;

create or replace function public.cancel_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order public.orders := app_private.lock_order(p_order_id);
  v_picked integer;
  a record;
begin
  if not (v.is_admin or v_order.window_maker_company_id = v.company_id) then
    raise exception 'Only the window maker or an administrator can cancel an order.' using errcode = '42501';
  end if;
  if v_order.status in ('DRAFT') then
    raise exception 'Draft orders are deleted, not cancelled.';
  end if;
  if v_order.status in ('CANCELLED', 'COMPLETED') then
    raise exception 'Order % is already %.', v_order.order_number, v_order.status;
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Enter a reason for cancelling the order.';
  end if;

  select coalesce(sum(i.picked_pieces), 0) into v_picked
    from public.pickup_batch_items i join public.pickup_batches b on b.id = i.pickup_batch_id
   where b.order_id = p_order_id and b.status <> 'CANCELLED';
  if v_picked > 0 then
    raise exception 'Material has already been picked up for this order. Put it on hold instead of cancelling.';
  end if;

  update public.pickup_batches set status = 'CANCELLED', cancel_reason = 'Order cancelled: ' || p_reason
   where order_id = p_order_id and status in ('PENDING', 'ASSIGNED');

  for a in select * from public.supplier_allocations
            where order_id = p_order_id and status not in ('REJECTED', 'CANCELLED', 'CLOSED') for update loop
    update public.supplier_allocations set status = 'CANCELLED' where id = a.id;
    perform app_private.log_allocation_event(a.id, p_order_id, 'CANCELLED', a.status, 'CANCELLED', null,
                                             'Order cancelled: ' || p_reason);
  end loop;

  perform app_private.notify_order_parties(v_order, 'ORDER_CANCELLED', 'Order ' || v_order.order_number || ' cancelled',
                                           p_reason, v.company_id);
  perform app_private.set_order_status(p_order_id, 'CANCELLED', p_reason, false);
  perform app_private.audit('ORDER_CANCELLED', 'order', p_order_id, p_order_id, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.complete_order(p_order_id uuid, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_order public.orders := app_private.lock_order(p_order_id);
begin
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.status <> 'DELIVERED' then
    raise exception 'Only fully delivered orders can be marked completed (current status: %).', v_order.status;
  end if;
  perform app_private.set_order_status(p_order_id, 'COMPLETED', coalesce(p_remarks, 'Order closed by window maker'), false);
  perform app_private.notify_company(v_order.colour_party_company_id, p_order_id, 'ORDER_COMPLETED',
    'Order ' || v_order.order_number || ' completed', 'The window maker has closed this order.');
  perform app_private.audit('ORDER_COMPLETED', 'order', p_order_id, p_order_id);
end;
$$;

-- Writes off quantity that will never be sourced (e.g. supplier shortage).
create or replace function public.short_close_item(p_order_item_id uuid, p_pieces integer, p_remarks text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_item public.order_items;
  v_order public.orders;
  v_available integer;
begin
  select * into v_item from public.order_items where id = p_order_item_id for update;
  if not found then
    raise exception 'Order line not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(v_item.order_id);
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Order line not found.' using errcode = 'P0002';
  end if;
  perform app_private.assert_order_workable(v_order);
  if coalesce(trim(p_remarks), '') = '' then
    raise exception 'Enter a reason for the short close.';
  end if;

  v_available := v_item.pieces - v_item.short_closed_pieces - app_private.item_committed(p_order_item_id);
  if p_pieces is null or p_pieces <= 0 or p_pieces > v_available then
    raise exception 'Line %: you can short close between 1 and % unallocated pieces.', v_item.line_no, v_available;
  end if;
  if v_item.pieces - v_item.short_closed_pieces - p_pieces <= 0 then
    raise exception 'Line %: at least one piece must remain on the line.', v_item.line_no;
  end if;

  update public.order_items set short_closed_pieces = short_closed_pieces + p_pieces where id = p_order_item_id;
  perform app_private.refresh_item_processing_status(p_order_item_id);
  perform app_private.refresh_processing_status(v_item.order_id);
  perform app_private.audit('ITEM_SHORT_CLOSED', 'order_item', p_order_item_id, v_item.order_id,
                            jsonb_build_object('pieces', p_pieces, 'remarks', p_remarks));
  perform app_private.refresh_order_status(v_item.order_id, 'Line ' || v_item.line_no || ' short closed');
end;
$$;

-- -----------------------------------------------------------------------------
-- Supplier allocation
-- -----------------------------------------------------------------------------
-- p_allocations: [{ order_item_id, supplier_company_id, pieces, source?, remarks?, previous_allocation_id? }]
create or replace function public.allocate_order_items(
  p_order_id uuid, p_allocations jsonb, p_idempotency_key text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  v_order public.orders := app_private.lock_order(p_order_id);
  v_entry jsonb;
  v_item public.order_items;
  v_supplier uuid;
  v_source public.allocation_source;
  v_pieces integer;
  v_available integer;
  v_alloc_id uuid;
  v_count integer := 0;
  v_suppliers uuid[] := '{}';
  v_prev uuid;
  v_supplier_id uuid;
  v_lines integer;
begin
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  perform app_private.assert_order_workable(v_order);
  if v_order.status in ('PROCESSING_COMPLETED', 'READY_FOR_DELIVERY', 'DISPATCHED', 'DELIVERED') then
    raise exception 'Order % is past the allocation stage.', v_order.order_number;
  end if;
  if not app_private.claim_idempotency(p_idempotency_key) then
    return 0;
  end if;
  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'Add at least one allocation.';
  end if;
  if jsonb_array_length(p_allocations) > 500 then
    raise exception 'Too many allocations in one request.';
  end if;

  for v_entry in select value from jsonb_array_elements(p_allocations) loop
    select * into v_item from public.order_items
     where id = (v_entry ->> 'order_item_id')::uuid and order_id = p_order_id
     for update;
    if not found then
      raise exception 'Order line not found on this order.';
    end if;

    v_pieces := (v_entry ->> 'pieces')::integer;
    if v_pieces is null or v_pieces <= 0 then
      raise exception 'Line %: allocation quantity must be at least 1 piece.', v_item.line_no;
    end if;

    v_source := coalesce(nullif(v_entry ->> 'source', ''), 'SUPPLIER')::public.allocation_source;
    if v_source = 'OWN_STOCK' then
      v_supplier := v.company_id;
    else
      v_supplier := (v_entry ->> 'supplier_company_id')::uuid;
      if v_supplier is null or not exists (
           select 1 from public.companies
            where id = v_supplier and company_type = 'SUPPLIER' and status = 'ACTIVE') then
        raise exception 'Line %: the selected supplier is not available.', v_item.line_no;
      end if;
    end if;

    v_prev := nullif(v_entry ->> 'previous_allocation_id', '')::uuid;
    if v_prev is not null and not exists (
         select 1 from public.supplier_allocations
          where id = v_prev and order_item_id = v_item.id) then
      v_prev := null;
    end if;

    -- Transactional over-allocation guard (line row is locked above).
    v_available := v_item.pieces - v_item.short_closed_pieces - app_private.item_committed(v_item.id);
    if v_pieces > v_available then
      raise exception 'Line %: only % piece(s) are left to allocate (requested %).',
        v_item.line_no, v_available, v_pieces;
    end if;

    if v_source = 'OWN_STOCK' then
      insert into public.supplier_allocations (
        order_id, order_item_id, supplier_company_id, source, allocated_pieces, confirmed_pieces, ready_pieces,
        status, remarks, previous_allocation_id, responded_at, responded_by, ready_at, created_by)
      values (p_order_id, v_item.id, v_supplier, 'OWN_STOCK', v_pieces, v_pieces, v_pieces,
              'READY_FOR_PICKUP', nullif(trim(v_entry ->> 'remarks'), ''), v_prev, now(), v.user_id, now(), v.user_id)
      returning id into v_alloc_id;
      perform app_private.log_allocation_event(v_alloc_id, p_order_id, 'CREATED_OWN_STOCK', null,
                                               'READY_FOR_PICKUP', v_pieces, nullif(trim(v_entry ->> 'remarks'), ''));
    else
      insert into public.supplier_allocations (
        order_id, order_item_id, supplier_company_id, source, allocated_pieces, status, remarks,
        previous_allocation_id, created_by)
      values (p_order_id, v_item.id, v_supplier, 'SUPPLIER', v_pieces, 'PENDING',
              nullif(trim(v_entry ->> 'remarks'), ''), v_prev, v.user_id)
      returning id into v_alloc_id;
      perform app_private.log_allocation_event(v_alloc_id, p_order_id,
        case when v_prev is null then 'CREATED' else 'REALLOCATED' end, null, 'PENDING', v_pieces,
        nullif(trim(v_entry ->> 'remarks'), ''));
      if not v_supplier = any (v_suppliers) then
        v_suppliers := v_suppliers || v_supplier;
      end if;
    end if;
    v_count := v_count + 1;
  end loop;

  foreach v_supplier_id in array v_suppliers loop
    select count(*) into v_lines from public.supplier_allocations
     where order_id = p_order_id and supplier_company_id = v_supplier_id and status = 'PENDING';
    perform app_private.notify_company(v_supplier_id, p_order_id, 'NEW_ALLOCATION',
      'New order request ' || v_order.order_number,
      v_lines || ' line(s) awaiting your confirmation.');
  end loop;

  perform app_private.audit('ALLOCATIONS_CREATED', 'order', p_order_id, p_order_id,
                            jsonb_build_object('count', v_count));
  perform app_private.refresh_order_status(p_order_id, 'Supplier allocation updated');
  return v_count;
end;
$$;

create or replace function public.cancel_allocation(p_allocation_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('WINDOW_MAKER');
  a public.supplier_allocations;
  v_order public.orders;
begin
  select * into a from public.supplier_allocations where id = p_allocation_id for update;
  if not found then
    raise exception 'Allocation not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(a.order_id);
  if v_order.window_maker_company_id <> v.company_id then
    raise exception 'Allocation not found.' using errcode = 'P0002';
  end if;
  perform app_private.assert_order_workable(v_order);
  if a.status not in ('PENDING', 'ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP') then
    raise exception 'This allocation can no longer be cancelled (status %).', a.status;
  end if;
  if app_private.allocation_scheduled(p_allocation_id) > 0 then
    raise exception 'This allocation is on a pickup batch. Cancel the pickup first.';
  end if;

  update public.supplier_allocations set status = 'CANCELLED', remarks = coalesce(p_reason, remarks)
   where id = p_allocation_id;
  perform app_private.log_allocation_event(p_allocation_id, a.order_id, 'CANCELLED', a.status, 'CANCELLED',
                                           a.allocated_pieces, p_reason);
  if a.source = 'SUPPLIER' then
    perform app_private.notify_company(a.supplier_company_id, a.order_id, 'ALLOCATION_CANCELLED',
      'Allocation withdrawn on order ' || v_order.order_number,
      coalesce(p_reason, 'The window maker withdrew this allocation.'));
  end if;
  perform app_private.audit('ALLOCATION_CANCELLED', 'supplier_allocation', p_allocation_id, a.order_id,
                            jsonb_build_object('reason', p_reason));
  perform app_private.refresh_order_status(a.order_id, 'Allocation cancelled');
end;
$$;

create or replace function app_private.upsert_rate(
  p_allocation_id uuid, p_rate numeric, p_rate_unit text, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_rate is null and p_rate_unit is null and p_notes is null then
    return;
  end if;
  if p_rate is not null and p_rate < 0 then
    raise exception 'Rate cannot be negative.';
  end if;
  if p_rate_unit is not null and p_rate_unit not in ('PER_KG', 'PER_FOOT', 'PER_PIECE') then
    raise exception 'Invalid rate unit.';
  end if;
  insert into public.supplier_allocation_rates (allocation_id, rate, rate_unit, notes, updated_by)
  values (p_allocation_id, p_rate, p_rate_unit, p_notes, auth.uid())
  on conflict (allocation_id) do update
     set rate = excluded.rate, rate_unit = excluded.rate_unit, notes = excluded.notes,
         updated_by = excluded.updated_by;
end;
$$;

-- p_decision: ACCEPT | PARTIAL | REJECT
create or replace function public.respond_to_allocation(
  p_allocation_id uuid,
  p_decision text,
  p_confirmed_pieces integer default null,
  p_remarks text default null,
  p_rate numeric default null,
  p_rate_unit text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('SUPPLIER');
  a public.supplier_allocations;
  v_order public.orders;
  v_status public.allocation_status;
  v_confirmed integer;
  v_title text;
  v_line integer;
begin
  select * into a from public.supplier_allocations where id = p_allocation_id for update;
  if not found or a.supplier_company_id <> v.company_id or a.source <> 'SUPPLIER' then
    raise exception 'Allocation not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(a.order_id);
  perform app_private.assert_order_workable(v_order);
  if a.status <> 'PENDING' then
    raise exception 'This allocation has already been answered (status %).', a.status;
  end if;
  select line_no into v_line from public.order_items where id = a.order_item_id;

  case upper(coalesce(p_decision, ''))
    when 'ACCEPT' then
      v_status := 'ACCEPTED';
      v_confirmed := a.allocated_pieces;
    when 'PARTIAL' then
      if p_confirmed_pieces is null or p_confirmed_pieces <= 0 or p_confirmed_pieces >= a.allocated_pieces then
        raise exception 'For a partial acceptance, confirm between 1 and % pieces.', a.allocated_pieces - 1;
      end if;
      v_status := 'PARTIALLY_ACCEPTED';
      v_confirmed := p_confirmed_pieces;
    when 'REJECT' then
      if coalesce(trim(p_remarks), '') = '' then
        raise exception 'Enter a reason for rejecting the allocation.';
      end if;
      v_status := 'REJECTED';
      v_confirmed := 0;
    else
      raise exception 'Unknown decision. Use ACCEPT, PARTIAL or REJECT.';
  end case;

  update public.supplier_allocations
     set status = v_status, confirmed_pieces = v_confirmed, supplier_remarks = nullif(trim(p_remarks), ''),
         responded_at = now(), responded_by = v.user_id
   where id = p_allocation_id;
  perform app_private.log_allocation_event(p_allocation_id, a.order_id, v_status::text, 'PENDING', v_status,
                                           v_confirmed, nullif(trim(p_remarks), ''));
  if v_status <> 'REJECTED' then
    perform app_private.upsert_rate(p_allocation_id, p_rate, p_rate_unit, null);
  end if;

  v_title := case v_status
    when 'ACCEPTED' then 'Supplier accepted line ' || v_line
    when 'PARTIALLY_ACCEPTED' then 'Supplier partially accepted line ' || v_line
    else 'Supplier rejected line ' || v_line end || ' of ' || v_order.order_number;
  perform app_private.notify_company(v_order.window_maker_company_id, a.order_id,
    'ALLOCATION_' || v_status::text, v_title,
    v_confirmed || ' of ' || a.allocated_pieces || ' piece(s) confirmed.'
      || coalesce(' Remarks: ' || nullif(trim(p_remarks), ''), ''));

  perform app_private.audit('ALLOCATION_RESPONDED', 'supplier_allocation', p_allocation_id, a.order_id,
                            jsonb_build_object('decision', v_status, 'confirmed', v_confirmed));
  perform app_private.refresh_order_status(a.order_id, 'Supplier response received');
end;
$$;

-- p_responses: [{ allocation_id, decision, confirmed_pieces?, remarks?, rate?, rate_unit? }]
create or replace function public.respond_to_allocations(p_responses jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_count integer := 0;
begin
  if p_responses is null or jsonb_typeof(p_responses) <> 'array' or jsonb_array_length(p_responses) = 0 then
    raise exception 'Nothing to submit.';
  end if;
  for r in select value from jsonb_array_elements(p_responses) loop
    perform public.respond_to_allocation(
      (r ->> 'allocation_id')::uuid, r ->> 'decision', nullif(r ->> 'confirmed_pieces', '')::integer,
      r ->> 'remarks', nullif(r ->> 'rate', '')::numeric, nullif(r ->> 'rate_unit', ''));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.update_allocation_rate(
  p_allocation_id uuid, p_rate numeric, p_rate_unit text, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('SUPPLIER');
  a public.supplier_allocations;
begin
  select * into a from public.supplier_allocations where id = p_allocation_id;
  if not found or a.supplier_company_id <> v.company_id then
    raise exception 'Allocation not found.' using errcode = 'P0002';
  end if;
  perform app_private.upsert_rate(p_allocation_id, p_rate, p_rate_unit, p_notes);
  perform app_private.audit('ALLOCATION_RATE_UPDATED', 'supplier_allocation', p_allocation_id, a.order_id);
end;
$$;

-- Supplier marks (part of) the confirmed quantity ready for pickup. p_ready_pieces is the new cumulative total.
create or replace function public.mark_allocation_ready(
  p_allocation_id uuid, p_ready_pieces integer, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('SUPPLIER');
  a public.supplier_allocations;
  v_order public.orders;
  v_line integer;
begin
  select * into a from public.supplier_allocations where id = p_allocation_id for update;
  if not found or a.supplier_company_id <> v.company_id or a.source <> 'SUPPLIER' then
    raise exception 'Allocation not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(a.order_id);
  perform app_private.assert_order_workable(v_order);
  if a.status not in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED') then
    raise exception 'Only accepted allocations can be marked ready (status %).', a.status;
  end if;
  if p_ready_pieces is null or p_ready_pieces <= a.ready_pieces or p_ready_pieces > a.confirmed_pieces then
    raise exception 'Ready quantity must be more than % and at most % pieces.', a.ready_pieces, a.confirmed_pieces;
  end if;

  update public.supplier_allocations
     set ready_pieces = p_ready_pieces, ready_at = now(),
         supplier_remarks = coalesce(nullif(trim(p_remarks), ''), supplier_remarks)
   where id = p_allocation_id;
  perform app_private.log_allocation_event(p_allocation_id, a.order_id, 'READY', a.status, a.status,
                                           p_ready_pieces - a.ready_pieces, nullif(trim(p_remarks), ''));
  perform app_private.refresh_allocation_status(p_allocation_id);

  select line_no into v_line from public.order_items where id = a.order_item_id;
  perform app_private.notify_company(v_order.window_maker_company_id, a.order_id, 'MATERIAL_READY',
    'Material ready on ' || v_order.order_number,
    'Line ' || v_line || ': ' || p_ready_pieces || ' of ' || a.confirmed_pieces || ' piece(s) ready for pickup.');
  perform app_private.notify_company(v_order.colour_party_company_id, a.order_id, 'MATERIAL_READY',
    'Material ready for pickup on ' || v_order.order_number,
    'Line ' || v_line || ': ' || p_ready_pieces || ' piece(s) ready at the supplier warehouse.');
  perform app_private.audit('ALLOCATION_READY', 'supplier_allocation', p_allocation_id, a.order_id,
                            jsonb_build_object('ready_pieces', p_ready_pieces));
end;
$$;
