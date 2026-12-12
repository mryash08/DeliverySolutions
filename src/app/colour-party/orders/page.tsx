import type { Metadata } from "next";
import { ListFilters } from "@/components/lists/list-filters";
import { OrdersTable } from "@/components/lists/orders-table";
import { PageHeader } from "@/components/shared/page-header";
import { getCompanies, listOrders } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";
import { ORDER_STATUS_OPTIONS, orderFiltersFrom, param } from "@/lib/utils/search-params";
import type { OrderStatus } from "@/lib/utils/status";

export const metadata: Metadata = { title: "Processing orders" };

const VIEWS: Record<string, { title: string; statuses: OrderStatus[] }> = {
  new: {
    title: "New processing orders",
    statuses: ["SUBMITTED", "SUPPLIER_REVIEW", "PARTIALLY_ACCEPTED", "REQUIRES_REALLOCATION", "SUPPLIER_CONFIRMED"],
  },
  queue: { title: "Processing queue", statuses: ["PICKUP_IN_PROGRESS", "MATERIAL_RECEIVED"] },
  processing: { title: "Processing in progress", statuses: ["PROCESSING"] },
  completed: { title: "Completed processing", statuses: ["PROCESSING_COMPLETED"] },
  ready: { title: "Ready for delivery", statuses: ["READY_FOR_DELIVERY", "DISPATCHED"] },
};

export default async function ColourPartyOrders({ searchParams }: PageProps<"/colour-party/orders">) {
  await requireRole("COLOUR_PARTY");
  const sp = await searchParams;
  const view = VIEWS[param(sp, "view") ?? ""];
  const [orders, windowMakers] = await Promise.all([
    listOrders({ ...orderFiltersFrom(sp), statuses: view?.statuses, excludeDraft: true }),
    getCompanies("WINDOW_MAKER"),
  ]);
  return (
    <>
      <PageHeader title={view?.title ?? "All orders"} description={`${orders.length} order(s)`} />
      <ListFilters
        dates
        delayedToggle
        selects={[
          ...(view
            ? []
            : [{ name: "status", label: "Status", options: ORDER_STATUS_OPTIONS.filter((o) => o.value !== "DRAFT") }]),
          {
            name: "windowMaker",
            label: "Window maker",
            options: windowMakers.map((c) => ({ value: c.id, label: c.name })),
          },
        ]}
      />
      <OrdersTable rows={orders} basePath="/colour-party/orders" show={["windowMaker"]} />
    </>
  );
}
