-- =============================================================================
-- Aluminium Order & Processing Management System
-- Migration 1: enums, core tables, constraints and indexes
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Internal schema for helper functions. It is NOT exposed through the Data API.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.company_type as enum ('WINDOW_MAKER', 'SUPPLIER', 'COLOUR_PARTY');
create type public.company_status as enum ('PENDING', 'ACTIVE', 'SUSPENDED');
create type public.member_role as enum ('OWNER', 'MANAGER', 'STAFF', 'DRIVER');

create type public.order_status as enum (
  'DRAFT', 'SUBMITTED', 'SUPPLIER_REVIEW', 'PARTIALLY_ACCEPTED', 'REQUIRES_REALLOCATION',
  'SUPPLIER_CONFIRMED', 'PICKUP_IN_PROGRESS', 'MATERIAL_RECEIVED', 'PROCESSING',
  'PROCESSING_COMPLETED', 'READY_FOR_DELIVERY', 'DISPATCHED', 'DELIVERED', 'COMPLETED',
  'ON_HOLD', 'CANCELLED'
);

create type public.allocation_status as enum (
  'PENDING', 'ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED', 'READY_FOR_PICKUP',
  'PARTIALLY_PICKED', 'PICKED_UP', 'CLOSED', 'CANCELLED'
);
-- SUPPLIER  = material bought from an aluminium supplier
-- OWN_STOCK = material the window maker already holds in its own workshop
create type public.allocation_source as enum ('SUPPLIER', 'OWN_STOCK');

create type public.pickup_status as enum (
  'PENDING', 'ASSIGNED', 'PICKED_UP', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'
);
create type public.pickup_source_type as enum ('SUPPLIER_WAREHOUSE', 'WINDOW_MAKER_WORKSHOP');

create type public.processing_status as enum (
  'PENDING', 'IN_PROGRESS', 'PARTIALLY_COMPLETED', 'COMPLETED', 'REWORK_REQUIRED'
);
create type public.processing_type as enum ('ANODIZING', 'POWDER_COATING', 'OTHER');

create type public.delivery_status as enum ('DISPATCHED', 'DELIVERED', 'CANCELLED');

create type public.attachment_category as enum (
  'ORDER_BILL', 'SECTION_REFERENCE', 'PICKUP_PHOTO', 'MATERIAL_RECEIVED',
  'PROCESSING_BEFORE', 'PROCESSING_AFTER', 'DELIVERY_PROOF', 'OTHER'
);

create type public.movement_type as enum (
  'PICKED_UP', 'RECEIVED', 'PROCESSING_COMPLETED', 'PROCESSING_REJECTED', 'REWORK',
  'READY_FOR_DELIVERY', 'DISPATCHED', 'DELIVERED'
);

-- -----------------------------------------------------------------------------
-- Shared trigger: updated_at
-- -----------------------------------------------------------------------------
create or replace function app_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Companies, users and membership
-- -----------------------------------------------------------------------------
create table public.companies (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(trim(name)) between 2 and 200),
  company_type     public.company_type not null,
  status           public.company_status not null default 'PENDING',
  contact_person   text,
  phone            text,
  email            text,
  address_line     text,
  city             text,
  state            text,
  pincode          text,
  gst_number       text,
  notes            text,
  status_remarks   text,
  approved_at      timestamptz,
  approved_by      uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index companies_type_status_idx on public.companies (company_type, status);
create index companies_name_idx on public.companies (lower(name));
create trigger companies_touch before update on public.companies
  for each row execute function app_private.touch_updated_at();

create table public.user_profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  full_name       text not null default '',
  email           text,
  phone           text,
  is_super_admin  boolean not null default false,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index user_profiles_email_idx on public.user_profiles (lower(email));
create trigger user_profiles_touch before update on public.user_profiles
  for each row execute function app_private.touch_updated_at();

-- Version 1 rule: a user belongs to at most one company (unique user_id).
create table public.company_members (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null unique references public.user_profiles (id) on delete cascade,
  role        public.member_role not null default 'STAFF',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index company_members_company_idx on public.company_members (company_id);
create trigger company_members_touch before update on public.company_members
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Catalogue: aluminium sections (items), sizes in mm, and allowed combinations
-- -----------------------------------------------------------------------------
create table public.section_master (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(trim(name)) between 1 and 120),
  code         text,
  description  text,
  is_active    boolean not null default true,
  is_demo      boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index section_master_name_uidx on public.section_master (lower(name));
create trigger section_master_touch before update on public.section_master
  for each row execute function app_private.touch_updated_at();

create table public.size_master (
  id          uuid primary key default gen_random_uuid(),
  size_mm     numeric(8, 2) not null check (size_mm > 0),
  label       text,
  is_active   boolean not null default true,
  is_demo     boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (size_mm)
);
create trigger size_master_touch before update on public.size_master
  for each row execute function app_private.touch_updated_at();

create table public.section_size_mapping (
  id          uuid primary key default gen_random_uuid(),
  section_id  uuid not null references public.section_master (id) on delete cascade,
  size_id     uuid not null references public.size_master (id) on delete cascade,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (section_id, size_id)
);
create index section_size_mapping_size_idx on public.section_size_mapping (size_id);
create trigger section_size_mapping_touch before update on public.section_size_mapping
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Orders
-- -----------------------------------------------------------------------------
create sequence public.order_number_seq;
create sequence public.pickup_number_seq;
create sequence public.delivery_number_seq;

create table public.orders (
  id                         uuid primary key default gen_random_uuid(),
  order_number               text not null unique,
  window_maker_company_id    uuid not null references public.companies (id),
  colour_party_company_id    uuid references public.companies (id),
  status                     public.order_status not null default 'DRAFT',
  customer_name              text,
  reference                  text,
  delivery_address           text,
  required_by_date           date,
  requested_processing_type  public.processing_type,
  requested_colour           text,
  notes                      text,
  submitted_at               timestamptz,
  completed_at               timestamptz,
  cancelled_at               timestamptz,
  status_changed_at          timestamptz not null default now(),
  idempotency_key            text,
  created_by                 uuid references public.user_profiles (id),
  updated_by                 uuid references public.user_profiles (id),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index orders_window_maker_idx on public.orders (window_maker_company_id, status);
create index orders_colour_party_idx on public.orders (colour_party_company_id, status);
create index orders_status_idx on public.orders (status);
create index orders_created_at_idx on public.orders (created_at desc);
create unique index orders_idempotency_uidx on public.orders (created_by, idempotency_key)
  where idempotency_key is not null;
create trigger orders_touch before update on public.orders
  for each row execute function app_private.touch_updated_at();

-- One bill line per record. Same item + size with a different length = a separate row.
create table public.order_items (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders (id) on delete cascade,
  line_no               integer not null check (line_no > 0),
  section_id            uuid not null references public.section_master (id),
  size_id               uuid not null references public.size_master (id),
  length_feet           numeric(8, 2) not null check (length_feet > 0 and length_feet <= 100),
  pieces                integer not null check (pieces > 0 and pieces <= 100000),
  unit                  text not null default 'NUG',
  -- Quantity the window maker has formally written off (never to be sourced).
  short_closed_pieces   integer not null default 0 check (short_closed_pieces >= 0),
  remarks               text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint order_items_short_close_chk check (short_closed_pieces <= pieces),
  unique (order_id, line_no)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_section_idx on public.order_items (section_id);
create trigger order_items_touch before update on public.order_items
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Supplier allocation
-- -----------------------------------------------------------------------------
create table public.supplier_allocations (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null references public.orders (id) on delete cascade,
  order_item_id           uuid not null references public.order_items (id) on delete cascade,
  supplier_company_id     uuid not null references public.companies (id),
  source                  public.allocation_source not null default 'SUPPLIER',
  allocated_pieces        integer not null check (allocated_pieces > 0),
  confirmed_pieces        integer not null default 0 check (confirmed_pieces >= 0),
  ready_pieces            integer not null default 0 check (ready_pieces >= 0),
  status                  public.allocation_status not null default 'PENDING',
  remarks                 text,
  supplier_remarks        text,
  previous_allocation_id  uuid references public.supplier_allocations (id),
  responded_at            timestamptz,
  responded_by            uuid references public.user_profiles (id),
  ready_at                timestamptz,
  created_by              uuid references public.user_profiles (id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint supplier_allocations_confirmed_chk check (confirmed_pieces <= allocated_pieces),
  constraint supplier_allocations_ready_chk check (ready_pieces <= confirmed_pieces)
);
create index supplier_allocations_item_idx on public.supplier_allocations (order_item_id);
create index supplier_allocations_order_idx on public.supplier_allocations (order_id);
create index supplier_allocations_supplier_idx on public.supplier_allocations (supplier_company_id, status);
create trigger supplier_allocations_touch before update on public.supplier_allocations
  for each row execute function app_private.touch_updated_at();

-- Optional, private material rates entered by the supplier (future billing module).
create table public.supplier_allocation_rates (
  allocation_id  uuid primary key references public.supplier_allocations (id) on delete cascade,
  rate           numeric(12, 2) check (rate is null or rate >= 0),
  rate_unit      text check (rate_unit in ('PER_KG', 'PER_FOOT', 'PER_PIECE')),
  currency       text not null default 'INR',
  notes          text,
  updated_by     uuid references public.user_profiles (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger supplier_allocation_rates_touch before update on public.supplier_allocation_rates
  for each row execute function app_private.touch_updated_at();

-- Complete allocation history (creation, responses, readiness, cancellation, reallocation).
create table public.allocation_events (
  id             uuid primary key default gen_random_uuid(),
  allocation_id  uuid not null references public.supplier_allocations (id) on delete cascade,
  order_id       uuid not null references public.orders (id) on delete cascade,
  event          text not null,
  from_status    public.allocation_status,
  to_status      public.allocation_status,
  pieces         integer,
  remarks        text,
  actor_id       uuid references public.user_profiles (id),
  actor_name          text,
  actor_company_name  text,
  created_at     timestamptz not null default now()
);
create index allocation_events_allocation_idx on public.allocation_events (allocation_id, created_at);
create index allocation_events_order_idx on public.allocation_events (order_id);

-- -----------------------------------------------------------------------------
-- Processing (one colour party per order)
-- -----------------------------------------------------------------------------
create table public.processing_details (
  id                       uuid primary key default gen_random_uuid(),
  order_id                 uuid not null unique references public.orders (id) on delete cascade,
  colour_party_company_id  uuid not null references public.companies (id),
  processing_type          public.processing_type,
  colour_name              text,
  colour_code              text,
  details                  text,
  status                   public.processing_status not null default 'PENDING',
  started_at               timestamptz,
  started_by               uuid references public.user_profiles (id),
  completed_at             timestamptz,
  remarks                  text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index processing_details_colour_party_idx on public.processing_details (colour_party_company_id, status);
create trigger processing_details_touch before update on public.processing_details
  for each row execute function app_private.touch_updated_at();

-- Per bill line quantity tracking at the colour party.
create table public.order_item_processing (
  id                    uuid primary key default gen_random_uuid(),
  order_item_id         uuid not null unique references public.order_items (id) on delete cascade,
  order_id              uuid not null references public.orders (id) on delete cascade,
  processing_detail_id  uuid not null references public.processing_details (id) on delete cascade,
  received_pieces       integer not null default 0 check (received_pieces >= 0),
  completed_pieces      integer not null default 0 check (completed_pieces >= 0),
  rejected_pieces       integer not null default 0 check (rejected_pieces >= 0),
  ready_pieces          integer not null default 0 check (ready_pieces >= 0),
  dispatched_pieces     integer not null default 0 check (dispatched_pieces >= 0),
  delivered_pieces      integer not null default 0 check (delivered_pieces >= 0),
  status                public.processing_status not null default 'PENDING',
  remarks               text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint oip_processed_chk check (completed_pieces + rejected_pieces <= received_pieces),
  constraint oip_ready_chk check (ready_pieces <= completed_pieces),
  constraint oip_dispatched_chk check (dispatched_pieces <= ready_pieces),
  constraint oip_delivered_chk check (delivered_pieces <= dispatched_pieces)
);
create index order_item_processing_order_idx on public.order_item_processing (order_id);
create trigger order_item_processing_touch before update on public.order_item_processing
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Pickups
-- -----------------------------------------------------------------------------
create table public.pickup_batches (
  id                       uuid primary key default gen_random_uuid(),
  batch_number             text not null unique,
  order_id                 uuid not null references public.orders (id) on delete cascade,
  colour_party_company_id  uuid not null references public.companies (id),
  source_type              public.pickup_source_type not null,
  source_company_id        uuid not null references public.companies (id),
  pickup_address           text,
  assigned_person_name     text,
  assigned_person_phone    text,
  vehicle_number           text,
  scheduled_at             timestamptz,
  status                   public.pickup_status not null default 'PENDING',
  otp_required             boolean not null default true,
  picked_up_at             timestamptz,
  picked_confirmed_by      uuid references public.user_profiles (id),
  received_at              timestamptz,
  received_by              uuid references public.user_profiles (id),
  remarks                  text,
  cancel_reason            text,
  idempotency_key          text,
  created_by               uuid references public.user_profiles (id),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index pickup_batches_order_idx on public.pickup_batches (order_id);
create index pickup_batches_colour_party_idx on public.pickup_batches (colour_party_company_id, status);
create index pickup_batches_source_idx on public.pickup_batches (source_company_id, status);
create unique index pickup_batches_idempotency_uidx on public.pickup_batches (created_by, idempotency_key)
  where idempotency_key is not null;
create trigger pickup_batches_touch before update on public.pickup_batches
  for each row execute function app_private.touch_updated_at();

-- Material owner is stored separately from the pickup source.
create table public.pickup_batch_items (
  id                         uuid primary key default gen_random_uuid(),
  pickup_batch_id            uuid not null references public.pickup_batches (id) on delete cascade,
  order_item_id              uuid not null references public.order_items (id) on delete cascade,
  allocation_id              uuid not null references public.supplier_allocations (id),
  material_owner_company_id  uuid not null references public.companies (id),
  expected_pieces            integer not null check (expected_pieces > 0),
  picked_pieces              integer check (picked_pieces >= 0),
  received_pieces            integer check (received_pieces >= 0),
  remarks                    text,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint pbi_picked_chk check (picked_pieces is null or picked_pieces <= expected_pieces),
  constraint pbi_received_chk check (
    received_pieces is null or (picked_pieces is not null and received_pieces <= picked_pieces)
  ),
  unique (pickup_batch_id, allocation_id)
);
create index pickup_batch_items_batch_idx on public.pickup_batch_items (pickup_batch_id);
create index pickup_batch_items_allocation_idx on public.pickup_batch_items (allocation_id);
create index pickup_batch_items_item_idx on public.pickup_batch_items (order_item_id);
create trigger pickup_batch_items_touch before update on public.pickup_batch_items
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Dispatch / delivery back to the window maker
-- -----------------------------------------------------------------------------
create table public.deliveries (
  id                       uuid primary key default gen_random_uuid(),
  delivery_number          text not null unique,
  order_id                 uuid not null references public.orders (id) on delete cascade,
  colour_party_company_id  uuid not null references public.companies (id),
  window_maker_company_id  uuid not null references public.companies (id),
  status                   public.delivery_status not null default 'DISPATCHED',
  delivery_address         text,
  vehicle_number           text,
  driver_name              text,
  driver_phone             text,
  otp_required             boolean not null default true,
  dispatched_at            timestamptz not null default now(),
  dispatched_by            uuid references public.user_profiles (id),
  delivered_at             timestamptz,
  delivered_confirmed_by   uuid references public.user_profiles (id),
  receiver_name            text,
  remarks                  text,
  idempotency_key          text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index deliveries_order_idx on public.deliveries (order_id);
create index deliveries_colour_party_idx on public.deliveries (colour_party_company_id, status);
create unique index deliveries_idempotency_uidx on public.deliveries (dispatched_by, idempotency_key)
  where idempotency_key is not null;
create trigger deliveries_touch before update on public.deliveries
  for each row execute function app_private.touch_updated_at();

create table public.delivery_items (
  id             uuid primary key default gen_random_uuid(),
  delivery_id    uuid not null references public.deliveries (id) on delete cascade,
  order_item_id  uuid not null references public.order_items (id) on delete cascade,
  pieces         integer not null check (pieces > 0),
  created_at     timestamptz not null default now(),
  unique (delivery_id, order_item_id)
);
create index delivery_items_delivery_idx on public.delivery_items (delivery_id);

-- -----------------------------------------------------------------------------
-- Material movement ledger (quantity reconciliation)
-- -----------------------------------------------------------------------------
create table public.material_movements (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  order_item_id    uuid references public.order_items (id) on delete cascade,
  allocation_id    uuid references public.supplier_allocations (id) on delete set null,
  pickup_batch_id  uuid references public.pickup_batches (id) on delete set null,
  delivery_id      uuid references public.deliveries (id) on delete set null,
  movement_type    public.movement_type not null,
  pieces           integer not null,
  from_company_id  uuid references public.companies (id),
  to_company_id    uuid references public.companies (id),
  remarks          text,
  created_by       uuid references public.user_profiles (id),
  created_at       timestamptz not null default now()
);
create index material_movements_order_idx on public.material_movements (order_id, created_at);
create index material_movements_allocation_idx on public.material_movements (allocation_id);

-- -----------------------------------------------------------------------------
-- Status history, notifications, attachments, audit logs, verification codes
-- -----------------------------------------------------------------------------
create table public.order_status_history (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  from_status   public.order_status,
  to_status     public.order_status not null,
  is_automatic  boolean not null default false,
  remarks       text,
  changed_by    uuid references public.user_profiles (id),
  actor_name          text,
  actor_company_name  text,
  created_at    timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.user_profiles (id) on delete cascade,
  company_id  uuid references public.companies (id) on delete cascade,
  order_id    uuid references public.orders (id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  metadata    jsonb not null default '{}'::jsonb,
  is_read     boolean not null default false,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- Outbound channel queue (WhatsApp / SMS / email) for a future integration.
create table public.notification_outbox (
  id               uuid primary key default gen_random_uuid(),
  notification_id  uuid not null references public.notifications (id) on delete cascade,
  channel          text not null check (channel in ('WHATSAPP', 'SMS', 'EMAIL')),
  recipient        text,
  status           text not null default 'PENDING' check (status in ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  attempts         integer not null default 0,
  last_error       text,
  sent_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index notification_outbox_status_idx on public.notification_outbox (status, created_at);

create table public.attachments (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null references public.orders (id) on delete cascade,
  order_item_id           uuid references public.order_items (id) on delete set null,
  allocation_id           uuid references public.supplier_allocations (id) on delete set null,
  pickup_batch_id         uuid references public.pickup_batches (id) on delete set null,
  processing_detail_id    uuid references public.processing_details (id) on delete set null,
  delivery_id             uuid references public.deliveries (id) on delete set null,
  category                public.attachment_category not null default 'OTHER',
  storage_bucket          text not null default 'order-files',
  storage_path            text not null unique,
  file_name               text not null,
  mime_type               text not null,
  size_bytes              bigint not null check (size_bytes > 0),
  description             text,
  visible_to_suppliers    boolean not null default false,
  uploaded_by             uuid references public.user_profiles (id),
  uploaded_by_company_id  uuid references public.companies (id),
  deleted_at              timestamptz,
  created_at              timestamptz not null default now()
);
create index attachments_order_idx on public.attachments (order_id) where deleted_at is null;
create index attachments_pickup_idx on public.attachments (pickup_batch_id) where pickup_batch_id is not null;

create table public.audit_logs (
  id                uuid primary key default gen_random_uuid(),
  actor_id          uuid references public.user_profiles (id) on delete set null,
  actor_company_id  uuid references public.companies (id) on delete set null,
  action            text not null,
  entity_type       text not null,
  entity_id         uuid,
  order_id          uuid references public.orders (id) on delete set null,
  details           jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_order_idx on public.audit_logs (order_id);

-- One-time codes for pickup handover and delivery confirmation. Only the
-- holder company (the party handing material over / receiving it) can read it.
create table public.verification_codes (
  id                 uuid primary key default gen_random_uuid(),
  purpose            text not null check (purpose in ('PICKUP', 'DELIVERY')),
  entity_id          uuid not null,
  order_id           uuid not null references public.orders (id) on delete cascade,
  holder_company_id  uuid not null references public.companies (id),
  code               text not null,
  attempts           integer not null default 0,
  max_attempts       integer not null default 5,
  verified_at        timestamptz,
  expires_at         timestamptz not null default now() + interval '7 days',
  created_at         timestamptz not null default now(),
  unique (purpose, entity_id)
);
create index verification_codes_holder_idx on public.verification_codes (holder_company_id);
