import type { OrderItemProgress } from "@/features/orders/queries";
import { formatNumber } from "@/lib/utils/format";
import { itemSummaries } from "@/lib/utils/order-calc";

/** Bill lines with quantity reconciliation per line. */
export function LinesTable({ items, showAllocation = true }: { items: OrderItemProgress[]; showAllocation?: boolean }) {
  const sum = (k: keyof OrderItemProgress) => items.reduce((s, i) => s + Number(i[k] ?? 0), 0);
  const summaries = itemSummaries(
    items.map((i) => ({
      sectionId: i.section_id,
      sectionName: i.section_name,
      sizeId: i.size_id,
      sizeMm: i.size_mm,
      lengthFeet: i.length_feet,
      pieces: i.pieces,
    })),
  );
  const cols: [keyof OrderItemProgress, string][] = [
    ...(showAllocation
      ? ([
          ["accepted_pieces", "Accepted"],
          ["unallocated_pieces", "Unalloc."],
        ] as [keyof OrderItemProgress, string][])
      : []),
    ["picked_pieces", "Picked"],
    ["received_pieces", "Received"],
    ["completed_pieces", "Done"],
    ["rejected_pieces", "Damaged"],
    ["delivered_pieces", "Delivered"],
  ];
  return (
    <div className="grid gap-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground uppercase">
            <tr>
              <th className="py-2 pr-2">#</th>
              <th className="py-2 pr-2">Item</th>
              <th className="py-2 pr-2 text-right">Size (mm)</th>
              <th className="py-2 pr-2 text-right">Length (ft)</th>
              <th className="py-2 pr-2 text-right">Pieces</th>
              <th className="py-2 pr-2 text-right">Running ft</th>
              {cols.map(([, label]) => (
                <th key={label} className="py-2 pr-2 text-right">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.order_item_id} className="border-b last:border-0">
                <td className="py-2 pr-2 text-muted-foreground">{i.line_no}</td>
                <td className="py-2 pr-2">
                  <div className="font-medium">{i.section_name}</div>
                  {i.short_closed_pieces > 0 && (
                    <div className="text-xs text-amber-700">{i.short_closed_pieces} pcs short closed</div>
                  )}
                  {i.remarks && <div className="text-xs text-muted-foreground">{i.remarks}</div>}
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(i.size_mm)}</td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(i.length_feet)}</td>
                <td className="py-2 pr-2 text-right font-medium tabular-nums">{formatNumber(i.pieces)}</td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(i.running_feet)}</td>
                {cols.map(([k, label]) => (
                  <td key={label} className="py-2 pr-2 text-right tabular-nums">
                    {formatNumber(Number(i[k] ?? 0))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 font-semibold">
            <tr>
              <td colSpan={4} className="py-2 pr-2">
                Total ({items.length} lines)
              </td>
              <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(sum("pieces"))}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(sum("running_feet"))}</td>
              {cols.map(([k, label]) => (
                <td key={label} className="py-2 pr-2 text-right tabular-nums">
                  {formatNumber(sum(k))}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {summaries.length > 1 && (
        <div>
          <div className="mb-2 text-xs font-semibold text-muted-foreground uppercase">Item-wise summary</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {summaries.map((s) => (
              <div key={s.key} className="flex justify-between rounded-md border px-3 py-2 text-sm">
                <span>
                  {s.sectionName} · {formatNumber(s.sizeMm)} mm
                </span>
                <span className="tabular-nums">
                  {formatNumber(s.pieces)} pcs · {formatNumber(s.runningFeet)} rft
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
