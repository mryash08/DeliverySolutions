"use client";

import Link from "next/link";
import type { DeliveryListRow, PickupListRow } from "@/features/dashboard/queries";
import { DataTable, type DataColumn } from "@/components/tables/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { DeliveryStatusBadge, PickupStatusBadge } from "@/components/shared/status-badges";
import { formatDateTime, formatNumber } from "@/lib/utils/format";

export function PickupsTable({
  rows,
  basePath,
  emptyTitle = "No pickups",
}: {
  rows: PickupListRow[];
  basePath: string;
  emptyTitle?: string;
}) {
  const columns: DataColumn<PickupListRow>[] = [
    {
      id: "batch",
      header: "Pickup",
      accessorKey: "batch_number",
      cell: ({ row }) => (
        <div>
          <Link href={`${basePath}/${row.original.order_id}`} className="font-medium text-primary hover:underline">
            {row.original.batch_number}
          </Link>
          <div className="text-xs text-muted-foreground">{row.original.order_number}</div>
        </div>
      ),
    },
    {
      id: "source",
      header: "From",
      accessorKey: "source_name",
      cell: ({ row }) => (
        <div>
          <div>{row.original.source_name}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.source_type === "WINDOW_MAKER_WORKSHOP" ? "Workshop" : "Supplier warehouse"}
          </div>
        </div>
      ),
    },
    { id: "to", header: "Colour party", accessorKey: "colour_party_name" },
    {
      id: "when",
      header: "Scheduled",
      accessorKey: "scheduled_at",
      cell: ({ getValue }) => (getValue() ? formatDateTime(getValue() as string) : "—"),
    },
    {
      id: "driver",
      header: "Driver",
      accessorKey: "assigned_person_name",
      cell: ({ row }) => row.original.assigned_person_name ?? "—",
    },
    {
      id: "expected",
      header: "Expected",
      accessorKey: "expected",
      cell: ({ getValue }) => formatNumber(getValue() as number),
    },
    {
      id: "picked",
      header: "Picked",
      accessorKey: "picked",
      cell: ({ getValue }) => formatNumber(getValue() as number),
    },
    {
      id: "received",
      header: "Received",
      accessorKey: "received",
      cell: ({ getValue }) => formatNumber(getValue() as number),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      cell: ({ row }) => <PickupStatusBadge status={row.original.status} />,
    },
  ];
  return <DataTable columns={columns} data={rows} empty={<EmptyState title={emptyTitle} />} />;
}

export function DeliveriesTable({ rows, basePath }: { rows: DeliveryListRow[]; basePath: string }) {
  const columns: DataColumn<DeliveryListRow>[] = [
    {
      id: "number",
      header: "Delivery",
      accessorKey: "delivery_number",
      cell: ({ row }) => (
        <div>
          <Link href={`${basePath}/${row.original.order_id}`} className="font-medium text-primary hover:underline">
            {row.original.delivery_number}
          </Link>
          <div className="text-xs text-muted-foreground">{row.original.order_number}</div>
        </div>
      ),
    },
    { id: "wm", header: "Window maker", accessorKey: "window_maker_name" },
    {
      id: "pieces",
      header: "Pieces",
      accessorKey: "pieces",
      cell: ({ getValue }) => formatNumber(getValue() as number),
    },
    { id: "driver", header: "Driver", accessorKey: "driver_name", cell: ({ row }) => row.original.driver_name ?? "—" },
    {
      id: "dispatched",
      header: "Dispatched",
      accessorKey: "dispatched_at",
      cell: ({ getValue }) => formatDateTime(getValue() as string),
    },
    {
      id: "delivered",
      header: "Delivered",
      accessorKey: "delivered_at",
      cell: ({ getValue }) => (getValue() ? formatDateTime(getValue() as string) : "—"),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      cell: ({ row }) => <DeliveryStatusBadge status={row.original.status} />,
    },
  ];
  return <DataTable columns={columns} data={rows} empty={<EmptyState title="No deliveries yet" />} />;
}
