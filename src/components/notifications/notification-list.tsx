"use client";

import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { markNotificationsReadAction } from "@/features/notifications/actions";
import { useAction } from "@/components/shared/use-action";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatRelative, formatDateTime } from "@/lib/utils/format";

export type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
  type: string;
};

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const { run, pending } = useAction();
  const unread = items.filter((n) => !n.is_read);
  if (!items.length) return <EmptyState title="No notifications" description="Order updates will appear here." />;
  return (
    <div className="grid gap-3">
      {unread.length > 0 && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => markNotificationsReadAction({}), { success: "All marked as read." })}
          >
            <CheckCheck /> Mark all {unread.length} as read
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-lg border bg-white">
        {items.map((n) => {
          const content = (
            <>
              <div className="flex items-start justify-between gap-3">
                <span className={cn("text-sm", !n.is_read && "font-semibold")}>{n.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground" title={formatDateTime(n.created_at)}>
                  {formatRelative(n.created_at)}
                </span>
              </div>
              {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
            </>
          );
          return (
            <li key={n.id} className={cn("relative px-4 py-3", !n.is_read && "bg-primary/5")}>
              {!n.is_read && (
                <span className="absolute top-4 left-1.5 size-2 rounded-full bg-primary" aria-label="Unread" />
              )}
              {n.link ? (
                <Link
                  href={n.link}
                  className="block hover:underline-offset-2"
                  onClick={() => {
                    if (!n.is_read) void markNotificationsReadAction({ ids: [n.id] });
                  }}
                >
                  {content}
                </Link>
              ) : (
                content
              )}
              {!n.is_read && !n.link && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="mt-1 h-7 px-2"
                  onClick={() => run(() => markNotificationsReadAction({ ids: [n.id] }), { silent: true })}
                >
                  Mark read
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
