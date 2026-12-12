import { z } from "zod";
import { idempotencyKey, optionalText, pieces, positivePieces, uuid } from "./common";

export const createPickupSchema = z
  .object({
    orderId: uuid,
    source_type: z.enum(["SUPPLIER_WAREHOUSE", "WINDOW_MAKER_WORKSHOP"]),
    source_company_id: uuid.optional(),
    pickup_address: optionalText(500),
    assigned_person_name: optionalText(120),
    assigned_person_phone: optionalText(20),
    vehicle_number: optionalText(30),
    scheduled_at: z
      .string()
      .optional()
      .transform((v) => (v ? new Date(v).toISOString() : undefined)),
    otp_required: z.boolean().default(true),
    remarks: optionalText(500),
    items: z
      .array(
        z.object({
          allocation_id: uuid,
          expected_pieces: positivePieces,
          material_owner_company_id: uuid.optional(),
        }),
      )
      .min(1, "Select at least one line with a quantity"),
    idempotencyKey,
  })
  .refine((v) => v.source_type === "WINDOW_MAKER_WORKSHOP" || Boolean(v.source_company_id), {
    message: "Select the supplier warehouse",
    path: ["source_company_id"],
  });

export const assignPickupSchema = z.object({
  batchId: uuid,
  personName: z.string().trim().min(1, "Enter the driver / person name").max(120),
  personPhone: optionalText(20),
  vehicleNumber: optionalText(30),
  scheduledAt: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(v).toISOString() : undefined)),
});

export const confirmPickupSchema = z.object({
  batchId: uuid,
  otp: z.string().trim().max(10).optional(),
  remarks: optionalText(500),
  items: z.array(z.object({ item_id: uuid, picked_pieces: pieces })).min(1),
});

export const receiptSchema = z.object({
  batchId: uuid,
  remarks: optionalText(500),
  items: z.array(z.object({ item_id: uuid, received_pieces: pieces })).min(1),
});
