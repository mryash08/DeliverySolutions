-- =============================================================================
-- Migration 3: internal workflow helpers (not exposed through the Data API)
-- =============================================================================

create type app_private.actor as (
  user_id       uuid,
  company_id    uuid,
  company_type  public.company_type,
  member_role   public.member_role,
  is_admin      boolean
);

-- Resolves the calling user. company_id/company_type are NULL unless the user's
-- membership and company are both active.
create or replace function app_private.get_actor()
returns app_private.actor
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v app_private.actor;
  v_company_status public.company_status;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '42501';
  end if;

  select p.id, m.company_id, c.company_type, m.role, (p.is_super_admin and p.is_active), c.status
    into v.user_id, v.company_id, v.company_type, v.member_role, v.is_admin, v_company_status
    from public.user_profiles p
    left join public.company_members m on m.user_id = p.id and m.is_active
    left join public.companies c on c.id = m.company_id
   where p.id = auth.uid()
     and p.is_active;

  if v.user_id is null then
    raise exception 'Your account is inactive. Contact the administrator.' using errcode = '42501';
  end if;

  if v_company_status is distinct from 'ACTIVE' then
    v.company_id := null;
    v.company_type := null;
  end if;

  return v;
end;
$$;

create or replace function app_private.require_company(p_type public.company_type)
returns app_private.actor
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
begin
  if v.company_id is null then
    raise exception 'Your company is not active yet. Wait for administrator approval.' using errcode = '42501';
  end if;
  if v.company_type is distinct from p_type then
    raise exception 'This action is not available for your company type.' using errcode = '42501';
  end if;
  return v;
end;
$$;

create or replace function app_private.require_admin()
returns app_private.actor
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
begin
  if not coalesce(v.is_admin, false) then
    raise exception 'Only the super administrator can do this.' using errcode = '42501';
  end if;
  return v;
end;
$$;

-- Duplicate-submission guard: returns false if this user already used the key.
create table app_private.idempotency_keys (
  user_id     uuid not null,
  key         text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, key)
);

create or replace function app_private.claim_idempotency(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if p_key is null or p_key = '' then
    return true;
  end if;
  insert into app_private.idempotency_keys (user_id, key)
  values (auth.uid(), left(p_key, 200))
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

create or replace function app_private.generate_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select lpad((abs(('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::int) % 1000000)::text, 6, '0');
$$;

create or replace function app_private.next_number(p_prefix text, p_seq regclass)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select p_prefix || '-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMM') || '-'
         || lpad(nextval(p_seq)::text, 5, '0');
$$;

-- Role-specific deep link for a company's view of an order.
create or replace function app_private.order_link(p_company_id uuid, p_order_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case c.company_type
           when 'WINDOW_MAKER' then '/window-maker/orders/' || p_order_id
           when 'SUPPLIER' then '/supplier/orders/' || p_order_id
           when 'COLOUR_PARTY' then '/colour-party/orders/' || p_order_id
         end
    from public.companies c where c.id = p_company_id;
$$;

-- In-app notification to every active member of a company.
create or replace function app_private.notify_company(
  p_company_id uuid, p_order_id uuid, p_type text, p_title text, p_body text,
  p_metadata jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link text;
begin
  if p_company_id is null then
    return;
  end if;
  v_link := case when p_order_id is not null then app_private.order_link(p_company_id, p_order_id) end;

  insert into public.notifications (user_id, company_id, order_id, type, title, body, link, metadata)
  select m.user_id, p_company_id, p_order_id, p_type, p_title, p_body, v_link, coalesce(p_metadata, '{}'::jsonb)
    from public.company_members m
    join public.user_profiles p on p.id = m.user_id
   where m.company_id = p_company_id
     and m.is_active
     and p.is_active;
end;
$$;

create or replace function app_private.audit(
  p_action text, p_entity_type text, p_entity_id uuid, p_order_id uuid,
  p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_company_id, action, entity_type, entity_id, order_id, details)
  values (auth.uid(), app_private.own_company_id(), p_action, p_entity_type, p_entity_id, p_order_id,
          coalesce(p_details, '{}'::jsonb));
$$;

create or replace function app_private.log_movement(
  p_order_id uuid, p_order_item_id uuid, p_type public.movement_type, p_pieces integer,
  p_from uuid, p_to uuid, p_allocation_id uuid default null, p_pickup_batch_id uuid default null,
  p_delivery_id uuid default null, p_remarks text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.material_movements (order_id, order_item_id, allocation_id, pickup_batch_id, delivery_id,
                                         movement_type, pieces, from_company_id, to_company_id, remarks, created_by)
  select p_order_id, p_order_item_id, p_allocation_id, p_pickup_batch_id, p_delivery_id,
         p_type, p_pieces, p_from, p_to, p_remarks, auth.uid()
   where p_pieces is not null and p_pieces <> 0;
$$;

-- Locks and returns an order. Raises when it does not exist.
create or replace function app_private.lock_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
begin
  select * into v from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- Workflow actions are only allowed on orders that are live.
create or replace function app_private.assert_order_workable(p_order public.orders)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_order.status = 'DRAFT' then
    raise exception 'Order % has not been submitted yet.', p_order.order_number;
  elsif p_order.status = 'ON_HOLD' then
    raise exception 'Order % is on hold. Resume it before continuing.', p_order.order_number;
  elsif p_order.status = 'CANCELLED' then
    raise exception 'Order % has been cancelled.', p_order.order_number;
  elsif p_order.status = 'COMPLETED' then
    raise exception 'Order % is already completed.', p_order.order_number;
  end if;
end;
$$;

-- Records an order status change with actor, time and remarks.
create or replace function app_private.set_order_status(
  p_order_id uuid, p_status public.order_status, p_remarks text, p_automatic boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.order_status;
begin
  select status into v_old from public.orders where id = p_order_id for update;
  if v_old is not distinct from p_status then
    return;
  end if;

  update public.orders
     set status = p_status,
         status_changed_at = now(),
         updated_by = coalesce(auth.uid(), updated_by),
         submitted_at = case when p_status = 'SUBMITTED' and submitted_at is null then now() else submitted_at end,
         completed_at = case when p_status = 'COMPLETED' then now() else completed_at end,
         cancelled_at = case when p_status = 'CANCELLED' then now() else cancelled_at end
   where id = p_order_id;

  insert into public.order_status_history (order_id, from_status, to_status, is_automatic, remarks, changed_by)
  values (p_order_id, v_old, p_status, p_automatic, p_remarks, auth.uid());
end;
$$;

-- -----------------------------------------------------------------------------
-- Quantity aggregates and status derivation
-- Order status for live orders is DERIVED from real quantities, so it can never
-- be set arbitrarily. Only DRAFT->SUBMITTED, hold/resume, cancel and
-- DELIVERED->COMPLETED are explicit (validated) transitions.
-- -----------------------------------------------------------------------------
create or replace function app_private.derive_order_status(p_order_id uuid)
returns public.order_status
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_effective   integer;
  v_alloc_count integer;
  v_accepted    integer;
  v_pending     integer;
  v_supplier_accepted integer;
  v_unfilled    integer;
  v_picked      integer;
  v_received    integer;
  v_active_batches integer;
  v_completed   integer;
  v_rejected    integer;
  v_ready       integer;
  v_dispatched  integer;
  v_delivered   integer;
  v_proc_started boolean;
begin
  select coalesce(sum(pieces - short_closed_pieces), 0)
    into v_effective
    from public.order_items where order_id = p_order_id;

  select count(*),
         coalesce(sum(case when status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP',
                                           'PARTIALLY_PICKED', 'PICKED_UP', 'CLOSED')
                           then confirmed_pieces else 0 end), 0),
         coalesce(sum(case when status = 'PENDING' then allocated_pieces else 0 end), 0),
         coalesce(sum(case when source = 'SUPPLIER'
                            and status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP',
                                           'PARTIALLY_PICKED', 'PICKED_UP', 'CLOSED')
                           then confirmed_pieces else 0 end), 0)
    into v_alloc_count, v_accepted, v_pending, v_supplier_accepted
    from public.supplier_allocations where order_id = p_order_id;
  v_unfilled := v_effective - v_accepted - v_pending;

  select coalesce(sum(i.picked_pieces), 0), coalesce(sum(i.received_pieces), 0)
    into v_picked, v_received
    from public.pickup_batch_items i
    join public.pickup_batches b on b.id = i.pickup_batch_id
   where b.order_id = p_order_id and b.status <> 'CANCELLED';

  select count(*) into v_active_batches
    from public.pickup_batches
   where order_id = p_order_id and status in ('PENDING', 'ASSIGNED', 'PICKED_UP', 'PARTIALLY_RECEIVED');

  select coalesce(sum(completed_pieces), 0), coalesce(sum(rejected_pieces), 0), coalesce(sum(ready_pieces), 0),
         coalesce(sum(dispatched_pieces), 0), coalesce(sum(delivered_pieces), 0)
    into v_completed, v_rejected, v_ready, v_dispatched, v_delivered
    from public.order_item_processing where order_id = p_order_id;

  select coalesce(bool_or(status <> 'PENDING'), false) into v_proc_started
    from public.processing_details where order_id = p_order_id;
  v_proc_started := v_proc_started or (v_completed + v_rejected) > 0;

  if v_effective > 0 and v_completed + v_rejected >= v_effective and v_completed > 0 and v_delivered >= v_completed then
    return 'DELIVERED';
  elsif v_dispatched > 0 then
    return 'DISPATCHED';
  elsif v_effective > 0 and v_completed + v_rejected >= v_effective and v_completed > 0 and v_ready >= v_completed then
    return 'READY_FOR_DELIVERY';
  elsif v_effective > 0 and v_completed + v_rejected >= v_effective then
    return 'PROCESSING_COMPLETED';
  elsif v_proc_started then
    return 'PROCESSING';
  elsif v_effective > 0 and v_received >= v_effective then
    return 'MATERIAL_RECEIVED';
  elsif v_picked > 0 or v_active_batches > 0 then
    return 'PICKUP_IN_PROGRESS';
  elsif v_effective > 0 and v_accepted >= v_effective then
    return 'SUPPLIER_CONFIRMED';
  elsif v_alloc_count > 0 and v_pending = 0 and v_unfilled > 0 then
    return 'REQUIRES_REALLOCATION';
  elsif v_pending > 0 and v_supplier_accepted > 0 then
    return 'PARTIALLY_ACCEPTED';
  elsif v_pending > 0 then
    return 'SUPPLIER_REVIEW';
  elsif v_accepted > 0 then
    return 'PARTIALLY_ACCEPTED';
  end if;
  return 'SUBMITTED';
end;
$$;

create or replace function app_private.refresh_order_status(p_order_id uuid, p_remarks text default null)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_new public.order_status;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.status in ('DRAFT', 'ON_HOLD', 'CANCELLED', 'COMPLETED') then
    return v_order.status;
  end if;

  v_new := app_private.derive_order_status(p_order_id);
  if v_new is distinct from v_order.status then
    perform app_private.set_order_status(p_order_id, v_new, p_remarks, true);

    if v_new = 'SUPPLIER_CONFIRMED' then
      perform app_private.notify_company(v_order.colour_party_company_id, p_order_id, 'SUPPLIERS_CONFIRMED',
        'Order ' || v_order.order_number || ': all material confirmed',
        'All supplier quantities are confirmed. Pickups can now be scheduled.');
      perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'SUPPLIERS_CONFIRMED',
        'Order ' || v_order.order_number || ': all material confirmed',
        'Every line is fully confirmed by suppliers.');
    elsif v_new = 'REQUIRES_REALLOCATION' then
      perform app_private.notify_company(v_order.window_maker_company_id, p_order_id, 'REALLOCATION_REQUIRED',
        'Order ' || v_order.order_number || ' needs reallocation',
        'Some quantity was rejected or is unallocated. Assign it to another supplier.');
    end if;
  end if;
  return v_new;
end;
$$;

-- Pieces of an allocation already scheduled on pickups (picked quantity once
-- picked, expected quantity before that). Cancelled batches are ignored.
create or replace function app_private.allocation_scheduled(p_allocation_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(coalesce(i.picked_pieces, i.expected_pieces)), 0)::integer
    from public.pickup_batch_items i
    join public.pickup_batches b on b.id = i.pickup_batch_id
   where i.allocation_id = p_allocation_id
     and b.status <> 'CANCELLED';
$$;

-- Committed (= not available for new allocation) pieces of a bill line.
create or replace function app_private.item_committed(p_order_item_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case
           when status = 'PENDING' then allocated_pieces
           when status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED',
                           'PICKED_UP', 'CLOSED') then confirmed_pieces
           else 0 end), 0)::integer
    from public.supplier_allocations
   where order_item_id = p_order_item_id;
$$;

create or replace function app_private.log_allocation_event(
  p_allocation_id uuid, p_order_id uuid, p_event text, p_from public.allocation_status,
  p_to public.allocation_status, p_pieces integer, p_remarks text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.allocation_events (allocation_id, order_id, event, from_status, to_status, pieces, remarks, actor_id)
  values (p_allocation_id, p_order_id, p_event, p_from, p_to, p_pieces, p_remarks, auth.uid());
$$;

-- Moves an accepted allocation through READY/PARTIALLY_PICKED/PICKED_UP/CLOSED
-- based on its pickup records.
create or replace function app_private.refresh_allocation_status(p_allocation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.supplier_allocations;
  v_picked integer;
  v_received integer;
  v_new public.allocation_status;
begin
  select * into a from public.supplier_allocations where id = p_allocation_id for update;
  if a.status in ('PENDING', 'REJECTED', 'CANCELLED') then
    return;
  end if;

  select coalesce(sum(i.picked_pieces), 0), coalesce(sum(i.received_pieces), 0)
    into v_picked, v_received
    from public.pickup_batch_items i
    join public.pickup_batches b on b.id = i.pickup_batch_id
   where i.allocation_id = p_allocation_id and b.status <> 'CANCELLED';

  v_new := case
    when a.confirmed_pieces > 0 and v_picked >= a.confirmed_pieces and v_received >= v_picked then 'CLOSED'
    when a.confirmed_pieces > 0 and v_picked >= a.confirmed_pieces then 'PICKED_UP'
    when v_picked > 0 then 'PARTIALLY_PICKED'
    when a.ready_pieces > 0 then 'READY_FOR_PICKUP'
    when a.confirmed_pieces < a.allocated_pieces then 'PARTIALLY_ACCEPTED'
    else 'ACCEPTED'
  end::public.allocation_status;

  if v_new is distinct from a.status then
    update public.supplier_allocations set status = v_new where id = p_allocation_id;
    perform app_private.log_allocation_event(p_allocation_id, a.order_id, 'STATUS_CHANGED', a.status, v_new, null, null);
  end if;
end;
$$;

-- Received quantity per line = sum of pickup receipts for that line.
create or replace function app_private.sync_item_received(p_order_item_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.order_item_processing p
     set received_pieces = (
       select coalesce(sum(i.received_pieces), 0)
         from public.pickup_batch_items i
         join public.pickup_batches b on b.id = i.pickup_batch_id
        where i.order_item_id = p_order_item_id and b.status <> 'CANCELLED')
   where p.order_item_id = p_order_item_id;
$$;

create or replace function app_private.refresh_item_processing_status(p_order_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.order_item_processing;
  v_effective integer;
  v_started boolean;
  v_new public.processing_status;
begin
  select * into p from public.order_item_processing where order_item_id = p_order_item_id for update;
  if not found then
    return;
  end if;
  select pieces - short_closed_pieces into v_effective from public.order_items where id = p_order_item_id;
  select status <> 'PENDING' into v_started from public.processing_details where id = p.processing_detail_id;

  v_new := case
    when v_effective > 0 and p.completed_pieces + p.rejected_pieces >= v_effective then 'COMPLETED'
    when p.status = 'REWORK_REQUIRED' and p.completed_pieces + p.rejected_pieces < p.received_pieces then 'REWORK_REQUIRED'
    when p.completed_pieces + p.rejected_pieces > 0 then 'PARTIALLY_COMPLETED'
    when coalesce(v_started, false) and p.received_pieces > 0 then 'IN_PROGRESS'
    else 'PENDING'
  end::public.processing_status;

  if v_new is distinct from p.status then
    update public.order_item_processing set status = v_new where id = p.id;
  end if;
end;
$$;

create or replace function app_private.refresh_processing_status(p_order_id uuid)
returns public.processing_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.processing_details;
  v_total integer;
  v_done integer;
  v_any_done boolean;
  v_rework boolean;
  v_new public.processing_status;
begin
  select * into d from public.processing_details where order_id = p_order_id for update;
  if not found or d.status = 'PENDING' then
    return d.status;
  end if;

  select count(*),
         count(*) filter (where p.completed_pieces + p.rejected_pieces >= i.pieces - i.short_closed_pieces),
         coalesce(bool_or(p.completed_pieces + p.rejected_pieces > 0), false),
         coalesce(bool_or(p.status = 'REWORK_REQUIRED'), false)
    into v_total, v_done, v_any_done, v_rework
    from public.order_item_processing p
    join public.order_items i on i.id = p.order_item_id
   where p.order_id = p_order_id;

  v_new := case
    when v_rework then 'REWORK_REQUIRED'
    when v_total > 0 and v_done = v_total then 'COMPLETED'
    when v_any_done then 'PARTIALLY_COMPLETED'
    else 'IN_PROGRESS'
  end::public.processing_status;

  if v_new is distinct from d.status then
    update public.processing_details
       set status = v_new,
           completed_at = case when v_new = 'COMPLETED' then now() else null end
     where id = d.id;
  end if;
  return v_new;
end;
$$;

-- Verifies a one-time code. Returns NULL on success or an error message.
-- It does NOT raise on a wrong code, so the attempt counter is persisted.
create or replace function app_private.check_code(p_purpose text, p_entity_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.verification_codes;
begin
  select * into v from public.verification_codes
   where purpose = p_purpose and entity_id = p_entity_id for update;
  if not found then
    return 'No verification code exists for this record.';
  end if;
  if v.verified_at is not null then
    return null;
  end if;
  if v.attempts >= v.max_attempts then
    return 'Too many incorrect attempts. Ask the code holder to generate a new code.';
  end if;
  if v.expires_at < now() then
    return 'The verification code has expired. Ask the code holder to generate a new code.';
  end if;
  if p_code is null or trim(p_code) <> v.code then
    update public.verification_codes set attempts = attempts + 1 where id = v.id;
    return 'Incorrect verification code. ' || (v.max_attempts - v.attempts - 1) || ' attempt(s) left.';
  end if;
  update public.verification_codes set verified_at = now() where id = v.id;
  return null;
end;
$$;

-- Workflow internals are only called from SECURITY DEFINER functions. API roles
-- keep EXECUTE only on the read-only identity helpers used by RLS policies.
revoke all on all functions in schema app_private from public, anon, authenticated;
grant execute on all functions in schema app_private to service_role;
grant execute on function
  app_private.is_super_admin(),
  app_private.current_company_id(),
  app_private.own_company_id(),
  app_private.can_view_order(uuid),
  app_private.is_order_principal(uuid),
  app_private.is_order_window_maker(uuid),
  app_private.supplier_has_item(uuid),
  app_private.can_view_pickup(uuid),
  app_private.can_view_attachment(uuid, uuid, boolean, uuid, uuid)
to authenticated;
