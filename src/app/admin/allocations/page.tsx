import type { Metadata } from "next";
import { AllocationsTable } from "@/components/lists/allocations-table";
import { ListFilters } from "@/components/lists/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { listAllocations } from "@/features/dashboard/queries";
import { getCompanies } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";
import { ALLOCATION_STATUS, type AllocationStatus } from "@/lib/utils/status";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Allocations" };

export default async function AdminAllocations({ searchParams }: PageProps<"/admin/allocations">) {
  await requireRole("ADMIN");
  const sp = await searchParams;
  const status = param(sp, "status");
  const supplier = param(sp, "supplier");
  const [rows, suppliers] = await Promise.all([
    listAllocations({
      q: param(sp, "q"),
      statuses: status && status in ALLOCATION_STATUS ? [status as AllocationStatus] : undefined,
      supplierId: supplier && /^[0-9a-f-]{36}$/i.test(supplier) ? supplier : undefined,
    }),
    getCompanies("SUPPLIER"),
  ]);
  return (
    <>
      <PageHeader title="Supplier allocations" description={`${rows.length} allocation(s)`} />
      <ListFilters
        placeholder="Search order, window maker, supplier or item…"
        selects={[
          {
            name: "status",
            label: "Status",
            options: (Object.keys(ALLOCATION_STATUS) as AllocationStatus[]).map((s) => ({
              value: s,
              label: ALLOCATION_STATUS[s].label,
            })),
          },
          { name: "supplier", label: "Supplier", options: suppliers.map((s) => ({ value: s.id, label: s.name })) },
        ]}
      />
      <AllocationsTable rows={rows} basePath="/admin/orders" showSupplier />
    </>
  );
}
