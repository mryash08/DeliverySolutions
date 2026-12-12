"use client";

import Link from "next/link";
import type { OrderOverview } from "@/features/orders/queries";
import { DataTable, type DataColumn } from "@/components/tables/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { OrderStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatNumber } from "@/lib/utils/format";

export function OrdersTable({
  rows,
  basePath,
  show = ["colourParty"],
  emptyTitle = "No orders found",
  emptyDescription,
  editDrafts = false,
}: {
  rows: OrderOverview[];
  basePath: string;
  show?: ("windowMaker" | "colourParty")[];
  emptyTitle?: string;
  emptyDescription?: string;
  editDrafts?: boolean;
}) {
  const columns: DataColumn<OrderOverview>[] = [
    {
      id: "order_number",
      header: "Order",
      accessorKey: "order_number",
      cell: ({ row }) => {
        const o = row.original;
        const href = editDrafts && o.status === "DRAFT" ? `${basePath}/${o.id}/edit` : `${basePath}/${o.id}`;
        return (
          <div>
            <Link href={href} className="font-medium text-primary hover:underline">
              {o.order_number}
            </Link>
            {(o.customer_name || o.reference) && (
              <div className="max-w-48 truncate text-xs text-muted-foreground">
                {[o.customer_name, o.reference].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
        );
      },
    },
    ...(show.includes("windowMaker")
      ? [{ id: "wm", header: "Window maker", accessorKey: "window_maker_name" } as DataColumn<OrderOverview>]
      : []),
    ...(show.includes("colourParty")
      ? [
          {
            id: "cp",
            header: "Colour party",
            accessorKey: "colour_party_name",
            cell: ({ getValue }) => (getValue() as string) || <span className="text-muted-foreground">—</span>,
          } as DataColumn<OrderOverview>,
        ]
      : []),
    {
      id: "created_at",
      header: "Date",
      accessorKey: "created_at",
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    { id: "lines", header: "Lines", accessorKey: "line_count", meta: { align: "right" } },
    {
      id: "pieces",
      header: "Pieces",
      accessorKey: "effective_pieces",
      cell: ({ getValue }) => <span className="tabular-nums">{formatNumber(getValue() as number)}</span>,
    },
    {
      id: "rft",
      header: "Running ft",
      accessorKey: "total_running_feet",
      cell: ({ getValue }) => <span className="tabular-nums">{formatNumber(getValue() as number)}</span>,
    },
    {
      id: "progress",
      header: "Delivered",
      accessorFn: (o) => (o.effective_pieces ? (o.delivered_pieces ?? 0) / o.effective_pieces : 0),
      cell: ({ row }) => {
        const o = row.original;
        const pct = o.effective_pieces ? Math.round(((o.delivered_pieces ?? 0) / o.effective_pieces) * 100) : 0;
        return (
          <div className="flex min-w-24 items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
          </div>
        );
      },
    },
    {
      id: "required",
      header: "Required by",
      accessorKey: "required_by_date",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {row.original.required_by_date ? formatDate(row.original.required_by_date) : "—"}
          {row.original.is_delayed && (
            <Badge variant="red" className="ml-1.5">
              Delayed
            </Badge>
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
    },
  ];
  return (
    <DataTable
      columns={columns}
      data={rows}
      empty={<EmptyState title={emptyTitle} description={emptyDescription} />}
    />
  );
}
