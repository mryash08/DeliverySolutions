-- =============================================================================
-- Migration 6: attachments, notifications, company profile, admin functions,
-- reporting views, storage bucket and function privileges
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Attachments (files live in the private "order-files" bucket; the server
-- uploads them through signed URLs and registers metadata here)
-- -----------------------------------------------------------------------------
create or replace function public.can_upload_attachment(p_order_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found or v_order.status = 'CANCELLED' then
    return false;
  end if;
  return v.is_admin
      or v.company_id = v_order.window_maker_company_id
      or (v_order.status <> 'DRAFT' and app_private.can_view_order(p_order_id));
end;
$$;

-- p: { order_id, storage_path, file_name, mime_type, size_bytes, category, description?,
--      visible_to_suppliers?, order_item_id?, allocation_id?, pickup_batch_id?, delivery_id?, processing? }
create or replace function public.register_attachment(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  v_order_id uuid := (p ->> 'order_id')::uuid;
  v_order public.orders;
  v_id uuid;
  v_category public.attachment_category := coalesce(nullif(p ->> 'category', ''), 'OTHER')::public.attachment_category;
  v_mime text := lower(p ->> 'mime_type');
  v_size bigint := (p ->> 'size_bytes')::bigint;
  v_path text := p ->> 'storage_path';
  v_processing uuid;
begin
  if not public.can_upload_attachment(v_order_id) then
    raise exception 'You cannot add files to this order.' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = v_order_id;
  if v_mime not in ('image/jpeg', 'image/png', 'application/pdf') then
    raise exception 'Only JPG, PNG and PDF files are allowed.';
  end if;
  if v_size is null or v_size <= 0 or v_size > 10485760 then
    raise exception 'Files must be smaller than 10 MB.';
  end if;
  if v_path is null or v_path not like v_order_id::text || '/%' then
    raise exception 'Invalid storage path.';
  end if;

  if (p ->> 'order_item_id') is not null and not exists (
       select 1 from public.order_items where id = (p ->> 'order_item_id')::uuid and order_id = v_order_id) then
    raise exception 'Order line does not belong to this order.';
  end if;
  if (p ->> 'allocation_id') is not null and not exists (
       select 1 from public.supplier_allocations where id = (p ->> 'allocation_id')::uuid and order_id = v_order_id) then
    raise exception 'Allocation does not belong to this order.';
  end if;
  if (p ->> 'pickup_batch_id') is not null and not exists (
       select 1 from public.pickup_batches where id = (p ->> 'pickup_batch_id')::uuid and order_id = v_order_id) then
    raise exception 'Pickup does not belong to this order.';
  end if;
  if (p ->> 'delivery_id') is not null and not exists (
       select 1 from public.deliveries where id = (p ->> 'delivery_id')::uuid and order_id = v_order_id) then
    raise exception 'Delivery does not belong to this order.';
  end if;
  if v_category in ('PROCESSING_BEFORE', 'PROCESSING_AFTER') or coalesce((p ->> 'processing')::boolean, false) then
    select id into v_processing from public.processing_details where order_id = v_order_id;
  end if;

  insert into public.attachments (order_id, order_item_id, allocation_id, pickup_batch_id, processing_detail_id,
                                  delivery_id, category, storage_path, file_name, mime_type, size_bytes, description,
                                  visible_to_suppliers, uploaded_by, uploaded_by_company_id)
  values (v_order_id, (p ->> 'order_item_id')::uuid, (p ->> 'allocation_id')::uuid, (p ->> 'pickup_batch_id')::uuid,
          v_processing, (p ->> 'delivery_id')::uuid, v_category, v_path, left(p ->> 'file_name', 255), v_mime, v_size,
          nullif(trim(p ->> 'description'), ''),
          coalesce((p ->> 'visible_to_suppliers')::boolean, false) and v.company_id = v_order.window_maker_company_id,
          v.user_id, v.company_id)
  returning id into v_id;

  perform app_private.audit('ATTACHMENT_ADDED', 'attachment', v_id, v_order_id,
                            jsonb_build_object('category', v_category, 'file_name', p ->> 'file_name'));
  return v_id;
end;
$$;

-- Soft-deletes the record and returns the storage path so the server can remove the object.
create or replace function public.delete_attachment(p_attachment_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.get_actor();
  a public.attachments;
begin
  select * into a from public.attachments where id = p_attachment_id and deleted_at is null for update;
  if not found then
    raise exception 'File not found.' using errcode = 'P0002';
  end if;
  if not (v.is_admin or a.uploaded_by = v.user_id
          or (v.company_id is not null and a.uploaded_by_company_id = v.company_id)) then
    raise exception 'Only the uploader can delete this file.' using errcode = '42501';
  end if;
  update public.attachments set deleted_at = now() where id = p_attachment_id;
  perform app_private.audit('ATTACHMENT_DELETED', 'attachment', p_attachment_id, a.order_id,
                            jsonb_build_object('file_name', a.file_name));
  return a.storage_path;
end;
$$;

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '42501';
  end if;
  update public.notifications
     set is_read = true, read_at = now()
   where user_id = auth.uid() and not is_read
     and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Company self-service profile (contact details only; type/status are admin-only)
-- -----------------------------------------------------------------------------
create or replace function public.update_my_company(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := app_private.own_company_id();
  v_role public.member_role;
begin
  select role into v_role from public.company_members where user_id = auth.uid() and is_active;
  if v_company is null or v_role not in ('OWNER', 'MANAGER') then
    raise exception 'Only the company owner or a manager can edit the company profile.' using errcode = '42501';
  end if;
  if coalesce(trim(p ->> 'name'), '') = '' then
    raise exception 'Company name is required.';
  end if;
  update public.companies
     set name = left(trim(p ->> 'name'), 200),
         contact_person = nullif(trim(p ->> 'contact_person'), ''),
         phone = nullif(trim(p ->> 'phone'), ''),
         email = nullif(trim(p ->> 'email'), ''),
         address_line = nullif(trim(p ->> 'address_line'), ''),
         city = nullif(trim(p ->> 'city'), ''),
         state = nullif(trim(p ->> 'state'), ''),
         pincode = nullif(trim(p ->> 'pincode'), ''),
         gst_number = nullif(trim(p ->> 'gst_number'), '')
   where id = v_company;
  perform app_private.audit('COMPANY_PROFILE_UPDATED', 'company', v_company, null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Super admin functions
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_company_status(
  p_company_id uuid, p_status text, p_remarks text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_admin();
  c public.companies;
begin
  select * into c from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'Company not found.' using errcode = 'P0002';
  end if;
  if p_status not in ('PENDING', 'ACTIVE', 'SUSPENDED') then
    raise exception 'Invalid company status.';
  end if;
  if p_status = 'SUSPENDED' and coalesce(trim(p_remarks), '') = '' then
    raise exception 'Enter a reason for suspending the company.';
  end if;
  update public.companies
     set status = p_status::public.company_status,
         status_remarks = nullif(trim(p_remarks), ''),
         approved_at = case when p_status = 'ACTIVE' and approved_at is null then now() else approved_at end,
         approved_by = case when p_status = 'ACTIVE' and approved_by is null then v.user_id else approved_by end
   where id = p_company_id;
  perform app_private.notify_company(p_company_id, null, 'COMPANY_STATUS',
    case p_status when 'ACTIVE' then 'Your company account is active'
                  when 'SUSPENDED' then 'Your company account has been suspended'
                  else 'Your company account is pending review' end,
    nullif(trim(p_remarks), ''));
  perform app_private.audit('COMPANY_STATUS_CHANGED', 'company', p_company_id, null,
                            jsonb_build_object('from', c.status, 'to', p_status, 'remarks', p_remarks));
end;
$$;

create or replace function public.admin_assign_member(
  p_user_id uuid, p_company_id uuid, p_role text, p_active boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_admin();
begin
  if not exists (select 1 from public.user_profiles where id = p_user_id) then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if p_company_id is null then
    delete from public.company_members where user_id = p_user_id;
    perform app_private.audit('MEMBER_REMOVED', 'user', p_user_id, null);
    return;
  end if;
  if not exists (select 1 from public.companies where id = p_company_id) then
    raise exception 'Company not found.' using errcode = 'P0002';
  end if;
  if p_role not in ('OWNER', 'MANAGER', 'STAFF', 'DRIVER') then
    raise exception 'Invalid role.';
  end if;
  insert into public.company_members (company_id, user_id, role, is_active)
  values (p_company_id, p_user_id, p_role::public.member_role, coalesce(p_active, true))
  on conflict (user_id) do update
     set company_id = excluded.company_id, role = excluded.role, is_active = excluded.is_active;
  perform app_private.audit('MEMBER_ASSIGNED', 'user', p_user_id, null,
                            jsonb_build_object('company_id', p_company_id, 'role', p_role, 'active', p_active));
end;
$$;

create or replace function public.admin_set_user_flags(
  p_user_id uuid, p_is_active boolean default null, p_is_super_admin boolean default null,
  p_full_name text default null, p_phone text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_admin();
begin
  if p_user_id = v.user_id and (p_is_active = false or p_is_super_admin = false) then
    raise exception 'You cannot deactivate or demote your own account.';
  end if;
  update public.user_profiles
     set is_active = coalesce(p_is_active, is_active),
         is_super_admin = coalesce(p_is_super_admin, is_super_admin),
         full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
         phone = case when p_phone is null then phone else nullif(trim(p_phone), '') end
   where id = p_user_id;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  perform app_private.audit('USER_UPDATED', 'user', p_user_id, null,
                            jsonb_build_object('is_active', p_is_active, 'is_super_admin', p_is_super_admin));
end;
$$;

-- Broadcast an announcement to one company, all companies of a type, or everyone.
create or replace function public.admin_broadcast_notification(
  p_title text, p_body text, p_company_id uuid default null, p_company_type text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v app_private.actor := app_private.require_admin();
  v_count integer;
begin
  if coalesce(trim(p_title), '') = '' then
    raise exception 'Title is required.';
  end if;
  insert into public.notifications (user_id, company_id, type, title, body)
  select m.user_id, m.company_id, 'ANNOUNCEMENT', trim(p_title), nullif(trim(p_body), '')
    from public.company_members m
    join public.companies c on c.id = m.company_id
    join public.user_profiles u on u.id = m.user_id
   where m.is_active and u.is_active
     and (p_company_id is null or m.company_id = p_company_id)
     and (p_company_type is null or c.company_type::text = p_company_type);
  get diagnostics v_count = row_count;
  perform app_private.audit('NOTIFICATION_BROADCAST', 'notification', null, null,
                            jsonb_build_object('title', p_title, 'recipients', v_count,
                                               'company_id', p_company_id, 'company_type', p_company_type));
  return v_count;
end;
$$;

create or replace function public.admin_log(p_action text, p_entity_type text, p_entity_id uuid, p_details jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.require_admin();
  perform app_private.audit(p_action, p_entity_type, p_entity_id, null, p_details);
end;
$$;

-- -----------------------------------------------------------------------------
-- Reporting views. security_invoker = true makes them obey the caller's RLS,
-- so every company only ever aggregates rows it is allowed to see.
-- -----------------------------------------------------------------------------
create or replace view public.order_overview
with (security_invoker = true) as
select
  o.id, o.order_number, o.status, o.window_maker_company_id, o.colour_party_company_id,
  wm.name as window_maker_name, cp.name as colour_party_name,
  o.customer_name, o.reference, o.required_by_date, o.requested_processing_type, o.requested_colour,
  o.submitted_at, o.completed_at, o.cancelled_at, o.status_changed_at, o.created_at, o.updated_at,
  (o.required_by_date is not null and o.required_by_date < (now() at time zone 'Asia/Kolkata')::date
     and o.status not in ('DELIVERED', 'COMPLETED', 'CANCELLED', 'DRAFT')) as is_delayed,
  coalesce(li.line_count, 0)::integer as line_count,
  coalesce(li.total_pieces, 0)::integer as total_pieces,
  coalesce(li.total_running_feet, 0)::numeric(14, 2) as total_running_feet,
  coalesce(li.effective_pieces, 0)::integer as effective_pieces,
  coalesce(al.accepted_pieces, 0)::integer as accepted_pieces,
  coalesce(al.pending_pieces, 0)::integer as pending_pieces,
  coalesce(pk.picked_pieces, 0)::integer as picked_pieces,
  coalesce(pk.received_pieces, 0)::integer as received_pieces,
  coalesce(pr.completed_pieces, 0)::integer as completed_pieces,
  coalesce(pr.rejected_pieces, 0)::integer as rejected_pieces,
  coalesce(pr.delivered_pieces, 0)::integer as delivered_pieces
from public.orders o
left join public.companies wm on wm.id = o.window_maker_company_id
left join public.companies cp on cp.id = o.colour_party_company_id
left join lateral (
  select count(*) as line_count, sum(i.pieces) as total_pieces, sum(i.length_feet * i.pieces) as total_running_feet,
         sum(i.pieces - i.short_closed_pieces) as effective_pieces
    from public.order_items i where i.order_id = o.id) li on true
left join lateral (
  select sum(case when a.status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED',
                                    'PICKED_UP', 'CLOSED') then a.confirmed_pieces else 0 end) as accepted_pieces,
         sum(case when a.status = 'PENDING' then a.allocated_pieces else 0 end) as pending_pieces
    from public.supplier_allocations a where a.order_id = o.id) al on true
left join lateral (
  select sum(bi.picked_pieces) as picked_pieces, sum(bi.received_pieces) as received_pieces
    from public.pickup_batch_items bi join public.pickup_batches b on b.id = bi.pickup_batch_id
   where b.order_id = o.id and b.status <> 'CANCELLED') pk on true
left join lateral (
  select sum(p.completed_pieces) as completed_pieces, sum(p.rejected_pieces) as rejected_pieces,
         sum(p.delivered_pieces) as delivered_pieces
    from public.order_item_processing p where p.order_id = o.id) pr on true;

create or replace view public.order_item_progress
with (security_invoker = true) as
select
  i.id as order_item_id, i.order_id, i.line_no, i.section_id, s.name as section_name, s.code as section_code,
  i.size_id, z.size_mm, i.length_feet, i.pieces, i.unit, i.remarks, i.short_closed_pieces,
  (i.pieces - i.short_closed_pieces) as effective_pieces,
  (i.length_feet * i.pieces)::numeric(14, 2) as running_feet,
  coalesce(al.pending_pieces, 0)::integer as pending_pieces,
  coalesce(al.accepted_pieces, 0)::integer as accepted_pieces,
  coalesce(al.supplier_ready_pieces, 0)::integer as supplier_ready_pieces,
  greatest(i.pieces - i.short_closed_pieces - coalesce(al.pending_pieces, 0) - coalesce(al.accepted_pieces, 0), 0)::integer
    as unallocated_pieces,
  coalesce(pk.scheduled_pieces, 0)::integer as scheduled_pieces,
  coalesce(pk.picked_pieces, 0)::integer as picked_pieces,
  coalesce(pk.received_pieces, 0)::integer as received_pieces,
  coalesce(p.completed_pieces, 0) as completed_pieces,
  coalesce(p.rejected_pieces, 0) as rejected_pieces,
  coalesce(p.ready_pieces, 0) as ready_pieces,
  coalesce(p.dispatched_pieces, 0) as dispatched_pieces,
  coalesce(p.delivered_pieces, 0) as delivered_pieces,
  p.status as processing_status
from public.order_items i
join public.section_master s on s.id = i.section_id
join public.size_master z on z.id = i.size_id
left join lateral (
  select sum(case when a.status = 'PENDING' then a.allocated_pieces else 0 end) as pending_pieces,
         sum(case when a.status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED',
                                    'PICKED_UP', 'CLOSED') then a.confirmed_pieces else 0 end) as accepted_pieces,
         sum(case when a.status in ('READY_FOR_PICKUP', 'PARTIALLY_PICKED', 'PICKED_UP', 'CLOSED')
                  then a.ready_pieces else 0 end) as supplier_ready_pieces
    from public.supplier_allocations a where a.order_item_id = i.id) al on true
left join lateral (
  select sum(coalesce(bi.picked_pieces, bi.expected_pieces)) as scheduled_pieces,
         sum(bi.picked_pieces) as picked_pieces, sum(bi.received_pieces) as received_pieces
    from public.pickup_batch_items bi join public.pickup_batches b on b.id = bi.pickup_batch_id
   where bi.order_item_id = i.id and b.status <> 'CANCELLED') pk on true
left join public.order_item_processing p on p.order_item_id = i.id;

create or replace view public.allocation_overview
with (security_invoker = true) as
select
  a.id, a.order_id, a.order_item_id, a.supplier_company_id, a.source, a.allocated_pieces, a.confirmed_pieces,
  a.ready_pieces, a.status, a.remarks, a.supplier_remarks, a.previous_allocation_id, a.responded_at, a.ready_at,
  a.created_at, a.updated_at,
  o.order_number, o.status as order_status, o.window_maker_company_id, o.colour_party_company_id,
  o.required_by_date, wm.name as window_maker_name, sup.name as supplier_name,
  i.line_no, i.section_id, s.name as section_name, z.size_mm, i.length_feet, i.pieces as line_pieces,
  coalesce(pk.scheduled_pieces, 0)::integer as scheduled_pieces,
  coalesce(pk.picked_pieces, 0)::integer as picked_pieces,
  coalesce(pk.received_pieces, 0)::integer as received_pieces
from public.supplier_allocations a
join public.orders o on o.id = a.order_id
join public.order_items i on i.id = a.order_item_id
join public.section_master s on s.id = i.section_id
join public.size_master z on z.id = i.size_id
left join public.companies wm on wm.id = o.window_maker_company_id
left join public.companies sup on sup.id = a.supplier_company_id
left join lateral (
  select sum(coalesce(bi.picked_pieces, bi.expected_pieces)) as scheduled_pieces,
         sum(bi.picked_pieces) as picked_pieces, sum(bi.received_pieces) as received_pieces
    from public.pickup_batch_items bi join public.pickup_batches b on b.id = bi.pickup_batch_id
   where bi.allocation_id = a.id and b.status <> 'CANCELLED') pk on true;

grant select on public.order_overview, public.order_item_progress, public.allocation_overview to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: private bucket, accessed only by the server (service role) after
-- authorisation checks. No storage.objects policies are created on purpose.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-files', 'order-files', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Function privileges: RPCs are callable by signed-in users only.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
