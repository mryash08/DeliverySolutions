import type { ReactNode } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { NotificationList } from "./notification-list";

export async function NotificationsPage({ children }: { children?: ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, title, body, link, is_read, created_at, type")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <>
      <PageHeader title="Notifications" description="Latest 200 in-app notifications." />
      {children}
      <NotificationList items={data ?? []} />
    </>
  );
}
