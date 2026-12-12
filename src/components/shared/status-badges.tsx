import { Badge } from "@/components/ui/badge";
import {
  ALLOCATION_STATUS,
  DELIVERY_STATUS,
  ORDER_STATUS,
  PICKUP_STATUS,
  PROCESSING_STATUS,
  type AllocationStatus,
  type DeliveryStatus,
  type OrderStatus,
  type PickupStatus,
  type ProcessingStatus,
} from "@/lib/utils/status";

export function OrderStatusBadge({ status }: { status: OrderStatus | null | undefined }) {
  if (!status) return null;
  const meta = ORDER_STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
export function AllocationStatusBadge({ status }: { status: AllocationStatus | null | undefined }) {
  if (!status) return null;
  const meta = ALLOCATION_STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
export function PickupStatusBadge({ status }: { status: PickupStatus | null | undefined }) {
  if (!status) return null;
  const meta = PICKUP_STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
export function ProcessingStatusBadge({ status }: { status: ProcessingStatus | null | undefined }) {
  if (!status) return null;
  const meta = PROCESSING_STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
export function DeliveryStatusBadge({ status }: { status: DeliveryStatus | null | undefined }) {
  if (!status) return null;
  const meta = DELIVERY_STATUS[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
