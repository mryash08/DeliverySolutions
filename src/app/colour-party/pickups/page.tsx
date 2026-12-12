import type { Metadata } from "next";
import { ListFilters } from "@/components/lists/list-filters";
import { PickupsTable } from "@/components/lists/pickups-table";
import { PageHeader } from "@/components/shared/page-header";
import { listPickups } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Pickups" };

export default async function ColourPartyPickups({ searchParams }: PageProps<"/colour-party/pickups">) {
  await requireRole("COLOUR_PARTY");
  const sp = await searchParams;
  const received = param(sp, "view") === "received";
  const rows = await listPickups({
    q: param(sp, "q"),
    statuses: received ? ["PICKED_UP", "PARTIALLY_RECEIVED", "RECEIVED"] : ["PENDING", "ASSIGNED"],
  });
  return (
    <>
      <PageHeader
        title={received ? "Material received" : "Pickup requests"}
        description={
          received
            ? "Picked-up batches. Confirm receipt quantities from the order page."
            : "Batches to collect. Assign a driver and confirm pickup with the source's code."
        }
      />
      <ListFilters placeholder="Search pickup number…" />
      <PickupsTable
        rows={rows}
        basePath="/colour-party/orders"
        emptyTitle={received ? "Nothing picked up yet" : "No pickups to collect"}
      />
    </>
  );
}
