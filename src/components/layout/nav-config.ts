import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  type LucideIcon,
  Package,
  PackageCheck,
  PaintBucket,
  ScrollText,
  Send,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import type { AppRole } from "@/lib/permissions/roles";

export type NavItem = { label: string; href: string; icon: LucideIcon; exact?: boolean };
export type NavSection = { title?: string; items: NavItem[] };

export const NAVIGATION: Record<AppRole, NavSection[]> = {
  ADMIN: [
    {
      items: [
        { label: "Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
        { label: "Companies", href: "/admin/companies", icon: Building2 },
        { label: "Users", href: "/admin/users", icon: Users },
        { label: "Catalogue", href: "/admin/catalogue", icon: Boxes },
      ],
    },
    {
      title: "Operations",
      items: [
        { label: "All orders", href: "/admin/orders", icon: ClipboardList },
        { label: "Allocations", href: "/admin/allocations", icon: Package },
        { label: "Pickups & processing", href: "/admin/pickups", icon: Truck },
        { label: "Reports", href: "/admin/reports", icon: BarChart3 },
        { label: "Audit logs", href: "/admin/audit-logs", icon: ScrollText },
        { label: "Notifications", href: "/admin/notifications", icon: Bell },
      ],
    },
  ],
  WINDOW_MAKER: [
    {
      items: [
        { label: "Dashboard", href: "/window-maker", icon: LayoutDashboard, exact: true },
        { label: "Create new order", href: "/window-maker/orders/new", icon: FilePlus2 },
        { label: "My orders", href: "/window-maker/orders", icon: ClipboardList, exact: true },
      ],
    },
    {
      title: "Orders",
      items: [
        { label: "Drafts", href: "/window-maker/orders?view=draft", icon: FileText },
        { label: "Submitted", href: "/window-maker/orders?view=submitted", icon: Send },
        { label: "In progress", href: "/window-maker/orders?view=in-progress", icon: Factory },
        { label: "Completed", href: "/window-maker/orders?view=completed", icon: CheckCircle2 },
      ],
    },
    {
      title: "Account",
      items: [
        { label: "Reports", href: "/window-maker/reports", icon: BarChart3 },
        { label: "Notifications", href: "/window-maker/notifications", icon: Bell },
        { label: "Company profile", href: "/window-maker/profile", icon: Building2 },
      ],
    },
  ],
  SUPPLIER: [
    {
      items: [
        { label: "Dashboard", href: "/supplier", icon: LayoutDashboard, exact: true },
        { label: "New order requests", href: "/supplier/allocations?view=new", icon: Package },
        { label: "Pending confirmation", href: "/supplier/allocations?view=pending", icon: ClipboardCheck },
        { label: "Accepted orders", href: "/supplier/allocations?view=accepted", icon: CheckCircle2 },
        { label: "Rejected orders", href: "/supplier/allocations?view=rejected", icon: XCircle },
        { label: "Material ready", href: "/supplier/allocations?view=ready", icon: PackageCheck },
        { label: "Pickup history", href: "/supplier/pickups", icon: History },
      ],
    },
    {
      title: "Account",
      items: [
        { label: "Notifications", href: "/supplier/notifications", icon: Bell },
        { label: "Company profile", href: "/supplier/profile", icon: Building2 },
      ],
    },
  ],
  COLOUR_PARTY: [
    {
      items: [
        { label: "Dashboard", href: "/colour-party", icon: LayoutDashboard, exact: true },
        { label: "New processing orders", href: "/colour-party/orders?view=new", icon: ClipboardList },
        { label: "Pickup requests", href: "/colour-party/pickups", icon: Truck, exact: true },
        { label: "Material received", href: "/colour-party/pickups?view=received", icon: PackageCheck },
        { label: "Processing queue", href: "/colour-party/orders?view=queue", icon: Boxes },
        { label: "Processing in progress", href: "/colour-party/orders?view=processing", icon: PaintBucket },
        { label: "Completed processing", href: "/colour-party/orders?view=completed", icon: CheckCircle2 },
        { label: "Ready for delivery", href: "/colour-party/orders?view=ready", icon: Send },
        { label: "Delivery history", href: "/colour-party/deliveries", icon: History },
      ],
    },
    {
      title: "Account",
      items: [
        { label: "Reports", href: "/colour-party/reports", icon: BarChart3 },
        { label: "Notifications", href: "/colour-party/notifications", icon: Bell },
        { label: "Company profile", href: "/colour-party/profile", icon: Building2 },
      ],
    },
  ],
};
