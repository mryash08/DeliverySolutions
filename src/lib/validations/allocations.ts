import { z } from "zod";
import { idempotencyKey, optionalText, positivePieces, uuid } from "./common";

export const RATE_UNITS = ["PER_KG", "PER_FOOT", "PER_PIECE"] as const;

export const allocationEntrySchema = z
  .object({
    order_item_id: uuid,
    source: z.enum(["SUPPLIER", "OWN_STOCK"]).default("SUPPLIER"),
    supplier_company_id: uuid.optional(),
    pieces: positivePieces,
    remarks: optionalText(300),
    previous_allocation_id: uuid.optional(),
  })
  .refine((v) => v.source === "OWN_STOCK" || Boolean(v.supplier_company_id), {
    message: "Select a supplier",
    path: ["supplier_company_id"],
  });

export const allocateSchema = z.object({
  orderId: uuid,
  allocations: z.array(allocationEntrySchema).min(1, "Add at least one allocation").max(500),
  idempotencyKey,
});

export const respondSchema = z
  .object({
    allocation_id: uuid,
    decision: z.enum(["ACCEPT", "PARTIAL", "REJECT"]),
    confirmed_pieces: z.coerce.number().int().min(0).optional(),
    remarks: optionalText(500),
    rate: z.coerce.number().min(0).max(10_000_000).optional(),
    rate_unit: z.enum(RATE_UNITS).optional(),
  })
  .refine((v) => v.decision !== "REJECT" || Boolean(v.remarks), {
    message: "Enter a reason for rejecting",
    path: ["remarks"],
  })
  .refine((v) => v.decision !== "PARTIAL" || (v.confirmed_pieces ?? 0) > 0, {
    message: "Enter the confirmed quantity",
    path: ["confirmed_pieces"],
  });

export const respondManySchema = z.object({ responses: z.array(respondSchema).min(1).max(200) });

export const readySchema = z.object({
  allocationId: uuid,
  readyPieces: positivePieces,
  remarks: optionalText(300),
});

export const rateSchema = z.object({
  allocationId: uuid,
  rate: z.coerce.number().min(0).max(10_000_000).optional(),
  rateUnit: z.enum(RATE_UNITS).optional(),
  notes: optionalText(300),
});
