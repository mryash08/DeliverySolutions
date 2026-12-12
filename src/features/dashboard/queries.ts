import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AllocationStatus, DeliveryStatus, OrderStatus, PickupStatus } from "@/lib/utils/status";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];

/** Order status groups used by dashboards, list views and reports. */
export const ORDER_GROUPS = {
  draft: ["DRAFT"],
  awaitingSuppliers: ["SUBMITTED", "SUPPLIER_REVIEW", "PARTIALLY_ACCEPTED", "REQUIRES_REALLOCATION"],
  pickupPending: ["SUPPLIER_CONFIRMED", "PICKUP_IN_PROGRESS"],
  processing: ["MATERIAL_RECEIVED", "PROCESSING"],
  readyForDelivery: ["PROCESSING_COMPLETED", "READY_FOR_DELIVERY", "DISPATCHED"],
  completed: ["DELIVERED", "COMPLETED"],
  open: [
    "SUBMITTED",
    "SUPPLIER_REVIEW",
    "PARTIALLY_ACCEPTED",
    "REQUIRES_REALLOCATION",
    "SUPPLIER_CONFIRMED",
    "PICKUP_IN_PROGRESS",
    "MATERIAL_RECEIVED",
    "PROCESSING",
    "PROCESSING_COMPLETED",
    "READY_FOR_DELIVERY",
    "DISPATCHED",
    "ON_HOLD",
  ],
} satisfies Record<string, OrderStatus[]>;

/** Counts orders visible to the current user (RLS) for each status group. */
export async function countOrdersByStatus(): Promise<{
  byStatus: Partial<Record<OrderStatus, number>>;
  delayed: number;
  total: number;
}> {
  const supabase = await createClient();
  const [{ data }, delayed] = await Promise.all([
    supabase.from("orders").select("status").limit(20000),
    supabase.from("order_overview").select("id", { count: "exact", head: true }).eq("is_delayed", true),
  ]);
  const byStatus: Partial<Record<OrderStatus, number>> = {};
  for (const row of data ?? []) byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  return { byStatus, delayed: delayed.count ?? 0, total: data?.length ?? 0 };
}

export function sumStatuses(byStatus: Partial<Record<OrderStatus, number>>, statuses: readonly OrderStatus[]) {
  return statuses.reduce((s, st) => s + (byStatus[st] ?? 0), 0);
}

export type AllocationFilters = {
  statuses?: AllocationStatus[];
  q?: string;
  /** Only allocations created within the last N hours. */
  sinceHours?: number;
  supplierId?: string;
  needsReady?: boolean;
  limit?: number;
};

export async function listAllocations(filters: AllocationFilters = {}) {
  const supabase = await createClient();
  let query = supabase.from("allocation_overview").select("*").order("created_at", { ascending: false });
  if (filters.statuses?.length) query = query.in("status", filters.statuses);
  if (filters.sinceHours)
    query = query.gte("created_at", new Date(Date.now() - filters.sinceHours * 3600_000).toISOString());
  if (filters.supplierId) query = query.eq("supplier_company_id", filters.supplierId);
  if (filters.q) {
    const q = filters.q.replace(/[%,()*]/g, " ").trim();
    if (q)
      query = query.or(
        `order_number.ilike.%${q}%,window_maker_name.ilike.%${q}%,section_name.ilike.%${q}%,supplier_name.ilike.%${q}%`,
      );
  }
  const { data, error } = await query.limit(filters.limit ?? 500);
  if (error) console.error("listAllocations", error);
  const rows = data ?? [];
  return filters.needsReady ? rows.filter((r) => r.ready_pieces < r.confirmed_pieces) : rows;
}

export async function countAllocationsByStatus(): Promise<Partial<Record<AllocationStatus, number>>> {
  const supabase = await createClient();
  const { data } = await supabase.from("supplier_allocations").select("status").limit(20000);
  const out: Partial<Record<AllocationStatus, number>> = {};
  for (const r of data ?? []) out[r.status] = (out[r.status] ?? 0) + 1;
  return out;
}

export type PickupListRow = Tables["pickup_batches"]["Row"] & {
  order_number: string | null;
  source_name: string | null;
  colour_party_name: string | null;
  expected: number;
  picked: number;
  received: number;
};

export async function listPickups(
  filters: { statuses?: PickupStatus[]; q?: string; limit?: number } = {},
): Promise<PickupListRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("pickup_batches")
    .select(
      "*, orders(order_number), source:companies!pickup_batches_source_company_id_fkey(name), colour:companies!pickup_batches_colour_party_company_id_fkey(name), pickup_batch_items(expected_pieces, picked_pieces, received_pieces)",
    )
    .order("created_at", { ascending: false });
  if (filters.statuses?.length) query = query.in("status", filters.statuses);
  if (filters.q) {
    const q = filters.q.replace(/[%,()*]/g, " ").trim();
    if (q) query = query.ilike("batch_number", `%${q}%`);
  }
  const { data, error } = await query.limit(filters.limit ?? 300);
  if (error) console.error("listPickups", error);
  return (data ?? []).map((p) => {
    const { orders, source, colour, pickup_batch_items, ...batch } = p;
    return {
      ...batch,
      order_number: orders?.order_number ?? null,
      source_name: source?.name ?? null,
      colour_party_name: colour?.name ?? null,
      expected: pickup_batch_items.reduce((s, i) => s + i.expected_pieces, 0),
      picked: pickup_batch_items.reduce((s, i) => s + (i.picked_pieces ?? 0), 0),
      received: pickup_batch_items.reduce((s, i) => s + (i.received_pieces ?? 0), 0),
    };
  });
}

export type DeliveryListRow = Tables["deliveries"]["Row"] & {
  order_number: string | null;
  window_maker_name: string | null;
  pieces: number;
};

export async function listDeliveries(
  filters: { statuses?: DeliveryStatus[]; limit?: number } = {},
): Promise<DeliveryListRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("deliveries")
    .select(
      "*, orders(order_number), wm:companies!deliveries_window_maker_company_id_fkey(name), delivery_items(pieces)",
    )
    .order("dispatched_at", { ascending: false });
  if (filters.statuses?.length) query = query.in("status", filters.statuses);
  const { data, error } = await query.limit(filters.limit ?? 300);
  if (error) console.error("listDeliveries", error);
  return (data ?? []).map((d) => {
    const { orders, wm, delivery_items, ...delivery } = d;
    return {
      ...delivery,
      order_number: orders?.order_number ?? null,
      window_maker_name: wm?.name ?? null,
      pieces: delivery_items.reduce((s, i) => s + i.pieces, 0),
    };
  });
}
