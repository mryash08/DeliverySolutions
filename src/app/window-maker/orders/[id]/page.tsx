import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetailView } from "@/components/orders/detail/order-detail-view";
import { getOrderDetail } from "@/features/orders/queries";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata({ params }: PageProps<"/window-maker/orders/[id]">): Promise<Metadata> {
  const { id } = await params;
  const detail = /^[0-9a-f-]{36}$/i.test(id) ? await getOrderDetail(id) : null;
  return { title: detail ? detail.order.order_number : "Order" };
}

export default async function OrderPage({ params }: PageProps<"/window-maker/orders/[id]">) {
  const { id } = await params;
  const session = await requireRole("WINDOW_MAKER");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await getOrderDetail(id);
  if (!detail) notFound();
  return (
    <OrderDetailView
      detail={detail}
      viewer={{ role: "WINDOW_MAKER", companyId: session.company?.id ?? null, userId: session.userId }}
    />
  );
}
