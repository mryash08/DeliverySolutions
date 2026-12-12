import type { Metadata } from "next";
import { ReportsView } from "@/components/reports/reports-view";
import { requireRole } from "@/lib/auth/session";
import { param } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/colour-party/reports">) {
  await requireRole("COLOUR_PARTY");
  return <ReportsView basePath="/colour-party/reports" reportKey={param(await searchParams, "report")} />;
}
