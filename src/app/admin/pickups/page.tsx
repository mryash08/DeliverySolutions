import type { Metadata } from "next";
import { ListFilters } from "@/components/lists/list-filters";
import { DeliveriesTable, PickupsTable } from "@/components/lists/pickups-table";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listDeliveries, listPickups } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";
import { PICKUP_STATUS, type PickupStatus } from "@/lib/utils/status";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Pickups & deliveries" };

export default async function AdminPickups({ searchParams }: PageProps<"/admin/pickups">) {
  await requireRole("ADMIN");
  const sp = await searchParams;
  const status = param(sp, "status");
  const [pickups, deliveries] = await Promise.all([
    listPickups({
      q: param(sp, "q"),
      statuses: status && status in PICKUP_STATUS ? [status as PickupStatus] : undefined,
    }),
    listDeliveries({ limit: 50 }),
  ]);
  return (
    <>
      <PageHeader title="Pickups & deliveries" description="Material movement across all orders." />
      <ListFilters
        placeholder="Search pickup number…"
        selects={[
          {
            name: "status",
            label: "Status",
            options: (Object.keys(PICKUP_STATUS) as PickupStatus[]).map((s) => ({
              value: s,
              label: PICKUP_STATUS[s].label,
            })),
          },
        ]}
      />
      <PickupsTable rows={pickups} basePath="/admin/orders" />
      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Recent deliveries</CardTitle>
        </CardHeader>
        <CardContent>
          <DeliveriesTable rows={deliveries} basePath="/admin/orders" />
        </CardContent>
      </Card>
    </>
  );
}
