import type { Metadata } from "next";
import { BroadcastForm } from "@/components/admin/broadcast-form";
import { NotificationsPage } from "@/components/notifications/notifications-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listCompanies } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Notifications" };

export default async function AdminNotifications() {
  await requireRole("ADMIN");
  const companies = (await listCompanies({ status: "ACTIVE" })).map((c) => ({ id: c.id, name: c.name }));
  return (
    <NotificationsPage>
      <Card className="mb-5">
        <CardHeader>
          <div>
            <CardTitle>Send an announcement</CardTitle>
            <CardDescription>Delivered in-app to every active member of the selected companies.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <BroadcastForm companies={companies} />
        </CardContent>
      </Card>
    </NotificationsPage>
  );
}
