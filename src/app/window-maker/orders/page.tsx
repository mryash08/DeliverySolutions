import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { ListFilters } from "@/components/lists/list-filters";
import { OrdersTable } from "@/components/lists/orders-table";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ORDER_GROUPS } from "@/features/dashboard/queries";
import { getCatalogue, getCompanies, listOrders } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";
import { ORDER_STATUS_OPTIONS, orderFiltersFrom, param } from "@/lib/utils/search-params";
import type { OrderStatus } from "@/lib/utils/status";

export const metadata: Metadata = { title: "My orders" };

const VIEWS: Record<string, { title: string; statuses: OrderStatus[] }> = {
  draft: { title: "Draft orders", statuses: ORDER_GROUPS.draft },
  submitted: { title: "Awaiting supplier confirmation", statuses: ORDER_GROUPS.awaitingSuppliers },
  pickup: { title: "Pickup pending", statuses: ORDER_GROUPS.pickupPending },
  processing: { title: "In processing", statuses: ORDER_GROUPS.processing },
  ready: { title: "Ready / out for delivery", statuses: ORDER_GROUPS.readyForDelivery },
  "in-progress": {
    title: "In progress",
    statuses: [...ORDER_GROUPS.pickupPending, ...ORDER_GROUPS.processing, ...ORDER_GROUPS.readyForDelivery, "ON_HOLD"],
  },
  completed: { title: "Completed orders", statuses: ORDER_GROUPS.completed },
};

export default async function WindowMakerOrders({ searchParams }: PageProps<"/window-maker/orders">) {
  await requireRole("WINDOW_MAKER");
  const sp = await searchParams;
  const view = VIEWS[param(sp, "view") ?? ""];
  const filters = orderFiltersFrom(sp);
  const [orders, colourParties, suppliers, catalogue] = await Promise.all([
    listOrders({ ...filters, statuses: view?.statuses }),
    getCompanies("COLOUR_PARTY"),
    getCompanies("SUPPLIER"),
    getCatalogue(),
  ]);
  return (
    <>
      <PageHeader
        title={view?.title ?? "My orders"}
        description={`${orders.length} order(s)`}
        actions={
          <Button asChild>
            <Link href="/window-maker/orders/new">
              <FilePlus2 /> New order
            </Link>
          </Button>
        }
      />
      <ListFilters
        dates
        delayedToggle
        selects={[
          ...(view ? [] : [{ name: "status", label: "Status", options: ORDER_STATUS_OPTIONS }]),
          {
            name: "colourParty",
            label: "Colour party",
            options: colourParties.map((c) => ({ value: c.id, label: c.name })),
          },
          { name: "supplier", label: "Supplier", options: suppliers.map((c) => ({ value: c.id, label: c.name })) },
          { name: "item", label: "Item", options: catalogue.sections.map((s) => ({ value: s.id, label: s.name })) },
        ]}
      />
      <OrdersTable rows={orders} basePath="/window-maker/orders" editDrafts />
    </>
  );
}
