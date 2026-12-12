import type { Metadata } from "next";
import { ReportsView } from "@/components/reports/reports-view";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/window-maker/reports">) {
  await requireRole("WINDOW_MAKER");
  return <ReportsView basePath="/window-maker/reports" reportKey={param(await searchParams, "report")} />;
}
