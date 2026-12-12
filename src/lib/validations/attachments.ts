import { z } from "zod";
import { optionalText, uuid } from "./common";

export const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
export const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "pdf"] as const;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ATTACHMENT_CATEGORIES = [
  "ORDER_BILL",
  "SECTION_REFERENCE",
  "PICKUP_PHOTO",
  "MATERIAL_RECEIVED",
  "PROCESSING_BEFORE",
  "PROCESSING_AFTER",
  "DELIVERY_PROOF",
  "OTHER",
] as const;

export const uploadRequestSchema = z
  .object({
    orderId: uuid,
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.enum(ALLOWED_MIME_TYPES, { message: "Only JPG, PNG and PDF files are allowed" }),
    sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES, "Files must be smaller than 10 MB"),
    category: z.enum(ATTACHMENT_CATEGORIES).default("OTHER"),
    description: optionalText(300),
    visibleToSuppliers: z.boolean().default(false),
    orderItemId: uuid.optional(),
    allocationId: uuid.optional(),
    pickupBatchId: uuid.optional(),
    deliveryId: uuid.optional(),
  })
  .refine(
    (v) => {
      const ext = v.fileName.split(".").pop()?.toLowerCase() ?? "";
      return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
    },
    { message: "File extension must be .jpg, .jpeg, .png or .pdf", path: ["fileName"] },
  );

export const registerAttachmentSchema = z.object({
  token: z.string().min(10),
});
