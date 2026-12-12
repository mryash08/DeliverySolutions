import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getReport } from "@/features/reports/definitions";
import { toCsv } from "@/lib/utils/csv";

/** CSV export. Data is scoped by RLS to what the signed-in user may see. */
export async function GET(_request: Request, ctx: RouteContext<"/api/reports/[report]">) {
  const session = await getSession();
  if (!session?.role) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { report } = await ctx.params;
  const def = getReport(report);
  if (!def) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  const { rows, columns } = await def.load();
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(toCsv(rows, columns), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${def.key}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
