import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CsvColumn } from "@/lib/utils/csv";
import { formatDate } from "@/lib/utils/format";
import { ORDER_STATUS } from "@/lib/utils/status";

export type ReportKey = "pending-pickup" | "pending-processing" | "delayed" | "completed" | "reconciliation";
type Cell = string | number | boolean | null | undefined;
export type ReportColumn = CsvColumn<Record<string, Cell>> & { numeric?: boolean };
export type ReportResult = { rows: Record<string, Cell>[]; columns: ReportColumn[] };
export type ReportDef = { key: ReportKey; title: string; description: string; load: () => Promise<ReportResult> };

const col = (header: string, key: string, numeric = false): ReportColumn => ({ header, value: (r) => r[key], numeric });

/** Order numbers and parties for a set of order ids (RLS applies). */
async function orderInfo(ids: string[]) {
  if (!ids.length)
    return new Map<
      string,
      {
        order_number: string;
        window_maker_name: string | null;
        colour_party_name: string | null;
        status: string;
        required_by_date: string | null;
      }
    >();
  const supabase = await createClient();
  const { data } = await supabase
    .from("order_overview")
    .select("id, order_number, window_maker_name, colour_party_name, status, required_by_date")
    .in("id", ids);
  return new Map((data ?? []).map((o) => [o.id, o]));
}

export const REPORTS: ReportDef[] = [
  {
    key: "pending-pickup",
    title: "Pending pickup",
    description: "Supplier-confirmed quantities not yet picked up, per allocation.",
    async load() {
      const supabase = await createClient();
      const { data } = await supabase
        .from("allocation_overview")
        .select("*")
        .in("status", ["ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED"])
        .not("order_status", "in", "(CANCELLED,ON_HOLD)")
        .order("created_at")
        .limit(5000);
      const rows = (data ?? [])
        .map((a) => ({
          order: a.order_number,
          window_maker: a.window_maker_name,
          supplier: a.source === "OWN_STOCK" ? "Own stock" : a.supplier_name,
          line: a.line_no,
          item: a.section_name,
          size_mm: a.size_mm,
          length_ft: a.length_feet,
          confirmed: a.confirmed_pieces,
          ready: a.ready_pieces,
          scheduled: a.scheduled_pieces ?? 0,
          picked: a.picked_pieces ?? 0,
          pending: a.confirmed_pieces - (a.picked_pieces ?? 0),
          required_by: a.required_by_date ? formatDate(a.required_by_date) : "",
        }))
        .filter((r) => r.pending > 0);
      return {
        rows,
        columns: [
          col("Order", "order"),
          col("Window maker", "window_maker"),
          col("Supplier", "supplier"),
          col("Line", "line", true),
          col("Item", "item"),
          col("Size (mm)", "size_mm", true),
          col("Length (ft)", "length_ft", true),
          col("Confirmed", "confirmed", true),
          col("Ready", "ready", true),
          col("Scheduled", "scheduled", true),
          col("Picked", "picked", true),
          col("Pending pickup", "pending", true),
          col("Required by", "required_by"),
        ],
      };
    },
  },
  {
    key: "pending-processing",
    title: "Pending processing",
    description: "Pieces received by the colour party but not yet processed, per line.",
    async load() {
      const supabase = await createClient();
      const { data } = await supabase.from("order_item_progress").select("*").gt("received_pieces", 0).limit(10000);
      const lines = (data ?? []).filter(
        (l) => (l.received_pieces ?? 0) - (l.completed_pieces ?? 0) - (l.rejected_pieces ?? 0) > 0,
      );
      const info = await orderInfo([...new Set(lines.map((l) => l.order_id))]);
      const rows = lines
        .filter((l) => info.has(l.order_id) && !["CANCELLED"].includes(info.get(l.order_id)!.status))
        .map((l) => {
          const o = info.get(l.order_id)!;
          return {
            order: o.order_number,
            window_maker: o.window_maker_name,
            colour_party: o.colour_party_name,
            line: l.line_no,
            item: l.section_name,
            size_mm: l.size_mm,
            length_ft: l.length_feet,
            received: l.received_pieces ?? 0,
            completed: l.completed_pieces ?? 0,
            damaged: l.rejected_pieces ?? 0,
            pending: (l.received_pieces ?? 0) - (l.completed_pieces ?? 0) - (l.rejected_pieces ?? 0),
            required_by: o.required_by_date ? formatDate(o.required_by_date) : "",
          };
        });
      return {
        rows,
        columns: [
          col("Order", "order"),
          col("Window maker", "window_maker"),
          col("Colour party", "colour_party"),
          col("Line", "line", true),
          col("Item", "item"),
          col("Size (mm)", "size_mm", true),
          col("Length (ft)", "length_ft", true),
          col("Received", "received", true),
          col("Completed", "completed", true),
          col("Damaged", "damaged", true),
          col("Pending", "pending", true),
          col("Required by", "required_by"),
        ],
      };
    },
  },
  {
    key: "delayed",
    title: "Delayed orders",
    description: "Open orders past their required-by date.",
    async load() {
      const supabase = await createClient();
      const { data } = await supabase
        .from("order_overview")
        .select("*")
        .eq("is_delayed", true)
        .order("required_by_date")
        .limit(5000);
      const today = Date.now();
      const rows = (data ?? []).map((o) => ({
        order: o.order_number,
        window_maker: o.window_maker_name,
        colour_party: o.colour_party_name,
        status: ORDER_STATUS[o.status].label,
        required_by: o.required_by_date ? formatDate(o.required_by_date) : "",
        days_late: o.required_by_date
          ? Math.max(0, Math.floor((today - new Date(o.required_by_date).getTime()) / 86400000))
          : "",
        pieces: o.effective_pieces ?? 0,
        delivered: o.delivered_pieces ?? 0,
      }));
      return {
        rows,
        columns: [
          col("Order", "order"),
          col("Window maker", "window_maker"),
          col("Colour party", "colour_party"),
          col("Status", "status"),
          col("Required by", "required_by"),
          col("Days late", "days_late", true),
          col("Pieces", "pieces", true),
          col("Delivered", "delivered", true),
        ],
      };
    },
  },
  {
    key: "completed",
    title: "Completed orders",
    description: "Delivered and completed orders with final quantities.",
    async load() {
      const supabase = await createClient();
      const { data } = await supabase
        .from("order_overview")
        .select("*")
        .in("status", ["DELIVERED", "COMPLETED"])
        .order("status_changed_at", { ascending: false })
        .limit(5000);
      const rows = (data ?? []).map((o) => ({
        order: o.order_number,
        window_maker: o.window_maker_name,
        colour_party: o.colour_party_name,
        status: ORDER_STATUS[o.status].label,
        submitted: o.submitted_at ? formatDate(o.submitted_at) : "",
        completed: o.completed_at ? formatDate(o.completed_at) : formatDate(o.status_changed_at),
        lines: o.line_count ?? 0,
        pieces: o.effective_pieces ?? 0,
        running_ft: o.total_running_feet ?? 0,
        delivered: o.delivered_pieces ?? 0,
        damaged: o.rejected_pieces ?? 0,
      }));
      return {
        rows,
        columns: [
          col("Order", "order"),
          col("Window maker", "window_maker"),
          col("Colour party", "colour_party"),
          col("Status", "status"),
          col("Submitted", "submitted"),
          col("Completed", "completed"),
          col("Lines", "lines", true),
          col("Pieces", "pieces", true),
          col("Running ft", "running_ft", true),
          col("Delivered", "delivered", true),
          col("Damaged", "damaged", true),
        ],
      };
    },
  },
  {
    key: "reconciliation",
    title: "Quantity reconciliation",
    description:
      "Per line: ordered vs accepted, picked, received, processed, damaged and delivered. Differences highlight transit loss and open balances.",
    async load() {
      const supabase = await createClient();
      const { data } = await supabase.from("order_item_progress").select("*").limit(10000);
      const info = await orderInfo([...new Set((data ?? []).map((l) => l.order_id))]);
      const rows = (data ?? [])
        .filter((l) => info.has(l.order_id) && info.get(l.order_id)!.status !== "DRAFT")
        .sort((a, b) =>
          (info.get(a.order_id)!.order_number + a.line_no).localeCompare(
            info.get(b.order_id)!.order_number + b.line_no,
          ),
        )
        .map((l) => {
          const o = info.get(l.order_id)!;
          const picked = l.picked_pieces ?? 0;
          const received = l.received_pieces ?? 0;
          const completed = l.completed_pieces ?? 0;
          const rejected = l.rejected_pieces ?? 0;
          const delivered = l.delivered_pieces ?? 0;
          return {
            order: o.order_number,
            status: ORDER_STATUS[o.status as keyof typeof ORDER_STATUS]?.label ?? o.status,
            line: l.line_no,
            item: l.section_name,
            size_mm: l.size_mm,
            length_ft: l.length_feet,
            ordered: l.pieces,
            short_closed: l.short_closed_pieces,
            accepted: l.accepted_pieces ?? 0,
            picked,
            received,
            transit_diff: picked - received,
            completed,
            damaged: rejected,
            in_process: received - completed - rejected,
            delivered,
            balance: (l.effective_pieces ?? 0) - delivered,
          };
        });
      return {
        rows,
        columns: [
          col("Order", "order"),
          col("Order status", "status"),
          col("Line", "line", true),
          col("Item", "item"),
          col("Size (mm)", "size_mm", true),
          col("Length (ft)", "length_ft", true),
          col("Ordered", "ordered", true),
          col("Short closed", "short_closed", true),
          col("Accepted", "accepted", true),
          col("Picked", "picked", true),
          col("Received", "received", true),
          col("Picked − received", "transit_diff", true),
          col("Processed", "completed", true),
          col("Damaged", "damaged", true),
          col("At colour unit", "in_process", true),
          col("Delivered", "delivered", true),
          col("Balance to deliver", "balance", true),
        ],
      };
    },
  },
];

export function getReport(key: string | undefined): ReportDef | undefined {
  return REPORTS.find((r) => r.key === key);
}
