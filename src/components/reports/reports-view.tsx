import Link from "next/link";
import { Download } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";
import { getReport, REPORTS } from "@/features/reports/definitions";

const PAGE_LIMIT = 500;

export async function ReportsView({ basePath, reportKey }: { basePath: string; reportKey?: string }) {
  const def = getReport(reportKey) ?? REPORTS[0];
  const { rows, columns } = await def.load();
  const totals = columns.map((c) =>
    c.numeric && !/line|size|length|days/i.test(c.header)
      ? rows.reduce((s, r) => s + Number(c.value(r) ?? 0), 0)
      : null,
  );
  return (
    <>
      <PageHeader
        title="Reports"
        description="Figures are calculated live from recorded quantities. Only data you are allowed to see is included."
        actions={
          <Button asChild variant="outline">
            <a href={`/api/reports/${def.key}`}>
              <Download /> Download CSV
            </a>
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`${basePath}?report=${r.key}`}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm",
              r.key === def.key ? "border-primary bg-primary text-primary-foreground" : "bg-white hover:bg-accent",
            )}
          >
            {r.title}
          </Link>
        ))}
      </div>
      <p className="mb-3 text-sm text-muted-foreground">
        {def.description} {rows.length} row(s).
      </p>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to report" description="No records match this report right now." />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c) => (
                  <TableHead key={c.header} className={c.numeric ? "text-right" : undefined}>
                    {c.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, PAGE_LIMIT).map((r, i) => (
                <TableRow key={i}>
                  {columns.map((c) => {
                    const v = c.value(r);
                    const highlight = c.header === "Picked − received" && Number(v) > 0;
                    return (
                      <TableCell
                        key={c.header}
                        className={cn(
                          c.numeric && "text-right tabular-nums",
                          highlight && "font-semibold text-destructive",
                        )}
                      >
                        {c.numeric && typeof v === "number" ? formatNumber(v) : (v ?? "")}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
              {totals.some((t) => t !== null) && (
                <TableRow className="bg-muted/40 font-semibold">
                  {columns.map((c, i) => (
                    <TableCell key={c.header} className={c.numeric ? "text-right tabular-nums" : undefined}>
                      {i === 0 ? "Total" : totals[i] !== null ? formatNumber(totals[i]) : ""}
                    </TableCell>
                  ))}
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      {rows.length > PAGE_LIMIT && (
        <p className="mt-2 text-sm text-muted-foreground">
          Showing the first {PAGE_LIMIT} rows. Download the CSV for all rows.
        </p>
      )}
    </>
  );
}
