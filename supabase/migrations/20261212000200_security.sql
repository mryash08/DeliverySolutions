-- =============================================================================
-- Migration 2: identity helpers, signup trigger, Row Level Security, grants
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Identity helpers (SECURITY DEFINER so they can be used inside RLS policies
-- without recursive policy evaluation). They live in app_private, which is not
-- exposed through the Data API.
-- -----------------------------------------------------------------------------
create or replace function app_private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_super_admin and p.is_active
       from public.user_profiles p
      where p.id = (select auth.uid())),
    false);
$$;

-- Company of the current user, only when user, membership and company are active.
create or replace function app_private.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id
    from public.company_members m
    join public.companies c on c.id = m.company_id
    join public.user_profiles p on p.id = m.user_id
   where m.user_id = (select auth.uid())
     and m.is_active
     and p.is_active
     and c.status = 'ACTIVE'
   limit 1;
$$;

-- Company of the current user regardless of approval status (own-profile screens).
create or replace function app_private.own_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id
    from public.company_members m
   where m.user_id = (select auth.uid())
   limit 1;
$$;

create or replace function app_private.can_view_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_super_admin()
      or exists (
        select 1
          from public.orders o
         where o.id = p_order_id
           and (
             o.window_maker_company_id = app_private.current_company_id()
             or (o.status <> 'DRAFT' and o.colour_party_company_id = app_private.current_company_id())
             or (o.status <> 'DRAFT' and exists (
                   select 1 from public.supplier_allocations a
                    where a.order_id = o.id
                      and a.supplier_company_id = app_private.current_company_id()
                      and a.source = 'SUPPLIER'))
           )
      );
$$;

-- Window maker or colour party of the order (the two parties that see the whole order).
create or replace function app_private.is_order_principal(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_super_admin()
      or exists (
        select 1 from public.orders o
         where o.id = p_order_id
           and (
             o.window_maker_company_id = app_private.current_company_id()
             or (o.status <> 'DRAFT' and o.colour_party_company_id = app_private.current_company_id())
           )
      );
$$;

create or replace function app_private.is_order_window_maker(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order_id
       and o.window_maker_company_id = app_private.current_company_id());
$$;

create or replace function app_private.supplier_has_item(p_order_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.supplier_allocations a
      join public.orders o on o.id = a.order_id
     where a.order_item_id = p_order_item_id
       and a.source = 'SUPPLIER'
       and o.status <> 'DRAFT'
       and a.supplier_company_id = app_private.current_company_id());
$$;

create or replace function app_private.can_view_pickup(p_batch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_super_admin()
      or exists (
        select 1 from public.pickup_batches b
          join public.orders o on o.id = b.order_id
         where b.id = p_batch_id
           and (
             b.colour_party_company_id = app_private.current_company_id()
             or b.source_company_id = app_private.current_company_id()
             or o.window_maker_company_id = app_private.current_company_id()
           )
      );
$$;

create or replace function app_private.can_view_attachment(
  p_order_id uuid, p_uploaded_by_company uuid, p_visible_to_suppliers boolean,
  p_allocation_id uuid, p_pickup_batch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_order_principal(p_order_id)
      or (p_uploaded_by_company is not null and p_uploaded_by_company = app_private.current_company_id())
      or (p_visible_to_suppliers and app_private.can_view_order(p_order_id))
      or (p_allocation_id is not null and exists (
            select 1 from public.supplier_allocations a
             where a.id = p_allocation_id
               and a.supplier_company_id = app_private.current_company_id()))
      or (p_pickup_batch_id is not null and exists (
            select 1 from public.pickup_batches b
             where b.id = p_pickup_batch_id
               and b.source_company_id = app_private.current_company_id()));
$$;

-- Snapshot of who performed a history entry (name + company at that moment),
-- so every party can see "who changed it" without reading other companies' profiles.
create or replace function app_private.stamp_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  v_actor := coalesce(to_jsonb(new) ->> 'changed_by', to_jsonb(new) ->> 'actor_id')::uuid;
  v_actor := coalesce(v_actor, auth.uid());
  if v_actor is not null and new.actor_name is null then
    select p.full_name, c.name
      into new.actor_name, new.actor_company_name
      from public.user_profiles p
      left join public.company_members m on m.user_id = p.id
      left join public.companies c on c.id = m.company_id
     where p.id = v_actor;
    if new.actor_company_name is null and exists (
         select 1 from public.user_profiles where id = v_actor and is_super_admin) then
      new.actor_company_name := 'Platform administrator';
    end if;
  end if;
  return new;
end;
$$;

create trigger order_status_history_stamp before insert on public.order_status_history
  for each row execute function app_private.stamp_actor();
create trigger allocation_events_stamp before insert on public.allocation_events
  for each row execute function app_private.stamp_actor();

grant execute on all functions in schema app_private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Signup: create the profile and, for self-registration, a PENDING company
-- with the new user as OWNER. Privileged flags are never taken from metadata.
-- -----------------------------------------------------------------------------
create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_company_id uuid;
  v_type public.company_type;
begin
  insert into public.user_profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    new.email,
    nullif(trim(v_meta ->> 'phone'), '')
  )
  on conflict (id) do nothing;

  if coalesce(v_meta ->> 'company_name', '') <> ''
     and (v_meta ->> 'company_type') in ('WINDOW_MAKER', 'SUPPLIER', 'COLOUR_PARTY') then
    v_type := (v_meta ->> 'company_type')::public.company_type;

    insert into public.companies (name, company_type, status, contact_person, phone, email, city, address_line)
    values (
      left(trim(v_meta ->> 'company_name'), 200),
      v_type,
      'PENDING',
      nullif(trim(v_meta ->> 'full_name'), ''),
      nullif(trim(v_meta ->> 'phone'), ''),
      new.email,
      nullif(trim(v_meta ->> 'city'), ''),
      nullif(trim(v_meta ->> 'address_line'), '')
    )
    returning id into v_company_id;

    insert into public.company_members (company_id, user_id, role)
    values (v_company_id, new.id, 'OWNER');

    insert into public.audit_logs (actor_id, actor_company_id, action, entity_type, entity_id, details)
    values (new.id, v_company_id, 'COMPANY_REGISTERED', 'company', v_company_id,
            jsonb_build_object('company_type', v_type));
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- Keep the cached e-mail in user_profiles in sync.
create or replace function app_private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function app_private.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- All workflow writes go through SECURITY DEFINER functions (migration 3).
-- Direct table writes are only allowed where explicitly granted below.
-- -----------------------------------------------------------------------------
alter table public.companies                  enable row level security;
alter table public.user_profiles              enable row level security;
alter table public.company_members            enable row level security;
alter table public.section_master             enable row level security;
alter table public.size_master                enable row level security;
alter table public.section_size_mapping       enable row level security;
alter table public.orders                     enable row level security;
alter table public.order_items                enable row level security;
alter table public.supplier_allocations       enable row level security;
alter table public.supplier_allocation_rates  enable row level security;
alter table public.allocation_events          enable row level security;
alter table public.processing_details         enable row level security;
alter table public.order_item_processing      enable row level security;
alter table public.pickup_batches             enable row level security;
alter table public.pickup_batch_items         enable row level security;
alter table public.deliveries                 enable row level security;
alter table public.delivery_items             enable row level security;
alter table public.material_movements         enable row level security;
alter table public.order_status_history       enable row level security;
alter table public.notifications              enable row level security;
alter table public.notification_outbox        enable row level security;
alter table public.attachments                enable row level security;
alter table public.audit_logs                 enable row level security;
alter table public.verification_codes         enable row level security;

-- Start from zero privileges for API roles and grant only what is needed.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;

-- Companies: active companies form the business directory; own company always visible.
create policy companies_select on public.companies for select to authenticated
  using (
    status = 'ACTIVE'
    or id = (select app_private.own_company_id())
    or (select app_private.is_super_admin())
  );
create policy companies_admin_insert on public.companies for insert to authenticated
  with check ((select app_private.is_super_admin()));
create policy companies_admin_update on public.companies for update to authenticated
  using ((select app_private.is_super_admin()))
  with check ((select app_private.is_super_admin()));
grant insert, update on public.companies to authenticated;

-- User profiles: self, colleagues, admin. Users may edit only name/phone of themselves.
create policy user_profiles_select on public.user_profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select app_private.is_super_admin())
    or exists (
      select 1 from public.company_members m
       where m.user_id = user_profiles.id
         and m.company_id = (select app_private.own_company_id()))
  );
create policy user_profiles_update_self on public.user_profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
grant update (full_name, phone) on public.user_profiles to authenticated;

create policy company_members_select on public.company_members for select to authenticated
  using (
    company_id = (select app_private.own_company_id())
    or (select app_private.is_super_admin())
  );

-- Catalogue: readable by every signed-in user, writable by super admin.
create policy section_master_select on public.section_master for select to authenticated using (true);
create policy section_master_admin_write on public.section_master for all to authenticated
  using ((select app_private.is_super_admin())) with check ((select app_private.is_super_admin()));
create policy size_master_select on public.size_master for select to authenticated using (true);
create policy size_master_admin_write on public.size_master for all to authenticated
  using ((select app_private.is_super_admin())) with check ((select app_private.is_super_admin()));
create policy section_size_mapping_select on public.section_size_mapping for select to authenticated using (true);
create policy section_size_mapping_admin_write on public.section_size_mapping for all to authenticated
  using ((select app_private.is_super_admin())) with check ((select app_private.is_super_admin()));
grant insert, update, delete on public.section_master, public.size_master, public.section_size_mapping to authenticated;

-- Orders
create policy orders_select on public.orders for select to authenticated
  using ((select app_private.can_view_order(id)));

-- Order lines: suppliers only see the lines allocated to them.
create policy order_items_select on public.order_items for select to authenticated
  using (
    (select app_private.is_order_principal(order_id))
    or (select app_private.supplier_has_item(id))
  );

-- Allocations: supplier sees only its own; colour party sees accepted ones.
create policy supplier_allocations_select on public.supplier_allocations for select to authenticated
  using (
    (select app_private.is_super_admin())
    or (select app_private.is_order_window_maker(order_id))
    or supplier_company_id = (select app_private.current_company_id())
    or (
      status in ('ACCEPTED', 'PARTIALLY_ACCEPTED', 'READY_FOR_PICKUP', 'PARTIALLY_PICKED', 'PICKED_UP', 'CLOSED')
      and exists (
        select 1 from public.orders o
         where o.id = supplier_allocations.order_id
           and o.status <> 'DRAFT'
           and o.colour_party_company_id = (select app_private.current_company_id()))
    )
  );

create policy supplier_allocation_rates_select on public.supplier_allocation_rates for select to authenticated
  using (
    (select app_private.is_super_admin())
    or exists (
      select 1 from public.supplier_allocations a
       where a.id = supplier_allocation_rates.allocation_id
         and (a.supplier_company_id = (select app_private.current_company_id())
              or (select app_private.is_order_window_maker(a.order_id))))
  );

create policy allocation_events_select on public.allocation_events for select to authenticated
  using (
    (select app_private.is_super_admin())
    or (select app_private.is_order_window_maker(order_id))
    or exists (
      select 1 from public.supplier_allocations a
       where a.id = allocation_events.allocation_id
         and a.supplier_company_id = (select app_private.current_company_id()))
  );

-- Processing: window maker, colour party, admin.
create policy processing_details_select on public.processing_details for select to authenticated
  using ((select app_private.is_order_principal(order_id)));
create policy order_item_processing_select on public.order_item_processing for select to authenticated
  using ((select app_private.is_order_principal(order_id)));

-- Pickups: window maker, colour party, the source company, admin.
create policy pickup_batches_select on public.pickup_batches for select to authenticated
  using ((select app_private.can_view_pickup(id)));
create policy pickup_batch_items_select on public.pickup_batch_items for select to authenticated
  using ((select app_private.can_view_pickup(pickup_batch_id)));

-- Deliveries: window maker, colour party, admin.
create policy deliveries_select on public.deliveries for select to authenticated
  using ((select app_private.is_order_principal(order_id)));
create policy delivery_items_select on public.delivery_items for select to authenticated
  using (exists (
    select 1 from public.deliveries d
     where d.id = delivery_items.delivery_id
       and (select app_private.is_order_principal(d.order_id))));

create policy material_movements_select on public.material_movements for select to authenticated
  using (
    (select app_private.is_order_principal(order_id))
    or from_company_id = (select app_private.current_company_id())
  );

create policy order_status_history_select on public.order_status_history for select to authenticated
  using ((select app_private.is_order_principal(order_id)));

-- Notifications: each user sees and marks only their own.
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (is_read, read_at) on public.notifications to authenticated;

-- Outbox: internal only (service role / admin).
create policy notification_outbox_admin on public.notification_outbox for select to authenticated
  using ((select app_private.is_super_admin()));

create policy attachments_select on public.attachments for select to authenticated
  using (
    deleted_at is null
    and (select app_private.can_view_attachment(order_id, uploaded_by_company_id, visible_to_suppliers,
                                                allocation_id, pickup_batch_id))
  );

create policy audit_logs_admin on public.audit_logs for select to authenticated
  using ((select app_private.is_super_admin()));

create policy verification_codes_holder on public.verification_codes for select to authenticated
  using (
    holder_company_id = (select app_private.current_company_id())
    or (select app_private.is_super_admin())
  );

-- Default privileges for future tables created by migrations.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
