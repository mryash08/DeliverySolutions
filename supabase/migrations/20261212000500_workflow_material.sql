-- =============================================================================
-- Migration 5: pickups, receipt, processing, dispatch and delivery
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Pickup batches
-- p_payload: { source_type, source_company_id?, pickup_address?, assigned_person_name?,
--              assigned_person_phone?, vehicle_number?, scheduled_at?, otp_required?, remarks?,
--              items: [{ allocation_id, expected_pieces, material_owner_company_id? }] }
-- -----------------------------------------------------------------------------
create or replace function public.create_pickup_batch(
  p_order_id uuid, p_payload jsonb, p_idempotency_key text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order public.orders := app_private.lock_order(p_order_id);
  v_source_type public.pickup_source_type;
  v_source uuid;
  v_source_company public.companies;
  v_batch public.pickup_batches;
  v_entry jsonb;
  a public.supplier_allocations;
  v_expected integer;
  v_available integer;
  v_owner uuid;
  v_line integer;
  v_count integer := 0;
  v_company uuid;
  v_otp boolean;
begin
  if v.company_id is null
     or v.company_id not in (v_order.window_maker_company_id, coalesce(v_order.colour_party_company_id, v.company_id))
     or v.company_type not in ('WINDOW_MAKER', 'COLOUR_PARTY') then
    raise exception 'Only the window maker or the colour party of this order can create pickups.' using errcode = '42501';
  end if;
  perform app_private.assert_order_workable(v_order);

  if p_idempotency_key is not null then
    select * into v_batch from public.pickup_batches
     where created_by = v.user_id and idempotency_key = p_idempotency_key;
    if found then
      return v_batch.id;
    end if;
  end if;

  p_payload := coalesce(p_payload, '{}'::jsonb);
  v_source_type := (p_payload ->> 'source_type')::public.pickup_source_type;
  if v_source_type is null then
    raise exception 'Select the pickup source.';
  end if;
  if v_source_type = 'WINDOW_MAKER_WORKSHOP' then
    v_source := v_order.window_maker_company_id;
  else
    v_source := nullif(p_payload ->> 'source_company_id', '')::uuid;
  end if;
  select * into v_source_company from public.companies where id = v_source;
  if not found or (v_source_type = 'SUPPLIER_WAREHOUSE' and v_source_company.company_type <> 'SUPPLIER') then
    raise exception 'Select a valid pickup source company.';
  end if;

  if jsonb_typeof(p_payload -> 'items') <> 'array' or jsonb_array_length(p_payload -> 'items') = 0 then
    raise exception 'Add at least one line to the pickup.';
  end if;
  v_otp := coalesce((p_payload ->> 'otp_required')::boolean, true);

  insert into public.pickup_batches (
    batch_number, order_id, colour_party_company_id, source_type, source_company_id, pickup_address,
    assigned_person_name, assigned_person_phone, vehicle_number, scheduled_at, status, otp_required,
    remarks, idempotency_key, created_by)
  values (
    app_private.next_number('PK', 'public.pickup_number_seq'), p_order_id, v_order.colour_party_company_id,
    v_source_type, v_source,
    coalesce(nullif(trim(p_payload ->> 'pickup_address'), ''),
             nullif(concat_ws(', ', v_source_company.address_line, v_source_company.city, v_source_company.state,
                              v_source_company.pincode), '')),
    nullif(trim(p_payload ->> 'assigned_person_name'), ''),
    nullif(trim(p_payload ->> 'assigned_person_phone'), ''),
    nullif(trim(p_payload ->> 'vehicle_number'), ''),
    nullif(p_payload ->> 'scheduled_at', '')::timestamptz,
    (case when coalesce(trim(p_payload ->> 'assigned_person_name'), '') <> '' then 'ASSIGNED' else 'PENDING' end)::public.pickup_status,
    v_otp,
    nullif(trim(p_payload ->> 'remarks'), ''),
    p_idempotency_key, v.user_id)
  returning * into v_batch;

  for v_entry in select value from jsonb_array_elements(p_payload -> 'items') loop
    select * into a from public.supplier_allocations
     where id = (v_entry ->> 'allocation_id')::uuid and order_id = p_order_id
     for update;
    if not found then
      raise exception 'Allocation not found on this order.';
    end if;
    select line_no into v_line from public.order_items where id = a.order_item_id;

    if a.status not in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED') then
      raise exception 'Line %: allocation is not available for pickup (status %).', v_line, a.status;
    end if;
    if v_source_type = 'SUPPLIER_WAREHOUSE' and (a.source <> 'SUPPLIER' or a.supplier_company_id <> v_source) then
      raise exception 'Line %: this material is not held by the selected supplier.', v_line;
    end if;

    v_expected := (v_entry ->> 'expected_pieces')::integer;
    v_available := a.ready_pieces - app_private.allocation_scheduled(a.id);
    if v_expected is null or v_expected <= 0 or v_expected > v_available then
      raise exception 'Line %: only % piece(s) are ready and not yet scheduled for pickup.', v_line, greatest(v_available, 0);
    end if;

    v_owner := coalesce(nullif(v_entry ->> 'material_owner_company_id', '')::uuid, v_order.window_maker_company_id);
    if v_owner not in (v_order.window_maker_company_id, a.supplier_company_id) then
      raise exception 'Line %: material owner must be the window maker or the supplier.', v_line;
    end if;

    insert into public.pickup_batch_items (pickup_batch_id, order_item_id, allocation_id, material_owner_company_id,
                                           expected_pieces, remarks)
    values (v_batch.id, a.order_item_id, a.id, v_owner, v_expected, nullif(trim(v_entry ->> 'remarks'), ''));
    v_count := v_count + 1;
  end loop;

  if v_otp then
    insert into public.verification_codes (purpose, entity_id, order_id, holder_company_id, code)
    values ('PICKUP', v_batch.id, p_order_id, v_source, app_private.generate_code());
  end if;

  for v_company in
    select distinct c from (values (v_order.colour_party_company_id), (v_source), (v_order.window_maker_company_id)) t(c)
     where c is not null and c <> v.company_id
  loop
    perform app_private.notify_company(v_company, p_order_id, 'PICKUP_REQUEST_CREATED',
      'Pickup ' || v_batch.batch_number || ' scheduled for ' || v_order.order_number,
      v_count || ' line(s) to be collected from ' || v_source_company.name
        || coalesce(' on ' || to_char(v_batch.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI'), '') || '.');
  end loop;

  perform app_private.audit('PICKUP_CREATED', 'pickup_batch', v_batch.id, p_order_id,
                            jsonb_build_object('batch_number', v_batch.batch_number, 'lines', v_count,
                                               'source_type', v_source_type));
  perform app_private.refresh_order_status(p_order_id, 'Pickup ' || v_batch.batch_number || ' created');
  return v_batch.id;
end;
$$;

create or replace function public.assign_pickup_batch(
  p_batch_id uuid, p_person_name text, p_person_phone text, p_vehicle_number text, p_scheduled_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('COLOUR_PARTY');
  b public.pickup_batches;
  v_order public.orders;
begin
  select * into b from public.pickup_batches where id = p_batch_id for update;
  if not found or b.colour_party_company_id <> v.company_id then
    raise exception 'Pickup not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(b.order_id);
  perform app_private.assert_order_workable(v_order);
  if b.status not in ('PENDING', 'ASSIGNED') then
    raise exception 'Pickup % can no longer be reassigned (status %).', b.batch_number, b.status;
  end if;
  if coalesce(trim(p_person_name), '') = '' then
    raise exception 'Enter the name of the person / driver collecting the material.';
  end if;

  update public.pickup_batches
     set assigned_person_name = trim(p_person_name),
         assigned_person_phone = nullif(trim(p_person_phone), ''),
         vehicle_number = nullif(trim(p_vehicle_number), ''),
         scheduled_at = coalesce(p_scheduled_at, scheduled_at),
         status = 'ASSIGNED'
   where id = p_batch_id;

  perform app_private.notify_company(b.source_company_id, b.order_id, 'PICKUP_ASSIGNED',
    'Pickup ' || b.batch_number || ' assigned',
    trim(p_person_name) || coalesce(' (' || nullif(trim(p_vehicle_number), '') || ')', '') || ' will collect the material.');
  perform app_private.audit('PICKUP_ASSIGNED', 'pickup_batch', p_batch_id, b.order_id,
                            jsonb_build_object('person', p_person_name));
end;
$$;

-- Confirms the actual picked-up quantity. The colour party must present the
-- holder's OTP (when required); the source company can confirm the handover
-- directly. p_items: [{ item_id, picked_pieces }]. Returns { ok, error? }.
create or replace function public.confirm_pickup(
  p_batch_id uuid, p_items jsonb, p_otp text default null, p_remarks text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  b public.pickup_batches;
  v_order public.orders;
  i public.pickup_batch_items;
  v_picked integer;
  v_total integer := 0;
  v_error text;
  v_company uuid;
begin
  select * into b from public.pickup_batches where id = p_batch_id for update;
  if not found or v.company_id is null or v.company_id not in (b.colour_party_company_id, b.source_company_id) then
    raise exception 'Pickup not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(b.order_id);
  perform app_private.assert_order_workable(v_order);
  if b.status not in ('PENDING', 'ASSIGNED') then
    raise exception 'Pickup % has already been confirmed (status %).', b.batch_number, b.status;
  end if;

  if b.otp_required and v.company_id <> b.source_company_id then
    v_error := app_private.check_code('PICKUP', p_batch_id, p_otp);
    if v_error is not null then
      return jsonb_build_object('ok', false, 'error', v_error);
    end if;
  end if;

  for i in select * from public.pickup_batch_items where pickup_batch_id = p_batch_id for update loop
    select (e ->> 'picked_pieces')::integer into v_picked
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
     where (e ->> 'item_id')::uuid = i.id;
    if v_picked is null then
      raise exception 'Enter the picked quantity for every line.';
    end if;
    if v_picked < 0 or v_picked > i.expected_pieces then
      raise exception 'Picked quantity must be between 0 and % for each line.', i.expected_pieces;
    end if;
    update public.pickup_batch_items set picked_pieces = v_picked where id = i.id;
    perform app_private.log_movement(b.order_id, i.order_item_id, 'PICKED_UP', v_picked, b.source_company_id,
                                     b.colour_party_company_id, i.allocation_id, p_batch_id, null,
                                     case when v_picked < i.expected_pieces
                                          then 'Short by ' || (i.expected_pieces - v_picked) end);
    v_total := v_total + v_picked;
  end loop;

  if v_total <= 0 then
    raise exception 'Total picked quantity must be more than zero. Cancel the pickup instead.';
  end if;

  update public.pickup_batches
     set status = 'PICKED_UP', picked_up_at = now(), picked_confirmed_by = v.user_id,
         remarks = coalesce(nullif(trim(p_remarks), ''), remarks)
   where id = p_batch_id;

  for i in select * from public.pickup_batch_items where pickup_batch_id = p_batch_id loop
    perform app_private.refresh_allocation_status(i.allocation_id);
  end loop;

  for v_company in
    select distinct c from (values (b.colour_party_company_id), (b.source_company_id), (v_order.window_maker_company_id)) t(c)
     where c is not null and c <> v.company_id
  loop
    perform app_private.notify_company(v_company, b.order_id, 'MATERIAL_PICKED_UP',
      'Material picked up: ' || b.batch_number, v_total || ' piece(s) collected for order ' || v_order.order_number || '.');
  end loop;

  perform app_private.audit('PICKUP_CONFIRMED', 'pickup_batch', p_batch_id, b.order_id,
                            jsonb_build_object('picked_total', v_total));
  perform app_private.refresh_order_status(b.order_id, 'Pickup ' || b.batch_number || ' collected');
  return jsonb_build_object('ok', true, 'picked_total', v_total);
end;
$$;

-- Colour party confirms receipt at its plant. p_items: [{ item_id, received_pieces }] (cumulative).
create or replace function public.confirm_pickup_receipt(
  p_batch_id uuid, p_items jsonb, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('COLOUR_PARTY');
  b public.pickup_batches;
  v_order public.orders;
  i public.pickup_batch_items;
  v_received integer;
  v_all boolean := true;
  v_total_delta integer := 0;
begin
  select * into b from public.pickup_batches where id = p_batch_id for update;
  if not found or b.colour_party_company_id <> v.company_id then
    raise exception 'Pickup not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(b.order_id);
  perform app_private.assert_order_workable(v_order);
  if b.status not in ('PICKED_UP', 'PARTIALLY_RECEIVED') then
    raise exception 'Pickup % is not awaiting receipt (status %).', b.batch_number, b.status;
  end if;

  for i in select * from public.pickup_batch_items where pickup_batch_id = p_batch_id for update loop
    select (e ->> 'received_pieces')::integer into v_received
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
     where (e ->> 'item_id')::uuid = i.id;
    v_received := coalesce(v_received, i.received_pieces, 0);
    if v_received < coalesce(i.received_pieces, 0) or v_received > i.picked_pieces then
      raise exception 'Received quantity must be between % and % for each line.',
        coalesce(i.received_pieces, 0), i.picked_pieces;
    end if;
    if v_received <> coalesce(i.received_pieces, 0) then
      update public.pickup_batch_items set received_pieces = v_received where id = i.id;
      perform app_private.log_movement(b.order_id, i.order_item_id, 'RECEIVED', v_received - coalesce(i.received_pieces, 0),
                                       b.source_company_id, b.colour_party_company_id, i.allocation_id, p_batch_id);
      v_total_delta := v_total_delta + (v_received - coalesce(i.received_pieces, 0));
    end if;
    if v_received < i.picked_pieces then
      v_all := false;
    end if;
  end loop;

  if v_total_delta = 0 and not v_all then
    raise exception 'Enter the quantity received for at least one line.';
  end if;

  update public.pickup_batches
     set status = case when v_all then 'RECEIVED'::public.pickup_status else 'PARTIALLY_RECEIVED'::public.pickup_status end,
         received_at = now(), received_by = v.user_id,
         remarks = coalesce(nullif(trim(p_remarks), ''), remarks)
   where id = p_batch_id;

  for i in select * from public.pickup_batch_items where pickup_batch_id = p_batch_id loop
    perform app_private.sync_item_received(i.order_item_id);
    perform app_private.refresh_item_processing_status(i.order_item_id);
    perform app_private.refresh_allocation_status(i.allocation_id);
  end loop;

  perform app_private.notify_company(v_order.window_maker_company_id, b.order_id, 'MATERIAL_RECEIVED',
    'Material received: ' || b.batch_number,
    v_total_delta || ' piece(s) received at the colour party for order ' || v_order.order_number || '.');
  if b.source_company_id <> v_order.window_maker_company_id then
    perform app_private.notify_company(b.source_company_id, b.order_id, 'MATERIAL_RECEIVED',
      'Material received: ' || b.batch_number, 'The colour party confirmed receipt of the material.');
  end if;
  perform app_private.audit('PICKUP_RECEIVED', 'pickup_batch', p_batch_id, b.order_id,
                            jsonb_build_object('received_delta', v_total_delta, 'complete', v_all));
  perform app_private.refresh_order_status(b.order_id, 'Material received for ' || b.batch_number);
end;
$$;

create or replace function public.cancel_pickup_batch(p_batch_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  b public.pickup_batches;
  v_order public.orders;
  i public.pickup_batch_items;
  v_company uuid;
begin
  select * into b from public.pickup_batches where id = p_batch_id for update;
  if not found then
    raise exception 'Pickup not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(b.order_id);
  if v.company_id is null or v.company_id not in (v_order.window_maker_company_id, b.colour_party_company_id) then
    raise exception 'Only the window maker or the colour party can cancel this pickup.' using errcode = '42501';
  end if;
  if b.status not in ('PENDING', 'ASSIGNED') then
    raise exception 'Pickup % can no longer be cancelled (status %).', b.batch_number, b.status;
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Enter a reason for cancelling the pickup.';
  end if;

  update public.pickup_batches set status = 'CANCELLED', cancel_reason = trim(p_reason) where id = p_batch_id;
  for i in select * from public.pickup_batch_items where pickup_batch_id = p_batch_id loop
    perform app_private.refresh_allocation_status(i.allocation_id);
  end loop;
  update public.verification_codes set expires_at = now() where purpose = 'PICKUP' and entity_id = p_batch_id;

  for v_company in
    select distinct c from (values (b.colour_party_company_id), (b.source_company_id), (v_order.window_maker_company_id)) t(c)
     where c is not null and c <> v.company_id
  loop
    perform app_private.notify_company(v_company, b.order_id, 'PICKUP_CANCELLED',
      'Pickup ' || b.batch_number || ' cancelled', trim(p_reason));
  end loop;
  perform app_private.audit('PICKUP_CANCELLED', 'pickup_batch', p_batch_id, b.order_id,
                            jsonb_build_object('reason', p_reason));
  perform app_private.refresh_order_status(b.order_id, 'Pickup ' || b.batch_number || ' cancelled');
end;
$$;

-- The code holder can issue a fresh code (e.g. after too many wrong attempts).
create or replace function public.regenerate_verification_code(p_purpose text, p_entity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  c public.verification_codes;
begin
  select * into c from public.verification_codes where purpose = p_purpose and entity_id = p_entity_id for update;
  if not found or v.company_id is null or c.holder_company_id <> v.company_id then
    raise exception 'Verification code not found.' using errcode = 'P0002';
  end if;
  if c.verified_at is not null then
    raise exception 'This code has already been used.';
  end if;
  if p_purpose = 'PICKUP' and not exists (
       select 1 from public.pickup_batches where id = p_entity_id and status in ('PENDING', 'ASSIGNED')) then
    raise exception 'This pickup is no longer awaiting collection.';
  end if;
  if p_purpose = 'DELIVERY' and not exists (
       select 1 from public.deliveries where id = p_entity_id and status = 'DISPATCHED') then
    raise exception 'This delivery is no longer awaiting confirmation.';
  end if;
  update public.verification_codes
     set code = app_private.generate_code(), attempts = 0, expires_at = now() + interval '7 days'
   where id = c.id;
  perform app_private.audit('VERIFICATION_CODE_REGENERATED', lower(p_purpose), p_entity_id, c.order_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Processing at the colour party
-- -----------------------------------------------------------------------------
create or replace function app_private.colour_party_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_company('COLOUR_PARTY');
  v_order public.orders := app_private.lock_order(p_order_id);
begin
  if v_order.colour_party_company_id is distinct from v.company_id or v_order.status = 'DRAFT' then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  perform app_private.assert_order_workable(v_order);
  return v_order;
end;
$$;

create or replace function public.update_processing_info(
  p_order_id uuid, p_processing_type text, p_colour_name text, p_colour_code text, p_details text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders := app_private.colour_party_order(p_order_id);
begin
  if p_processing_type is null or p_processing_type not in ('ANODIZING', 'POWDER_COATING', 'OTHER') then
    raise exception 'Select the processing type.';
  end if;
  update public.processing_details
     set processing_type = p_processing_type::public.processing_type,
         colour_name = nullif(trim(p_colour_name), ''),
         colour_code = nullif(trim(p_colour_code), ''),
         details = nullif(trim(p_details), '')
   where order_id = p_order_id;
  perform app_private.audit('PROCESSING_INFO_UPDATED', 'processing', null, p_order_id,
                            jsonb_build_object('type', p_processing_type, 'colour', p_colour_name));
end;
$$;

create or replace function public.start_processing(
  p_order_id uuid, p_processing_type text, p_colour_name text, p_colour_code text default null,
  p_details text default null, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders := app_private.colour_party_order(p_order_id);
  d public.processing_details;
  v_received integer;
  r record;
begin
  select * into d from public.processing_details where order_id = p_order_id for update;
  if d.status <> 'PENDING' then
    raise exception 'Processing has already started for order %.', v_order.order_number;
  end if;
  select coalesce(sum(received_pieces), 0) into v_received from public.order_item_processing where order_id = p_order_id;
  if v_received = 0 then
    raise exception 'Confirm receipt of material before starting processing.';
  end if;
  if p_processing_type is null or p_processing_type not in ('ANODIZING', 'POWDER_COATING', 'OTHER') then
    raise exception 'Select the processing type.';
  end if;

  update public.processing_details
     set processing_type = p_processing_type::public.processing_type,
         colour_name = nullif(trim(p_colour_name), ''),
         colour_code = nullif(trim(p_colour_code), ''),
         details = nullif(trim(p_details), ''),
         remarks = nullif(trim(p_remarks), ''),
         status = 'IN_PROGRESS', started_at = now(), started_by = auth.uid()
   where id = d.id;

  for r in select order_item_id from public.order_item_processing where order_id = p_order_id loop
    perform app_private.refresh_item_processing_status(r.order_item_id);
  end loop;

  perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'PROCESSING_STARTED',
    'Processing started: ' || v_order.order_number,
    replace(initcap(replace(p_processing_type, '_', ' ')), '_', ' ')
      || coalesce(' — ' || nullif(trim(p_colour_name), ''), '') || ' has started.');
  perform app_private.audit('PROCESSING_STARTED', 'processing', d.id, p_order_id,
                            jsonb_build_object('type', p_processing_type, 'colour', p_colour_name));
  perform app_private.refresh_order_status(p_order_id, 'Processing started');
end;
$$;

-- Records additional completed / rejected quantities. p_items: [{ order_item_id, completed, rejected, remarks? }]
create or replace function public.record_processing_output(
  p_order_id uuid, p_items jsonb, p_remarks text default null, p_idempotency_key text default null)
returns public.processing_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders := app_private.colour_party_order(p_order_id);
  d public.processing_details;
  e jsonb;
  p public.order_item_processing;
  v_line integer;
  v_completed integer;
  v_rejected integer;
  v_status public.processing_status;
  v_total integer := 0;
begin
  select * into d from public.processing_details where order_id = p_order_id for update;
  if d.status not in ('IN_PROGRESS', 'PARTIALLY_COMPLETED', 'REWORK_REQUIRED', 'COMPLETED') then
    raise exception 'Start processing before recording output.';
  end if;
  if not app_private.claim_idempotency(p_idempotency_key) then
    return d.status;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Enter at least one quantity.';
  end if;

  for e in select value from jsonb_array_elements(p_items) loop
    select * into p from public.order_item_processing
     where order_item_id = (e ->> 'order_item_id')::uuid and order_id = p_order_id for update;
    if not found then
      raise exception 'Order line not found on this order.';
    end if;
    select line_no into v_line from public.order_items where id = p.order_item_id;
    v_completed := coalesce(nullif(e ->> 'completed', '')::integer, 0);
    v_rejected := coalesce(nullif(e ->> 'rejected', '')::integer, 0);
    if v_completed < 0 or v_rejected < 0 then
      raise exception 'Line %: quantities cannot be negative.', v_line;
    end if;
    continue when v_completed + v_rejected = 0;
    if p.completed_pieces + p.rejected_pieces + v_completed + v_rejected > p.received_pieces then
      raise exception 'Line %: only % received piece(s) are waiting for processing.',
        v_line, p.received_pieces - p.completed_pieces - p.rejected_pieces;
    end if;
    if v_rejected > 0 and coalesce(trim(e ->> 'remarks'), trim(p_remarks), '') = '' then
      raise exception 'Line %: enter remarks for rejected / damaged pieces.', v_line;
    end if;

    update public.order_item_processing
       set completed_pieces = completed_pieces + v_completed,
           rejected_pieces = rejected_pieces + v_rejected,
           remarks = coalesce(nullif(trim(e ->> 'remarks'), ''), remarks)
     where id = p.id;
    perform app_private.log_movement(p_order_id, p.order_item_id, 'PROCESSING_COMPLETED', v_completed,
                                     v_order.colour_party_company_id, v_order.colour_party_company_id);
    perform app_private.log_movement(p_order_id, p.order_item_id, 'PROCESSING_REJECTED', v_rejected,
                                     v_order.colour_party_company_id, null, null, null, null,
                                     coalesce(nullif(trim(e ->> 'remarks'), ''), nullif(trim(p_remarks), '')));
    perform app_private.refresh_item_processing_status(p.order_item_id);
    v_total := v_total + v_completed + v_rejected;
  end loop;

  if v_total = 0 then
    raise exception 'Enter at least one completed or rejected quantity.';
  end if;

  v_status := app_private.refresh_processing_status(p_order_id);
  if v_status = 'COMPLETED' and d.status <> 'COMPLETED' then
    perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'PROCESSING_COMPLETED',
      'Processing completed: ' || v_order.order_number, 'All lines have been processed.');
  end if;
  perform app_private.audit('PROCESSING_RECORDED', 'processing', d.id, p_order_id,
                            jsonb_build_object('pieces', v_total, 'remarks', p_remarks));
  perform app_private.refresh_order_status(p_order_id, 'Processing output recorded');
  return v_status;
end;
$$;

-- Sends rejected pieces back for rework.
create or replace function public.mark_rework(p_order_item_id uuid, p_pieces integer, p_remarks text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.order_item_processing;
  v_order public.orders;
  v_line integer;
begin
  select * into p from public.order_item_processing where order_item_id = p_order_item_id;
  if not found then
    raise exception 'Order line not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.colour_party_order(p.order_id);
  select * into p from public.order_item_processing where id = p.id for update;
  select line_no into v_line from public.order_items where id = p_order_item_id;
  if p_pieces is null or p_pieces <= 0 or p_pieces > p.rejected_pieces then
    raise exception 'Line %: rework quantity must be between 1 and % rejected piece(s).', v_line, p.rejected_pieces;
  end if;
  if coalesce(trim(p_remarks), '') = '' then
    raise exception 'Enter remarks for the rework.';
  end if;

  update public.order_item_processing
     set rejected_pieces = rejected_pieces - p_pieces, status = 'REWORK_REQUIRED', remarks = trim(p_remarks)
   where id = p.id;
  update public.processing_details set status = 'REWORK_REQUIRED', completed_at = null where order_id = p.order_id;
  perform app_private.log_movement(p.order_id, p_order_item_id, 'REWORK', p_pieces,
                                   v_order.colour_party_company_id, v_order.colour_party_company_id,
                                   null, null, null, trim(p_remarks));
  perform app_private.audit('PROCESSING_REWORK', 'order_item', p_order_item_id, p.order_id,
                            jsonb_build_object('pieces', p_pieces, 'remarks', p_remarks));
  perform app_private.refresh_order_status(p.order_id, 'Rework required on line ' || v_line);
end;
$$;

-- -----------------------------------------------------------------------------
-- Ready for delivery, dispatch and delivery confirmation
-- -----------------------------------------------------------------------------
-- p_items: [{ order_item_id, pieces }] – pieces added to the ready quantity.
create or replace function public.mark_ready_for_delivery(
  p_order_id uuid, p_items jsonb, p_remarks text default null, p_idempotency_key text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders := app_private.colour_party_order(p_order_id);
  e jsonb;
  p public.order_item_processing;
  v_pieces integer;
  v_line integer;
  v_total integer := 0;
begin
  if not app_private.claim_idempotency(p_idempotency_key) then
    return;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Enter at least one quantity.';
  end if;
  for e in select value from jsonb_array_elements(p_items) loop
    select * into p from public.order_item_processing
     where order_item_id = (e ->> 'order_item_id')::uuid and order_id = p_order_id for update;
    if not found then
      raise exception 'Order line not found on this order.';
    end if;
    v_pieces := coalesce(nullif(e ->> 'pieces', '')::integer, 0);
    continue when v_pieces = 0;
    select line_no into v_line from public.order_items where id = p.order_item_id;
    if v_pieces < 0 or p.ready_pieces + v_pieces > p.completed_pieces then
      raise exception 'Line %: only % processed piece(s) can be marked ready.', v_line, p.completed_pieces - p.ready_pieces;
    end if;
    update public.order_item_processing set ready_pieces = ready_pieces + v_pieces where id = p.id;
    perform app_private.log_movement(p_order_id, p.order_item_id, 'READY_FOR_DELIVERY', v_pieces,
                                     v_order.colour_party_company_id, v_order.colour_party_company_id,
                                     null, null, null, nullif(trim(p_remarks), ''));
    v_total := v_total + v_pieces;
  end loop;
  if v_total = 0 then
    raise exception 'Enter at least one quantity to mark ready.';
  end if;
  perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'READY_FOR_DELIVERY',
    'Material ready for delivery: ' || v_order.order_number, v_total || ' processed piece(s) are ready for delivery.');
  perform app_private.audit('READY_FOR_DELIVERY', 'order', p_order_id, p_order_id, jsonb_build_object('pieces', v_total));
  perform app_private.refresh_order_status(p_order_id, 'Material ready for delivery');
end;
$$;

-- p_payload: { vehicle_number?, driver_name?, driver_phone?, delivery_address?, otp_required?, remarks?,
--              items: [{ order_item_id, pieces }] }
create or replace function public.create_dispatch(
  p_order_id uuid, p_payload jsonb, p_idempotency_key text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders := app_private.colour_party_order(p_order_id);
  d public.deliveries;
  e jsonb;
  p public.order_item_processing;
  v_pieces integer;
  v_line integer;
  v_total integer := 0;
  v_otp boolean;
begin
  if p_idempotency_key is not null then
    select * into d from public.deliveries where dispatched_by = auth.uid() and idempotency_key = p_idempotency_key;
    if found then
      return d.id;
    end if;
  end if;
  p_payload := coalesce(p_payload, '{}'::jsonb);
  if jsonb_typeof(p_payload -> 'items') <> 'array' or jsonb_array_length(p_payload -> 'items') = 0 then
    raise exception 'Add at least one line to the dispatch.';
  end if;
  v_otp := coalesce((p_payload ->> 'otp_required')::boolean, true);

  insert into public.deliveries (delivery_number, order_id, colour_party_company_id, window_maker_company_id,
                                 delivery_address, vehicle_number, driver_name, driver_phone, otp_required,
                                 dispatched_by, remarks, idempotency_key)
  values (app_private.next_number('DL', 'public.delivery_number_seq'), p_order_id, v_order.colour_party_company_id,
          v_order.window_maker_company_id,
          coalesce(nullif(trim(p_payload ->> 'delivery_address'), ''), v_order.delivery_address),
          nullif(trim(p_payload ->> 'vehicle_number'), ''), nullif(trim(p_payload ->> 'driver_name'), ''),
          nullif(trim(p_payload ->> 'driver_phone'), ''), v_otp, auth.uid(),
          nullif(trim(p_payload ->> 'remarks'), ''), p_idempotency_key)
  returning * into d;

  for e in select value from jsonb_array_elements(p_payload -> 'items') loop
    select * into p from public.order_item_processing
     where order_item_id = (e ->> 'order_item_id')::uuid and order_id = p_order_id for update;
    if not found then
      raise exception 'Order line not found on this order.';
    end if;
    v_pieces := coalesce(nullif(e ->> 'pieces', '')::integer, 0);
    continue when v_pieces = 0;
    select line_no into v_line from public.order_items where id = p.order_item_id;
    if v_pieces < 0 or p.dispatched_pieces + v_pieces > p.ready_pieces then
      raise exception 'Line %: only % ready piece(s) can be dispatched.', v_line, p.ready_pieces - p.dispatched_pieces;
    end if;
    insert into public.delivery_items (delivery_id, order_item_id, pieces) values (d.id, p.order_item_id, v_pieces);
    update public.order_item_processing set dispatched_pieces = dispatched_pieces + v_pieces where id = p.id;
    perform app_private.log_movement(p_order_id, p.order_item_id, 'DISPATCHED', v_pieces,
                                     v_order.colour_party_company_id, v_order.window_maker_company_id,
                                     null, null, d.id);
    v_total := v_total + v_pieces;
  end loop;
  if v_total = 0 then
    raise exception 'Enter at least one quantity to dispatch.';
  end if;

  if v_otp then
    insert into public.verification_codes (purpose, entity_id, order_id, holder_company_id, code)
    values ('DELIVERY', d.id, p_order_id, v_order.window_maker_company_id, app_private.generate_code());
  end if;

  perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'MATERIAL_DISPATCHED',
    'Material dispatched: ' || d.delivery_number,
    v_total || ' piece(s) of order ' || v_order.order_number || ' are on the way.'
      || case when v_otp then ' Share your delivery code with the driver on arrival.' else '' end);
  perform app_private.audit('DISPATCH_CREATED', 'delivery', d.id, p_order_id,
                            jsonb_build_object('delivery_number', d.delivery_number, 'pieces', v_total));
  perform app_private.refresh_order_status(p_order_id, 'Dispatch ' || d.delivery_number || ' created');
  return d.id;
end;
$$;

-- Colour party confirms with the window maker's code, or the window maker confirms receipt directly.
create or replace function public.confirm_delivery(
  p_delivery_id uuid, p_otp text default null, p_receiver_name text default null, p_remarks text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  d public.deliveries;
  v_order public.orders;
  di public.delivery_items;
  v_error text;
  v_total integer := 0;
  v_other uuid;
begin
  select * into d from public.deliveries where id = p_delivery_id for update;
  if not found or v.company_id is null or v.company_id not in (d.colour_party_company_id, d.window_maker_company_id) then
    raise exception 'Delivery not found.' using errcode = 'P0002';
  end if;
  v_order := app_private.lock_order(d.order_id);
  perform app_private.assert_order_workable(v_order);
  if d.status <> 'DISPATCHED' then
    raise exception 'Delivery % is already %.', d.delivery_number, d.status;
  end if;

  if d.otp_required and v.company_id = d.colour_party_company_id then
    v_error := app_private.check_code('DELIVERY', p_delivery_id, p_otp);
    if v_error is not null then
      return jsonb_build_object('ok', false, 'error', v_error);
    end if;
  end if;

  for di in select * from public.delivery_items where delivery_id = p_delivery_id loop
    update public.order_item_processing set delivered_pieces = delivered_pieces + di.pieces
     where order_item_id = di.order_item_id;
    perform app_private.log_movement(d.order_id, di.order_item_id, 'DELIVERED', di.pieces,
                                     d.colour_party_company_id, d.window_maker_company_id, null, null, d.id,
                                     nullif(trim(p_remarks), ''));
    v_total := v_total + di.pieces;
  end loop;

  update public.deliveries
     set status = 'DELIVERED', delivered_at = now(), delivered_confirmed_by = v.user_id,
         receiver_name = nullif(trim(p_receiver_name), ''),
         remarks = coalesce(nullif(trim(p_remarks), ''), remarks)
   where id = p_delivery_id;

  v_other := case when v.company_id = d.colour_party_company_id then d.window_maker_company_id else d.colour_party_company_id end;
  perform app_private.notify_company(v_other, d.order_id, 'DELIVERY_COMPLETED',
    'Delivery completed: ' || d.delivery_number,
    v_total || ' piece(s) of order ' || v_order.order_number || ' delivered.');
  perform app_private.audit('DELIVERY_CONFIRMED', 'delivery', p_delivery_id, d.order_id,
                            jsonb_build_object('pieces', v_total, 'receiver', p_receiver_name));
  perform app_private.refresh_order_status(d.order_id, 'Delivery ' || d.delivery_number || ' confirmed');
  return jsonb_build_object('ok', true, 'delivered_total', v_total);
end;
$$;
