import Link from "next/link";
import { CheckCircle2, ClipboardCheck, Package, PackageCheck, Truck, XCircle } from "lucide-react";
import { AllocationsTable } from "@/components/lists/allocations-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { countAllocationsByStatus, listAllocations, listPickups } from "@/features/dashboard/queries";
import { requireRole } from "@/lib/auth/session";

export default async function SupplierDashboard() {
  const session = await requireRole("SUPPLIER");
  const [counts, fresh, pending, upcoming, needsReady] = await Promise.all([
    countAllocationsByStatus(),
    listAllocations({ statuses: ["PENDING"], sinceHours: 48 }),
    listAllocations({ statuses: ["PENDING"], limit: 10 }),
    listPickups({ statuses: ["PENDING", "ASSIGNED"] }),
    listAllocations({
      statuses: ["ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED"],
      needsReady: true,
    }),
  ]);
  const n = (...s: (keyof typeof counts)[]) => s.reduce((t, k) => t + (counts[k] ?? 0), 0);
  return (
    <>
      <PageHeader title="Dashboard" description={session.company?.name} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard
          label="New requests (48 h)"
          value={fresh.length}
          icon={Package}
          href="/supplier/allocations?view=new"
        />
        <StatCard
          label="Pending confirmation"
          value={n("PENDING")}
          icon={ClipboardCheck}
          tone="amber"
          href="/supplier/allocations?view=pending"
        />
        <StatCard
          label="Accepted"
          value={n("ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED")}
          icon={CheckCircle2}
          tone="green"
          hint={needsReady.length ? `${needsReady.length} awaiting material ready` : undefined}
          href="/supplier/allocations?view=accepted"
        />
        <StatCard
          label="Ready for pickup"
          value={n("READY_FOR_PICKUP", "PARTIALLY_PICKED")}
          icon={PackageCheck}
          tone="cyan"
          href="/supplier/allocations?view=ready"
        />
        <StatCard
          label="Upcoming pickups"
          value={upcoming.length}
          icon={Truck}
          tone="purple"
          href="/supplier/pickups"
        />
        <StatCard
          label="Rejected"
          value={n("REJECTED")}
          icon={XCircle}
          tone="red"
          href="/supplier/allocations?view=rejected"
        />
      </div>
      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Waiting for your confirmation</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/supplier/allocations?view=pending">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <AllocationsTable
            rows={pending}
            basePath="/supplier/orders"
            emptyTitle="Nothing pending"
            emptyDescription="New order requests from window makers appear here."
          />
        </CardContent>
      </Card>
    </>
  );
}
