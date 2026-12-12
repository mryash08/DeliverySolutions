import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/supplier">) {
  const session = await requireRole("SUPPLIER");
  return (
    <AppShell session={session} role="SUPPLIER">
      {children}
    </AppShell>
  );
}
