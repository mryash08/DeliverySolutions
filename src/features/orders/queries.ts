import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/lib/utils/status";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
type Views = Database["public"]["Views"];
export type OrderOverview = Views["order_overview"]["Row"];
export type OrderItemProgress = Views["order_item_progress"]["Row"];
export type AllocationOverview = Views["allocation_overview"]["Row"];
export type CompanyType = Database["public"]["Enums"]["company_type"];

export type CatalogueSection = { id: string; name: string; code: string | null; is_demo: boolean; sizeIds: string[] };
export type CatalogueSize = { id: string; size_mm: number; label: string | null; is_demo: boolean };
export type CompanyOption = { id: string; name: string; city: string | null; address: string | null };

/** Active catalogue with the allowed item → size mapping. */
export async function getCatalogue(): Promise<{ sections: CatalogueSection[]; sizes: CatalogueSize[] }> {
  const supabase = await createClient();
  const [sections, sizes, mapping] = await Promise.all([
    supabase
      .from("section_master")
      .select("id, name, code, is_demo")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("size_master")
      .select("id, size_mm, label, is_demo")
      .eq("is_active", true)
      .order("sort_order")
      .order("size_mm"),
    supabase.from("section_size_mapping").select("section_id, size_id").eq("is_active", true),
  ]);
  const activeSizes = new Set((sizes.data ?? []).map((z) => z.id));
  const bySection = new Map<string, string[]>();
  for (const m of mapping.data ?? []) {
    if (!activeSizes.has(m.size_id)) continue;
    bySection.set(m.section_id, [...(bySection.get(m.section_id) ?? []), m.size_id]);
  }
  return {
    sections: (sections.data ?? []).map((s) => ({ ...s, sizeIds: bySection.get(s.id) ?? [] })),
    sizes: (sizes.data ?? []).map((z) => ({ ...z, size_mm: Number(z.size_mm) })),
  };
}

/** Active companies of a type (business directory). */
export async function getCompanies(type: CompanyType): Promise<CompanyOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("companies")
    .select("id, name, city, address_line")
    .eq("company_type", type)
    .eq("status", "ACTIVE")
    .order("name");
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, city: c.city, address: c.address_line }));
}

export type OrderFilters = {
  q?: string;
  status?: OrderStatus | "";
  statuses?: OrderStatus[];
  from?: string;
  to?: string;
  supplierId?: string;
  colourPartyId?: string;
  windowMakerId?: string;
  sectionId?: string;
  delayed?: boolean;
  excludeDraft?: boolean;
  limit?: number;
};

/** Lists orders visible to the current user (RLS) with search and filters. */
export async function listOrders(filters: OrderFilters = {}): Promise<OrderOverview[]> {
  const supabase = await createClient();
  let query = supabase.from("order_overview").select("*").order("created_at", { ascending: false });

  if (filters.q) {
    const q = filters.q.replace(/[%,()*]/g, " ").trim();
    if (q) {
      query = query.or(
        `order_number.ilike.%${q}%,customer_name.ilike.%${q}%,reference.ilike.%${q}%,window_maker_name.ilike.%${q}%,colour_party_name.ilike.%${q}%`,
      );
    }
  }
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.statuses?.length) query = query.in("status", filters.statuses);
  if (filters.excludeDraft) query = query.neq("status", "DRAFT");
  if (filters.from) query = query.gte("created_at", `${filters.from}T00:00:00`);
  if (filters.to) query = query.lte("created_at", `${filters.to}T23:59:59.999`);
  if (filters.colourPartyId) query = query.eq("colour_party_company_id", filters.colourPartyId);
  if (filters.windowMakerId) query = query.eq("window_maker_company_id", filters.windowMakerId);
  if (filters.delayed) query = query.eq("is_delayed", true);

  if (filters.supplierId) {
    const { data } = await supabase
      .from("supplier_allocations")
      .select("order_id")
      .eq("supplier_company_id", filters.supplierId)
      .limit(5000);
    const ids = [...new Set((data ?? []).map((r) => r.order_id))];
    if (!ids.length) return [];
    query = query.in("id", ids);
  }
  if (filters.sectionId) {
    const { data } = await supabase
      .from("order_items")
      .select("order_id")
      .eq("section_id", filters.sectionId)
      .limit(5000);
    const ids = [...new Set((data ?? []).map((r) => r.order_id))];
    if (!ids.length) return [];
    query = query.in("id", ids);
  }

  const { data, error } = await query.limit(filters.limit ?? 300);
  if (error) {
    console.error("listOrders", error);
    return [];
  }
  return data ?? [];
}

export type PickupWithItems = Tables["pickup_batches"]["Row"] & {
  source_company_name: string | null;
  items: (Tables["pickup_batch_items"]["Row"] & {
    line_no: number | null;
    section_name: string | null;
    size_mm: number | null;
    length_feet: number | null;
    supplier_name: string | null;
    owner_name: string | null;
  })[];
  otp: string | null;
};

export type DeliveryWithItems = Tables["deliveries"]["Row"] & {
  items: (Tables["delivery_items"]["Row"] & { line_no: number | null; section_name: string | null })[];
  otp: string | null;
};

export type AttachmentRow = Tables["attachments"]["Row"];
export type StatusHistoryRow = Tables["order_status_history"]["Row"];
export type AllocationEventRow = Tables["allocation_events"]["Row"];
export type ProcessingDetail = Tables["processing_details"]["Row"];
export type ItemProcessing = Tables["order_item_processing"]["Row"];
export type MovementRow = Tables["material_movements"]["Row"];
export type OrderRow = Tables["orders"]["Row"];

export type OrderDetail = {
  order: OrderRow;
  overview: OrderOverview | null;
  items: OrderItemProgress[];
  allocations: AllocationOverview[];
  rates: Record<string, { rate: number | null; rate_unit: string | null; notes: string | null }>;
  allocationEvents: AllocationEventRow[];
  pickups: PickupWithItems[];
  processing: ProcessingDetail | null;
  itemProcessing: ItemProcessing[];
  deliveries: DeliveryWithItems[];
  attachments: AttachmentRow[];
  history: StatusHistoryRow[];
  movements: MovementRow[];
  companies: Record<string, string>;
};

/** Everything needed to render an order for the current user. RLS trims what each party can see. */
export const getOrderDetail = cache(async (orderId: string): Promise<OrderDetail | null> => {
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order) return null;

  const [
    overview,
    items,
    allocations,
    events,
    pickups,
    processing,
    itemProcessing,
    deliveries,
    attachments,
    history,
    movements,
    codes,
  ] = await Promise.all([
    supabase.from("order_overview").select("*").eq("id", orderId).maybeSingle(),
    supabase.from("order_item_progress").select("*").eq("order_id", orderId).order("line_no"),
    supabase.from("allocation_overview").select("*").eq("order_id", orderId).order("line_no").order("created_at"),
    supabase.from("allocation_events").select("*").eq("order_id", orderId).order("created_at"),
    supabase
      .from("pickup_batches")
      .select("*, source:companies!pickup_batches_source_company_id_fkey(name), pickup_batch_items(*)")
      .eq("order_id", orderId)
      .order("created_at"),
    supabase.from("processing_details").select("*").eq("order_id", orderId).maybeSingle(),
    supabase.from("order_item_processing").select("*").eq("order_id", orderId),
    supabase.from("deliveries").select("*, delivery_items(*)").eq("order_id", orderId).order("created_at"),
    supabase
      .from("attachments")
      .select("*")
      .eq("order_id", orderId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("order_status_history").select("*").eq("order_id", orderId).order("created_at"),
    supabase.from("material_movements").select("*").eq("order_id", orderId).order("created_at"),
    supabase
      .from("verification_codes")
      .select("purpose, entity_id, code, attempts, max_attempts, verified_at")
      .eq("order_id", orderId),
  ]);

  const allocationRows = allocations.data ?? [];
  const allocationIds = allocationRows.map((a) => a.id).filter((id): id is string => Boolean(id));
  const { data: rateRows } = allocationIds.length
    ? await supabase
        .from("supplier_allocation_rates")
        .select("allocation_id, rate, rate_unit, notes")
        .in("allocation_id", allocationIds)
    : { data: [] };

  const itemRows = items.data ?? [];
  const itemById = new Map(itemRows.map((i) => [i.order_item_id, i]));
  const allocationById = new Map(allocationRows.map((a) => [a.id, a]));
  const codeByEntity = new Map((codes.data ?? []).map((c) => [c.entity_id, c]));

  // Company names referenced on this order (directory of active companies + own).
  const companyIds = new Set<string>();
  [order.window_maker_company_id, order.colour_party_company_id].forEach((id) => id && companyIds.add(id));
  allocationRows.forEach((a) => a.supplier_company_id && companyIds.add(a.supplier_company_id));
  (pickups.data ?? []).forEach((p) => {
    companyIds.add(p.source_company_id);
    p.pickup_batch_items.forEach((i) => companyIds.add(i.material_owner_company_id));
  });
  const { data: companyRows } = companyIds.size
    ? await supabase
        .from("companies")
        .select("id, name")
        .in("id", [...companyIds])
    : { data: [] };
  const companies = Object.fromEntries((companyRows ?? []).map((c) => [c.id, c.name]));

  return {
    order,
    overview: overview.data,
    items: itemRows,
    allocations: allocationRows,
    rates: Object.fromEntries(
      (rateRows ?? []).map((r) => [r.allocation_id, { rate: r.rate, rate_unit: r.rate_unit, notes: r.notes }]),
    ),
    allocationEvents: events.data ?? [],
    pickups: (pickups.data ?? []).map((p) => {
      const { pickup_batch_items, source, ...batch } = p;
      const code = codeByEntity.get(p.id);
      return {
        ...batch,
        source_company_name: source?.name ?? companies[p.source_company_id] ?? null,
        otp: code && !code.verified_at ? code.code : null,
        items: pickup_batch_items.map((i) => {
          const line = itemById.get(i.order_item_id);
          const alloc = allocationById.get(i.allocation_id);
          return {
            ...i,
            line_no: line?.line_no ?? null,
            section_name: line?.section_name ?? null,
            size_mm: line?.size_mm ?? null,
            length_feet: line?.length_feet ?? null,
            supplier_name: alloc?.supplier_name ?? null,
            owner_name: companies[i.material_owner_company_id] ?? null,
          };
        }),
      };
    }),
    processing: processing.data,
    itemProcessing: itemProcessing.data ?? [],
    deliveries: (deliveries.data ?? []).map((d) => {
      const { delivery_items, ...delivery } = d;
      const code = codeByEntity.get(d.id);
      return {
        ...delivery,
        otp: code && !code.verified_at ? code.code : null,
        items: delivery_items.map((i) => ({
          ...i,
          line_no: itemById.get(i.order_item_id)?.line_no ?? null,
          section_name: itemById.get(i.order_item_id)?.section_name ?? null,
        })),
      };
    }),
    attachments: attachments.data ?? [],
    history: history.data ?? [],
    movements: movements.data ?? [],
    companies,
  };
});
