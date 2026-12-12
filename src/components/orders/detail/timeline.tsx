import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDER_STATUS, ORDER_TIMELINE, timelineIndex, type OrderStatus } from "@/lib/utils/status";
import { formatDateTime } from "@/lib/utils/format";
import type { StatusHistoryRow } from "@/features/orders/queries";

/** Horizontal tracking stepper; side states (hold / cancel) resume from the last main-path status. */
export function OrderTimeline({ status, history }: { status: OrderStatus; history: StatusHistoryRow[] }) {
  let index = timelineIndex(status);
  if (index < 0) {
    for (let i = history.length - 1; i >= 0; i--) {
      const idx = timelineIndex(history[i].to_status);
      if (idx >= 0) {
        index = idx;
        break;
      }
    }
  }
  const reachedAt = new Map<OrderStatus, string>();
  for (const h of history) {
    const idx = timelineIndex(h.to_status);
    if (idx >= 0) reachedAt.set(ORDER_TIMELINE[idx], h.created_at);
  }
  const side = status === "ON_HOLD" || status === "CANCELLED";

  return (
    <div className="overflow-x-auto pb-1">
      <ol className="flex min-w-[860px] items-start">
        {ORDER_TIMELINE.map((s, i) => {
          const done = i < index || (i === index && status === "COMPLETED");
          const current = i === index && status !== "COMPLETED";
          return (
            <li key={s} className="relative flex flex-1 flex-col items-center text-center">
              {i > 0 && (
                <span
                  className={cn(
                    "absolute top-3 right-1/2 h-0.5 w-full -translate-y-1/2",
                    i <= index ? "bg-primary" : "bg-border",
                  )}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "relative z-10 flex size-6 items-center justify-center rounded-full border-2 text-[10px] font-semibold",
                  done && "border-primary bg-primary text-primary-foreground",
                  current && !side && "border-primary bg-white text-primary ring-4 ring-primary/15",
                  current && side && "border-amber-500 bg-amber-50 text-amber-700",
                  !done && !current && "border-border bg-white text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  "mt-1.5 px-1 text-[11px] leading-tight",
                  current ? "font-semibold" : "text-muted-foreground",
                )}
              >
                {ORDER_STATUS[s].label}
              </span>
              {reachedAt.get(s) && (done || current) && (
                <span className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(reachedAt.get(s))}</span>
              )}
            </li>
          );
        })}
      </ol>
      {side && (
        <p className={cn("mt-2 text-sm font-medium", status === "CANCELLED" ? "text-destructive" : "text-amber-700")}>
          Order is {ORDER_STATUS[status].label.toLowerCase()}.
        </p>
      )}
    </div>
  );
}
