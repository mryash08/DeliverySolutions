import type { Metadata } from "next";
import Link from "next/link";
import { ListFilters } from "@/components/lists/list-filters";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAuditLogs } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils/format";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Audit logs" };

export default async function AuditLogsPage({ searchParams }: PageProps<"/admin/audit-logs">) {
  await requireRole("ADMIN");
  const sp = await searchParams;
  const rows = await listAuditLogs({ q: param(sp, "q") });
  return (
    <>
      <PageHeader title="Audit logs" description="Latest 300 security-relevant and workflow actions." />
      <ListFilters placeholder="Search action or entity type…" />
      {rows.length === 0 ? (
        <EmptyState title="No audit entries" />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(r.created_at)}</TableCell>
                  <TableCell>
                    <div className="font-medium">{r.action}</div>
                    <div className="text-xs text-muted-foreground">{r.entity_type}</div>
                  </TableCell>
                  <TableCell>
                    <div>{r.actor_name ?? "System"}</div>
                    {r.company_name && <div className="text-xs text-muted-foreground">{r.company_name}</div>}
                  </TableCell>
                  <TableCell>
                    {r.order_id && r.order_number ? (
                      <Link className="text-primary hover:underline" href={`/admin/orders/${r.order_id}`}>
                        {r.order_number}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="max-w-md">
                    <code className="block truncate text-xs text-muted-foreground" title={JSON.stringify(r.details)}>
                      {JSON.stringify(r.details)}
                    </code>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
