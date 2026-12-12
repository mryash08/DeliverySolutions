import type { Metadata } from "next";
import { ListFilters } from "@/components/lists/list-filters";
import { PickupsTable } from "@/components/lists/pickups-table";
import { PageHeader } from "@/components/shared/page-header";
import { listPickups } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Pickup history" };

export default async function SupplierPickups({ searchParams }: PageProps<"/supplier/pickups">) {
  await requireRole("SUPPLIER");
  const sp = await searchParams;
  const rows = await listPickups({ q: param(sp, "q") });
  return (
    <>
      <PageHeader
        title="Pickups from your warehouse"
        description="Share the pickup code with the driver only when the material is handed over."
      />
      <ListFilters placeholder="Search pickup number…" />
      <PickupsTable rows={rows} basePath="/supplier/orders" emptyTitle="No pickups scheduled from your warehouse yet" />
    </>
  );
}
