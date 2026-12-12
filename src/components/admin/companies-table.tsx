"use client";

import { Ban, CheckCircle2, Pencil } from "lucide-react";
import { setCompanyStatusAction } from "@/features/admin/actions";
import type { CompanyRow } from "@/features/admin/queries";
import { DataTable, type DataColumn } from "@/components/tables/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";
import { formatDate } from "@/lib/utils/format";
import { CompanyDialog } from "./company-dialog";

const STATUS_VARIANT = { ACTIVE: "green", PENDING: "amber", SUSPENDED: "red" } as const;

export function CompaniesTable({ rows }: { rows: CompanyRow[] }) {
  const columns: DataColumn<CompanyRow>[] = [
    {
      id: "name",
      header: "Company",
      accessorKey: "name",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.name}</div>
          <div className="text-xs text-muted-foreground">
            {[row.original.contact_person, row.original.phone, row.original.email].filter(Boolean).join(" · ")}
          </div>
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      accessorKey: "company_type",
      cell: ({ row }) => COMPANY_TYPE_LABEL[row.original.company_type],
    },
    {
      id: "city",
      header: "Location",
      accessorFn: (c) => [c.city, c.state].filter(Boolean).join(", "),
    },
    {
      id: "created",
      header: "Registered",
      accessorKey: "created_at",
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      cell: ({ row }) => (
        <div>
          <Badge variant={STATUS_VARIANT[row.original.status]}>{row.original.status.toLowerCase()}</Badge>
          {row.original.status_remarks && (
            <div className="mt-0.5 max-w-48 truncate text-xs text-muted-foreground">{row.original.status_remarks}</div>
          )}
        </div>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex justify-end gap-1">
            {c.status !== "ACTIVE" && (
              <ReasonDialog
                trigger={
                  <Button size="sm" variant="success">
                    <CheckCircle2 /> {c.status === "PENDING" ? "Approve" : "Activate"}
                  </Button>
                }
                title={`Activate ${c.name}?`}
                description="Members can sign in and work on orders."
                reasonLabel="Remarks"
                requireReason={false}
                confirmLabel="Activate"
                onConfirm={(remarks) => setCompanyStatusAction({ companyId: c.id, status: "ACTIVE", remarks })}
              />
            )}
            {c.status !== "SUSPENDED" && (
              <ReasonDialog
                trigger={
                  <Button size="sm" variant="outline" className="text-destructive">
                    <Ban /> {c.status === "PENDING" ? "Reject" : "Suspend"}
                  </Button>
                }
                title={`Suspend ${c.name}?`}
                description="Members lose access until the company is activated again."
                confirmLabel="Suspend"
                destructive
                onConfirm={(remarks) => setCompanyStatusAction({ companyId: c.id, status: "SUSPENDED", remarks })}
              />
            )}
            <CompanyDialog
              company={c}
              trigger={
                <Button size="icon-sm" variant="ghost" title="Edit">
                  <Pencil />
                </Button>
              }
            />
          </div>
        );
      },
    },
  ];
  return <DataTable columns={columns} data={rows} empty={<EmptyState title="No companies found" />} />;
}
