import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OrderEntryForm, type EntryHeader } from "@/components/orders/order-entry-form";
import type { AttachmentItem } from "@/components/orders/attachment-list";
import { PageHeader } from "@/components/shared/page-header";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalogue, getCompanies } from "@/features/orders/queries";

export const metadata: Metadata = { title: "Edit draft order" };

export default async function EditOrderPage({ params }: PageProps<"/window-maker/orders/[id]/edit">) {
  const { id } = await params;
  const session = await requireRole("WINDOW_MAKER");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (!order || order.window_maker_company_id !== session.company?.id) notFound();
  if (order.status !== "DRAFT") redirect(`/window-maker/orders/${id}`);

  const [{ sections, sizes }, colourParties, { data: items }, { data: files }] = await Promise.all([
    getCatalogue(),
    getCompanies("COLOUR_PARTY"),
    supabase.from("order_items").select("*").eq("order_id", id).order("line_no"),
    supabase
      .from("attachments")
      .select(
        "id, file_name, mime_type, size_bytes, category, description, created_at, uploaded_by, uploaded_by_company_id, visible_to_suppliers",
      )
      .eq("order_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  const header: EntryHeader = {
    colour_party_company_id: order.colour_party_company_id ?? "",
    customer_name: order.customer_name ?? "",
    reference: order.reference ?? "",
    delivery_address: order.delivery_address ?? "",
    required_by_date: order.required_by_date ?? "",
    requested_processing_type: order.requested_processing_type ?? "",
    requested_colour: order.requested_colour ?? "",
    notes: order.notes ?? "",
  };

  return (
    <>
      <PageHeader
        title={`Edit ${order.order_number}`}
        description="Draft orders save automatically. Submit when the bill is complete."
      />
      <OrderEntryForm
        key={order.id}
        sections={sections}
        sizes={sizes}
        colourParties={colourParties}
        currentUserId={session.userId}
        currentCompanyId={session.company!.id}
        attachments={(files ?? []) as AttachmentItem[]}
        initial={{
          orderId: order.id,
          orderNumber: order.order_number,
          header,
          rows: (items ?? []).map((i) => ({
            sectionId: i.section_id,
            sizeId: i.size_id,
            lengthFeet: String(Number(i.length_feet)),
            pieces: String(i.pieces),
            remarks: i.remarks ?? "",
          })),
        }}
      />
    </>
  );
}
