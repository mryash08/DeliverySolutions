"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/lib/permissions/roles";
import { NAVIGATION, type NavItem } from "./nav-config";

function isActive(item: NavItem, pathname: string, search: URLSearchParams): boolean {
  const [path, query] = item.href.split("?");
  if (query) {
    const wanted = new URLSearchParams(query);
    return pathname === path && [...wanted.entries()].every(([k, v]) => search.get(k) === v);
  }
  if (item.exact) return pathname === path && !search.get("view");
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function SidebarNav({ role, onNavigate }: { role: AppRole; onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams();
  return (
    <nav className="flex flex-col gap-5 px-3 py-4">
      {NAVIGATION[role].map((section, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {section.title && (
            <div className="px-2 pb-1 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">
              {section.title}
            </div>
          )}
          {section.items.map((item) => {
            const active = isActive(item, pathname, search);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-white",
                  active && "bg-sidebar-accent font-medium text-white",
                )}
              >
                <Icon className="size-4 shrink-0 opacity-90" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
