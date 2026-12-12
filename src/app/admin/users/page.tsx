import type { Metadata } from "next";
import { CreateUserButton, UsersTable } from "@/components/admin/users-admin";
import { ListFilters } from "@/components/lists/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { listCompanies, listUsers } from "@/features/admin/queries";
import { hasAdminKey } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const session = await requireRole("ADMIN");
  const sp = await searchParams;
  const [users, companies] = await Promise.all([listUsers(param(sp, "q")), listCompanies()]);
  const options = companies.map((c) => ({ id: c.id, name: c.name, type: c.company_type }));
  return (
    <>
      <PageHeader
        title="Users"
        description={`${users.length} user(s)`}
        actions={<CreateUserButton companies={options} adminKeyConfigured={hasAdminKey()} />}
      />
      <ListFilters placeholder="Search name, e-mail or phone…" />
      <UsersTable rows={users} companies={options} currentUserId={session.userId} />
    </>
  );
}
