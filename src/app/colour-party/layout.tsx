import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export default async function Layout({ children }: LayoutProps<"/colour-party">) {
  const session = await requireRole("COLOUR_PARTY");
  return (
    <AppShell session={session} role="COLOUR_PARTY">
      {children}
    </AppShell>
  );
}
