import type { Metadata } from "next";
import { ListFilters } from "@/components/lists/list-filters";
import { OrdersTable } from "@/components/lists/orders-table";
import { PageHeader } from "@/components/shared/page-header";
import { getCatalogue, getCompanies, listOrders } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";
import { ORDER_STATUS_OPTIONS, orderFiltersFrom } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "All orders" };

export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireRole("ADMIN");
  const sp = await searchParams;
  const [orders, wms, cps, sups, catalogue] = await Promise.all([
    listOrders(orderFiltersFrom(sp)),
    getCompanies("WINDOW_MAKER"),
    getCompanies("COLOUR_PARTY"),
    getCompanies("SUPPLIER"),
    getCatalogue(),
  ]);
  const opts = (rows: { id: string; name: string }[]) => rows.map((c) => ({ value: c.id, label: c.name }));
  return (
    <>
      <PageHeader title="All orders" description={`${orders.length} order(s)`} />
      <ListFilters
        dates
        delayedToggle
        selects={[
          { name: "status", label: "Status", options: ORDER_STATUS_OPTIONS },
          { name: "windowMaker", label: "Window maker", options: opts(wms) },
          { name: "supplier", label: "Supplier", options: opts(sups) },
          { name: "colourParty", label: "Colour party", options: opts(cps) },
          { name: "item", label: "Item", options: catalogue.sections.map((s) => ({ value: s.id, label: s.name })) },
        ]}
      />
      <OrdersTable rows={orders} basePath="/admin/orders" show={["windowMaker", "colourParty"]} />
    </>
  );
}
