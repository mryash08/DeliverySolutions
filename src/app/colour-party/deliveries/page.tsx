import type { Metadata } from "next";
import { DeliveriesTable } from "@/components/lists/pickups-table";
import { PageHeader } from "@/components/shared/page-header";
import { listDeliveries } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Delivery history" };

export default async function ColourPartyDeliveries() {
  await requireRole("COLOUR_PARTY");
  const rows = await listDeliveries();
  return (
    <>
      <PageHeader title="Delivery history" description={`${rows.length} dispatch(es)`} />
      <DeliveriesTable rows={rows} basePath="/colour-party/orders" />
    </>
  );
}
