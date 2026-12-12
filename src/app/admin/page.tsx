import Link from "next/link";
import { AlertTriangle, Building2, ClipboardList, Factory, Truck, Users } from "lucide-react";
import { CompaniesTable } from "@/components/admin/companies-table";
import { OrdersTable } from "@/components/lists/orders-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listCompanies, listUsers } from "@/features/admin/queries";
import { countOrdersByStatus, listPickups, ORDER_GROUPS, sumStatuses } from "@/features/dashboard/queries";
import { listOrders } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";

export default async function AdminDashboard() {
  await requireRole("ADMIN");
  const [companies, users, orders, pickups, delayedOrders] = await Promise.all([
    listCompanies(),
    listUsers(),
    countOrdersByStatus(),
    listPickups({ statuses: ["PENDING", "ASSIGNED", "PICKED_UP", "PARTIALLY_RECEIVED"] }),
    listOrders({ delayed: true, limit: 10 }),
  ]);
  const pending = companies.filter((c) => c.status === "PENDING");
  const byType = (t: string) => companies.filter((c) => c.company_type === t && c.status === "ACTIVE").length;
  return (
    <>
      <PageHeader
        title="Platform dashboard"
        description="Companies, users and live order activity across the platform."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Pending approvals"
          value={pending.length}
          icon={Building2}
          tone="amber"
          href="/admin/companies?status=PENDING"
        />
        <StatCard
          label={COMPANY_TYPE_LABEL.WINDOW_MAKER + "s"}
          value={byType("WINDOW_MAKER")}
          icon={Building2}
          href="/admin/companies?type=WINDOW_MAKER"
        />
        <StatCard
          label={COMPANY_TYPE_LABEL.SUPPLIER + "s"}
          value={byType("SUPPLIER")}
          icon={Building2}
          tone="cyan"
          href="/admin/companies?type=SUPPLIER"
        />
        <StatCard
          label="Colour parties"
          value={byType("COLOUR_PARTY")}
          icon={Building2}
          tone="purple"
          href="/admin/companies?type=COLOUR_PARTY"
        />
        <StatCard label="Users" value={users.length} icon={Users} tone="gray" href="/admin/users" />
        <StatCard
          label="Open orders"
          value={sumStatuses(orders.byStatus, ORDER_GROUPS.open)}
          icon={ClipboardList}
          href="/admin/orders"
        />
        <StatCard label="Active pickups" value={pickups.length} icon={Truck} tone="cyan" href="/admin/pickups" />
        <StatCard
          label="In processing"
          value={sumStatuses(orders.byStatus, ORDER_GROUPS.processing)}
          icon={Factory}
          tone="purple"
          href="/admin/orders?status=PROCESSING"
        />
        <StatCard
          label="Delayed orders"
          value={orders.delayed}
          icon={AlertTriangle}
          tone="red"
          href="/admin/orders?delayed=1"
        />
      </div>
      {pending.length > 0 && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>Companies awaiting approval</CardTitle>
          </CardHeader>
          <CardContent>
            <CompaniesTable rows={pending} />
          </CardContent>
        </Card>
      )}
      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Delayed orders</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/orders?delayed=1">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <OrdersTable
            rows={delayedOrders}
            basePath="/admin/orders"
            show={["windowMaker", "colourParty"]}
            emptyTitle="No delayed orders"
          />
        </CardContent>
      </Card>
    </>
  );
}
