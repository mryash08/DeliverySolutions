import { z } from "zod";
import { idempotencyKey, optionalText, pieces, positivePieces, uuid } from "./common";
import { PROCESSING_TYPES } from "./orders";

export const processingInfoSchema = z.object({
  orderId: uuid,
  processingType: z.enum(PROCESSING_TYPES, { message: "Select the processing type" }),
  colourName: optionalText(120),
  colourCode: optionalText(60),
  details: optionalText(1000),
  remarks: optionalText(500),
});

export const processingOutputSchema = z.object({
  orderId: uuid,
  remarks: optionalText(500),
  idempotencyKey,
  items: z
    .array(z.object({ order_item_id: uuid, completed: pieces, rejected: pieces, remarks: optionalText(300) }))
    .min(1),
});

export const reworkSchema = z.object({
  orderItemId: uuid,
  pieces: positivePieces,
  remarks: z.string().trim().min(1, "Enter remarks").max(500),
});

export const readyForDeliverySchema = z.object({
  orderId: uuid,
  remarks: optionalText(500),
  idempotencyKey,
  items: z.array(z.object({ order_item_id: uuid, pieces })).min(1),
});

export const dispatchSchema = z.object({
  orderId: uuid,
  vehicle_number: optionalText(30),
  driver_name: optionalText(120),
  driver_phone: optionalText(20),
  delivery_address: optionalText(500),
  otp_required: z.boolean().default(true),
  remarks: optionalText(500),
  idempotencyKey,
  items: z.array(z.object({ order_item_id: uuid, pieces })).min(1),
});

export const confirmDeliverySchema = z.object({
  deliveryId: uuid,
  otp: z.string().trim().max(10).optional(),
  receiverName: optionalText(120),
  remarks: optionalText(500),
});
