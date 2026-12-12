import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { AppSession } from "@/lib/auth/session";
import { ROLE_HOME, ROLE_LABEL, type AppRole } from "@/lib/permissions/roles";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

async function NotificationBell({ href }: { href: string }) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  const unread = count ?? 0;
  return (
    <Link
      href={href}
      className="relative inline-flex size-9 items-center justify-center rounded-md hover:bg-accent"
      aria-label={unread ? `${unread} unread notifications` : "Notifications"}
    >
      <Bell className="size-5 text-muted-foreground" />
      {unread > 0 && (
        <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

export function AppShell({ session, role, children }: { session: AppSession; role: AppRole; children: ReactNode }) {
  const base = ROLE_HOME[role];
  const companyName = role === "ADMIN" ? "Platform administration" : (session.company?.name ?? "");
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="border-b border-white/10 px-4 py-4">
          <Brand />
          <div className="mt-2 truncate text-xs text-sidebar-muted" title={companyName}>
            {companyName}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <Suspense>
            <SidebarNav role={role} />
          </Suspense>
        </div>
        <div className="border-t border-white/10 px-4 py-3 text-[11px] text-sidebar-muted">{ROLE_LABEL[role]}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-white/95 px-3 backdrop-blur sm:px-5">
          <Suspense>
            <MobileNav role={role} companyName={companyName} />
          </Suspense>
          <div className="lg:hidden">
            <Brand dark />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Suspense fallback={<span className="size-9" />}>
              <NotificationBell href={`${base}/notifications`} />
            </Suspense>
            <UserMenu
              name={session.fullName}
              email={session.email}
              roleLabel={ROLE_LABEL[role]}
              profileHref={role === "ADMIN" ? null : `${base}/profile`}
            />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 sm:px-5 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
