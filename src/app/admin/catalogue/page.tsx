import type { Metadata } from "next";
import { CatalogueAdminView } from "@/components/admin/catalogue-admin";
import { PageHeader } from "@/components/shared/page-header";
import { getCatalogueAdmin } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Catalogue" };

export default async function CataloguePage() {
  await requireRole("ADMIN");
  const data = await getCatalogueAdmin();
  return (
    <>
      <PageHeader title="Item catalogue" description="Items, sizes and which sizes each item is available in." />
      <CatalogueAdminView data={data} />
    </>
  );
}
