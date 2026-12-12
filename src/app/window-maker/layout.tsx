import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/window-maker">) {
  const session = await requireRole("WINDOW_MAKER");
  return (
    <AppShell session={session} role="WINDOW_MAKER">
      {children}
    </AppShell>
  );
}
