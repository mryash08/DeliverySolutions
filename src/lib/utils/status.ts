import type { BadgeVariant } from "@/components/ui/badge";
import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type OrderStatus = Enums["order_status"];
export type AllocationStatus = Enums["allocation_status"];
export type PickupStatus = Enums["pickup_status"];
export type ProcessingStatus = Enums["processing_status"];
export type DeliveryStatus = Enums["delivery_status"];
export type ProcessingType = Enums["processing_type"];
export type AttachmentCategory = Enums["attachment_category"];

type StatusMeta = { label: string; variant: BadgeVariant };

export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  DRAFT: { label: "Draft", variant: "gray" },
  SUBMITTED: { label: "Submitted", variant: "blue" },
  SUPPLIER_REVIEW: { label: "Supplier review", variant: "amber" },
  PARTIALLY_ACCEPTED: { label: "Partially accepted", variant: "orange" },
  REQUIRES_REALLOCATION: { label: "Needs reallocation", variant: "red" },
  SUPPLIER_CONFIRMED: { label: "Suppliers confirmed", variant: "indigo" },
  PICKUP_IN_PROGRESS: { label: "Pickup in progress", variant: "cyan" },
  MATERIAL_RECEIVED: { label: "Material received", variant: "indigo" },
  PROCESSING: { label: "Processing", variant: "purple" },
  PROCESSING_COMPLETED: { label: "Processing completed", variant: "purple" },
  READY_FOR_DELIVERY: { label: "Ready for delivery", variant: "cyan" },
  DISPATCHED: { label: "Dispatched", variant: "blue" },
  DELIVERED: { label: "Delivered", variant: "green" },
  COMPLETED: { label: "Completed", variant: "green" },
  ON_HOLD: { label: "On hold", variant: "amber" },
  CANCELLED: { label: "Cancelled", variant: "red" },
};

export const ALLOCATION_STATUS: Record<AllocationStatus, StatusMeta> = {
  PENDING: { label: "Pending", variant: "amber" },
  ACCEPTED: { label: "Accepted", variant: "green" },
  PARTIALLY_ACCEPTED: { label: "Partially accepted", variant: "orange" },
  REJECTED: { label: "Rejected", variant: "red" },
  READY_FOR_PICKUP: { label: "Ready for pickup", variant: "cyan" },
  PARTIALLY_PICKED: { label: "Partially picked", variant: "blue" },
  PICKED_UP: { label: "Picked up", variant: "indigo" },
  CLOSED: { label: "Closed", variant: "gray" },
  CANCELLED: { label: "Cancelled", variant: "gray" },
};

export const PICKUP_STATUS: Record<PickupStatus, StatusMeta> = {
  PENDING: { label: "Pending", variant: "amber" },
  ASSIGNED: { label: "Assigned", variant: "blue" },
  PICKED_UP: { label: "Picked up", variant: "indigo" },
  PARTIALLY_RECEIVED: { label: "Partially received", variant: "orange" },
  RECEIVED: { label: "Received", variant: "green" },
  CANCELLED: { label: "Cancelled", variant: "gray" },
};

export const PROCESSING_STATUS: Record<ProcessingStatus, StatusMeta> = {
  PENDING: { label: "Pending", variant: "gray" },
  IN_PROGRESS: { label: "In progress", variant: "purple" },
  PARTIALLY_COMPLETED: { label: "Partially completed", variant: "orange" },
  COMPLETED: { label: "Completed", variant: "green" },
  REWORK_REQUIRED: { label: "Rework required", variant: "red" },
};

export const DELIVERY_STATUS: Record<DeliveryStatus, StatusMeta> = {
  DISPATCHED: { label: "Dispatched", variant: "blue" },
  DELIVERED: { label: "Delivered", variant: "green" },
  CANCELLED: { label: "Cancelled", variant: "gray" },
};

export const PROCESSING_TYPE_LABEL: Record<ProcessingType, string> = {
  ANODIZING: "Anodizing",
  POWDER_COATING: "Powder coating",
  OTHER: "Other",
};

export const ATTACHMENT_CATEGORY_LABEL: Record<AttachmentCategory, string> = {
  ORDER_BILL: "Handwritten bill",
  SECTION_REFERENCE: "Section reference",
  PICKUP_PHOTO: "Pickup photo",
  MATERIAL_RECEIVED: "Material received",
  PROCESSING_BEFORE: "Before processing",
  PROCESSING_AFTER: "After processing",
  DELIVERY_PROOF: "Delivery proof",
  OTHER: "Other",
};

/** Ordered main path used by the tracking timeline. */
export const ORDER_TIMELINE: OrderStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "SUPPLIER_REVIEW",
  "SUPPLIER_CONFIRMED",
  "PICKUP_IN_PROGRESS",
  "MATERIAL_RECEIVED",
  "PROCESSING",
  "PROCESSING_COMPLETED",
  "READY_FOR_DELIVERY",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
];

/** Maps side states onto their position in the main timeline. */
export function timelineIndex(status: OrderStatus): number {
  const mapped: Partial<Record<OrderStatus, OrderStatus>> = {
    PARTIALLY_ACCEPTED: "SUPPLIER_REVIEW",
    REQUIRES_REALLOCATION: "SUPPLIER_REVIEW",
  };
  return ORDER_TIMELINE.indexOf(mapped[status] ?? status);
}

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "SUBMITTED",
  "SUPPLIER_REVIEW",
  "PARTIALLY_ACCEPTED",
  "REQUIRES_REALLOCATION",
  "SUPPLIER_CONFIRMED",
  "PICKUP_IN_PROGRESS",
  "MATERIAL_RECEIVED",
  "PROCESSING",
  "PROCESSING_COMPLETED",
  "READY_FOR_DELIVERY",
  "DISPATCHED",
];

export const ACCEPTED_ALLOCATION_STATUSES: AllocationStatus[] = [
  "ACCEPTED",
  "PARTIALLY_ACCEPTED",
  "READY_FOR_PICKUP",
  "PARTIALLY_PICKED",
  "PICKED_UP",
  "CLOSED",
];
