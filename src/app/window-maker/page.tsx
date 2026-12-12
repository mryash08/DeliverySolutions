import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Factory,
  FilePlus2,
  FileText,
  PackageCheck,
  Truck,
  Users,
} from "lucide-react";
import { OrdersTable } from "@/components/lists/orders-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { countOrdersByStatus, ORDER_GROUPS, sumStatuses } from "@/features/dashboard/queries";
import { listOrders } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";

export default async function WindowMakerDashboard() {
  const session = await requireRole("WINDOW_MAKER");
  const [{ byStatus, delayed, total }, recent] = await Promise.all([countOrdersByStatus(), listOrders({ limit: 8 })]);
  const c = (g: keyof typeof ORDER_GROUPS) => sumStatuses(byStatus, ORDER_GROUPS[g]);
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={session.company?.name}
        actions={
          <Button asChild>
            <Link href="/window-maker/orders/new">
              <FilePlus2 /> Create new order
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <StatCard label="Total orders" value={total} icon={ClipboardList} href="/window-maker/orders" />
        <StatCard
          label="Draft orders"
          value={c("draft")}
          icon={FileText}
          tone="gray"
          href="/window-maker/orders?view=draft"
        />
        <StatCard
          label="Awaiting supplier confirmation"
          value={c("awaitingSuppliers")}
          icon={Users}
          tone="amber"
          href="/window-maker/orders?view=submitted"
        />
        <StatCard
          label="Pickup pending"
          value={c("pickupPending")}
          icon={Truck}
          tone="cyan"
          href="/window-maker/orders?view=pickup"
        />
        <StatCard
          label="In processing"
          value={c("processing")}
          icon={Factory}
          tone="purple"
          href="/window-maker/orders?view=processing"
        />
        <StatCard
          label="Ready / out for delivery"
          value={c("readyForDelivery")}
          icon={PackageCheck}
          tone="green"
          href="/window-maker/orders?view=ready"
        />
        <StatCard
          label="Completed"
          value={c("completed")}
          icon={CheckCircle2}
          tone="green"
          href="/window-maker/orders?view=completed"
        />
        <StatCard
          label="Delayed"
          value={delayed}
          icon={AlertTriangle}
          tone="red"
          href="/window-maker/orders?delayed=1"
        />
      </div>
      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Recent orders</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/window-maker/orders">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <OrdersTable
            rows={recent}
            basePath="/window-maker/orders"
            editDrafts
            emptyTitle="No orders yet"
            emptyDescription="Create your first order to start tracking material."
          />
        </CardContent>
      </Card>
    </>
  );
}
