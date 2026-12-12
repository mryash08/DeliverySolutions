import { z } from "zod";
import { idempotencyKey, optionalText, uuid } from "./common";

export const PROCESSING_TYPES = ["ANODIZING", "POWDER_COATING", "OTHER"] as const;

export const orderLineSchema = z.object({
  section_id: uuid,
  size_id: uuid,
  length_feet: z.coerce
    .number({ message: "Enter the length" })
    .positive("Length must be more than 0")
    .max(100, "Length must be at most 100 feet")
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use at most 2 decimals"),
  pieces: z.coerce.number({ message: "Enter pieces" }).int("Whole pieces only").min(1, "At least 1 piece").max(100000),
  remarks: optionalText(200),
});

export const orderHeaderSchema = z.object({
  colour_party_company_id: uuid.optional().or(z.literal("").transform(() => undefined)),
  customer_name: optionalText(200),
  reference: optionalText(200),
  delivery_address: optionalText(500),
  required_by_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  requested_processing_type: z
    .enum(PROCESSING_TYPES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  requested_colour: optionalText(120),
  notes: optionalText(2000),
});

export const saveDraftSchema = z.object({
  orderId: uuid.nullable(),
  header: orderHeaderSchema,
  items: z.array(orderLineSchema).max(500, "An order can contain at most 500 lines"),
  idempotencyKey,
});

export const submitOrderSchema = saveDraftSchema.extend({
  items: z.array(orderLineSchema).min(1, "Add at least one material line").max(500),
  header: orderHeaderSchema.extend({
    colour_party_company_id: uuid,
  }),
});

export type OrderLineInput = z.infer<typeof orderLineSchema>;
export type OrderHeaderInput = z.infer<typeof orderHeaderSchema>;
export type SaveDraftInput = z.infer<typeof saveDraftSchema>;

export const shortCloseSchema = z.object({
  orderItemId: uuid,
  pieces: z.coerce.number().int().min(1),
  remarks: z.string().trim().min(1, "Enter a reason").max(500),
});
