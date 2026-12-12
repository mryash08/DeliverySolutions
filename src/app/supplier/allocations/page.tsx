import type { Metadata } from "next";
import { AllocationsTable } from "@/components/lists/allocations-table";
import { ListFilters } from "@/components/lists/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { listAllocations, type AllocationFilters } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Order requests" };

const VIEWS: Record<string, { title: string; filters: () => AllocationFilters }> = {
  new: {
    title: "New order requests (last 48 hours)",
    filters: () => ({ statuses: ["PENDING"], since: new Date(Date.now() - 48 * 3600 * 1000).toISOString() }),
  },
  pending: { title: "Pending confirmation", filters: () => ({ statuses: ["PENDING"] }) },
  accepted: {
    title: "Accepted orders",
    filters: () => ({ statuses: ["ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED", "PICKED_UP", "CLOSED"] }),
  },
  rejected: { title: "Rejected orders", filters: () => ({ statuses: ["REJECTED"] }) },
  ready: { title: "Material ready for pickup", filters: () => ({ statuses: ["READY_FOR_PICKUP", "PARTIALLY_PICKED"] }) },
};

export default async function SupplierAllocations({ searchParams }: PageProps<"/supplier/allocations">) {
  await requireRole("SUPPLIER");
  const sp = await searchParams;
  const view = VIEWS[param(sp, "view") ?? ""];
  const rows = await listAllocations({ ...(view?.filters() ?? {}), q: param(sp, "q") });
  return (
    <>
      <PageHeader
        title={view?.title ?? "All order requests"}
        description={`${rows.length} line(s). Open an order to accept, partially accept, reject or mark material ready.`}
      />
      <ListFilters placeholder="Search order number, window maker or item…" />
      <AllocationsTable rows={rows} basePath="/supplier/orders" />
    </>
  );
}
