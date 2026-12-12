import type { Metadata } from "next";
import { OrderEntryForm } from "@/components/orders/order-entry-form";
import { PageHeader } from "@/components/shared/page-header";
import { requireRole } from "@/lib/auth/session";
import { getCatalogue, getCompanies } from "@/features/orders/queries";

export const metadata: Metadata = { title: "New order" };

export default async function NewOrderPage() {
  const session = await requireRole("WINDOW_MAKER");
  const [{ sections, sizes }, colourParties] = await Promise.all([getCatalogue(), getCompanies("COLOUR_PARTY")]);
  return (
    <>
      <PageHeader
        title="New order"
        description="Enter the bill lines: item, size (mm), length (feet) and pieces (Nug)."
      />
      <OrderEntryForm
        sections={sections}
        sizes={sizes}
        colourParties={colourParties}
        currentUserId={session.userId}
        currentCompanyId={session.company!.id}
      />
    </>
  );
}
