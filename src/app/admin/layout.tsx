import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/admin">) {
  const session = await requireRole("ADMIN");
  return (
    <AppShell session={session} role="ADMIN">
      {children}
    </AppShell>
  );
}
