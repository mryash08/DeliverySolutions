"use client";

import Link from "next/link";
import type { AllocationOverview } from "@/features/orders/queries";
import { DataTable, type DataColumn } from "@/components/tables/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { AllocationStatusBadge } from "@/components/shared/status-badges";
import { formatDate, formatNumber } from "@/lib/utils/format";

export function AllocationsTable({
  rows,
  basePath,
  showSupplier = false,
  emptyTitle = "No allocations",
  emptyDescription,
}: {
  rows: AllocationOverview[];
  basePath: string;
  showSupplier?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const num = (key: keyof AllocationOverview, header: string): DataColumn<AllocationOverview> => ({
    id: key,
    header,
    accessorKey: key,
    cell: ({ getValue }) => <span className="tabular-nums">{formatNumber(getValue() as number)}</span>,
  });
  const columns: DataColumn<AllocationOverview>[] = [
    {
      id: "order",
      header: "Order",
      accessorKey: "order_number",
      cell: ({ row }) => (
        <div>
          <Link href={`${basePath}/${row.original.order_id}`} className="font-medium text-primary hover:underline">
            {row.original.order_number}
          </Link>
          <div className="text-xs text-muted-foreground">{row.original.window_maker_name}</div>
        </div>
      ),
    },
    ...(showSupplier
      ? [
          {
            id: "supplier",
            header: "Supplier",
            accessorFn: (a) => (a.source === "OWN_STOCK" ? "Own stock" : a.supplier_name),
          } as DataColumn<AllocationOverview>,
        ]
      : []),
    {
      id: "item",
      header: "Item",
      accessorKey: "section_name",
      cell: ({ row }) => (
        <div>
          <div>
            #{row.original.line_no} {row.original.section_name}
          </div>
          <div className="text-xs text-muted-foreground">
            {formatNumber(row.original.size_mm)} mm · {formatNumber(row.original.length_feet)} ft
          </div>
        </div>
      ),
    },
    num("allocated_pieces", "Requested"),
    num("confirmed_pieces", "Confirmed"),
    num("ready_pieces", "Ready"),
    num("picked_pieces", "Picked"),
    {
      id: "required",
      header: "Required by",
      accessorKey: "required_by_date",
      cell: ({ getValue }) => (getValue() ? formatDate(getValue() as string) : "—"),
    },
    {
      id: "created",
      header: "Received",
      accessorKey: "created_at",
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      cell: ({ row }) => <AllocationStatusBadge status={row.original.status} />,
    },
  ];
  return (
    <DataTable columns={columns} data={rows} empty={<EmptyState title={emptyTitle} description={emptyDescription} />} />
  );
}
