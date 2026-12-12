import { ArrowRight, Boxes, History, Users } from "lucide-react";
import type {
  AllocationEventRow,
  AllocationOverview,
  MovementRow,
  OrderItemProgress,
  StatusHistoryRow,
} from "@/features/orders/queries";
import { OrderStatusBadge, AllocationStatusBadge } from "@/components/shared/status-badges";
import { formatDateTime, formatNumber } from "@/lib/utils/format";

const MOVEMENT_LABEL: Record<MovementRow["movement_type"], string> = {
  PICKED_UP: "Picked up",
  RECEIVED: "Received at colour unit",
  PROCESSING_COMPLETED: "Processing completed",
  PROCESSING_REJECTED: "Damaged / rejected",
  REWORK: "Sent for rework",
  READY_FOR_DELIVERY: "Ready for delivery",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
};

type Entry =
  | { kind: "status"; at: string; row: StatusHistoryRow }
  | { kind: "allocation"; at: string; row: AllocationEventRow }
  | { kind: "movement"; at: string; row: MovementRow };

/** Combined audit trail: status changes, allocation events and material movements (newest first). */
export function HistoryFeed({
  history,
  allocationEvents,
  movements,
  items,
  allocations = [],
  companies,
}: {
  history: StatusHistoryRow[];
  allocationEvents: AllocationEventRow[];
  movements: MovementRow[];
  items: OrderItemProgress[];
  allocations?: AllocationOverview[];
  companies: Record<string, string>;
}) {
  const lineNo = new Map(items.map((i) => [i.order_item_id, i.line_no]));
  const allocationById = new Map(allocations.map((a) => [a.id, a]));
  const allocLabel = (id: string) => {
    const a = allocationById.get(id);
    return a ? `line #${a.line_no} · ${a.source === "OWN_STOCK" ? "own stock" : a.supplier_name}` : null;
  };
  const entries: Entry[] = [
    ...history.map((row) => ({ kind: "status" as const, at: row.created_at, row })),
    ...allocationEvents.map((row) => ({ kind: "allocation" as const, at: row.created_at, row })),
    ...movements.map((row) => ({ kind: "movement" as const, at: row.created_at, row })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  if (!entries.length) return <p className="text-sm text-muted-foreground">No history yet.</p>;

  return (
    <ol className="relative grid gap-4 border-l pl-5">
      {entries.map((e) => (
        <li key={`${e.kind}-${e.row.id}`} className="relative">
          <span className="absolute top-0.5 -left-[29px] flex size-4 items-center justify-center rounded-full border bg-white">
            {e.kind === "status" ? (
              <History className="size-2.5 text-primary" />
            ) : e.kind === "allocation" ? (
              <Users className="size-2.5 text-indigo-600" />
            ) : (
              <Boxes className="size-2.5 text-emerald-600" />
            )}
          </span>
          {e.kind === "status" && (
            <div className="text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                {e.row.from_status && <OrderStatusBadge status={e.row.from_status} />}
                {e.row.from_status && <ArrowRight className="size-3 text-muted-foreground" />}
                <OrderStatusBadge status={e.row.to_status} />
                {e.row.is_automatic && <span className="text-xs text-muted-foreground">(automatic)</span>}
              </div>
              {e.row.remarks && <p className="mt-0.5">{e.row.remarks}</p>}
            </div>
          )}
          {e.kind === "allocation" && (
            <div className="text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{e.row.event.replaceAll("_", " ").toLowerCase()}</span>
                {e.row.to_status && <AllocationStatusBadge status={e.row.to_status} />}
                {e.row.pieces != null && (
                  <span className="text-muted-foreground">{formatNumber(e.row.pieces)} pcs</span>
                )}
                {allocLabel(e.row.allocation_id) && (
                  <span className="text-muted-foreground">· {allocLabel(e.row.allocation_id)}</span>
                )}
              </div>
              {e.row.remarks && <p className="mt-0.5">{e.row.remarks}</p>}
            </div>
          )}
          {e.kind === "movement" && (
            <div className="text-sm">
              <span className="font-medium">{MOVEMENT_LABEL[e.row.movement_type]}</span>{" "}
              <span className="text-muted-foreground">
                {formatNumber(e.row.pieces)} pcs
                {e.row.order_item_id && lineNo.get(e.row.order_item_id)
                  ? ` · line #${lineNo.get(e.row.order_item_id)}`
                  : ""}
                {e.row.from_company_id && companies[e.row.from_company_id]
                  ? ` · from ${companies[e.row.from_company_id]}`
                  : ""}
                {e.row.to_company_id && companies[e.row.to_company_id] && e.row.to_company_id !== e.row.from_company_id
                  ? ` → ${companies[e.row.to_company_id]}`
                  : ""}
              </span>
              {e.row.remarks && <p className="mt-0.5">{e.row.remarks}</p>}
            </div>
          )}
          <div className="mt-0.5 text-xs text-muted-foreground">
            {formatDateTime(e.at)}
            {e.kind !== "movement" && (e.row.actor_name || e.row.actor_company_name) && (
              <>
                {" · "}
                {e.row.actor_name}
                {e.row.actor_company_name && ` (${e.row.actor_company_name})`}
              </>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
