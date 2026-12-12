import Link from "next/link";
import { Boxes, CheckCircle2, ClipboardList, PackageCheck, PaintBucket, Send, Truck } from "lucide-react";
import { PickupsTable } from "@/components/lists/pickups-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { countOrdersByStatus, listDeliveries, listPickups, sumStatuses } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/utils/status";

export default async function ColourPartyDashboard() {
  const session = await requireRole("COLOUR_PARTY");
  const [{ byStatus }, pickups, dispatched] = await Promise.all([
    countOrdersByStatus(),
    listPickups({ statuses: ["PENDING", "ASSIGNED", "PICKED_UP", "PARTIALLY_RECEIVED"] }),
    listDeliveries({ statuses: ["DISPATCHED"] }),
  ]);
  const s = (st: OrderStatus[]) => sumStatuses(byStatus, st);
  const openPickups = pickups.filter((p) => p.status === "PENDING" || p.status === "ASSIGNED");
  return (
    <>
      <PageHeader title="Dashboard" description={session.company?.name} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <StatCard
          label="New processing orders"
          value={s([
            "SUBMITTED",
            "SUPPLIER_REVIEW",
            "PARTIALLY_ACCEPTED",
            "REQUIRES_REALLOCATION",
            "SUPPLIER_CONFIRMED",
          ])}
          icon={ClipboardList}
          href="/colour-party/orders?view=new"
        />
        <StatCard
          label="Pickups to collect"
          value={openPickups.length}
          icon={Truck}
          tone="cyan"
          href="/colour-party/pickups"
        />
        <StatCard
          label="Awaiting receipt"
          value={pickups.length - openPickups.length}
          icon={PackageCheck}
          tone="amber"
          href="/colour-party/pickups?view=received"
        />
        <StatCard
          label="Processing queue"
          value={s(["PICKUP_IN_PROGRESS", "MATERIAL_RECEIVED"])}
          icon={Boxes}
          tone="gray"
          href="/colour-party/orders?view=queue"
        />
        <StatCard
          label="Processing in progress"
          value={s(["PROCESSING"])}
          icon={PaintBucket}
          tone="purple"
          href="/colour-party/orders?view=processing"
        />
        <StatCard
          label="Processing completed"
          value={s(["PROCESSING_COMPLETED"])}
          icon={CheckCircle2}
          tone="green"
          href="/colour-party/orders?view=completed"
        />
        <StatCard
          label="Ready for delivery"
          value={s(["READY_FOR_DELIVERY"])}
          icon={Send}
          tone="green"
          href="/colour-party/orders?view=ready"
        />
        <StatCard
          label="Out for delivery"
          value={dispatched.length}
          icon={Truck}
          tone="navy"
          href="/colour-party/deliveries"
        />
      </div>
      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Open pickups</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/colour-party/pickups">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <PickupsTable rows={pickups} basePath="/colour-party/orders" emptyTitle="No open pickups" />
        </CardContent>
      </Card>
    </>
  );
}
