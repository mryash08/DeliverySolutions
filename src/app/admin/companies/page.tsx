import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { CompaniesTable } from "@/components/admin/companies-table";
import { CompanyDialog } from "@/components/admin/company-dialog";
import { ListFilters } from "@/components/lists/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { listCompanies } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth/session";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Companies" };

export default async function CompaniesPage({ searchParams }: PageProps<"/admin/companies">) {
  await requireRole("ADMIN");
  const sp = await searchParams;
  const rows = await listCompanies({ type: param(sp, "type"), status: param(sp, "status"), q: param(sp, "q") });
  return (
    <>
      <PageHeader
        title="Companies"
        description={`${rows.length} compan${rows.length === 1 ? "y" : "ies"}`}
        actions={
          <CompanyDialog
            trigger={
              <Button>
                <Plus /> Add company
              </Button>
            }
          />
        }
      />
      <ListFilters
        placeholder="Search name, city, contact or phone…"
        selects={[
          {
            name: "type",
            label: "Type",
            options: Object.entries(COMPANY_TYPE_LABEL).map(([value, label]) => ({ value, label })),
          },
          {
            name: "status",
            label: "Status",
            options: [
              { value: "PENDING", label: "Pending approval" },
              { value: "ACTIVE", label: "Active" },
              { value: "SUSPENDED", label: "Suspended" },
            ],
          },
        ]}
      />
      <CompaniesTable rows={rows} />
    </>
  );
}
